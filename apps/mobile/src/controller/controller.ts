// @ts-nocheck
import { Platform, AppState } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Emitter, FeigeNode } from '@feige/core';
import {
  identityOfPeerKey,
  isIdentity,
  shortIdentity,
} from '@feige/protocol';
import { setLocale } from '@feige/i18n';
import { LocalPass } from '../platform/local-pass';
import {
  ContactsStore,
  createPairingStore,
  loadOrCreateIdentity,
} from '../platform/stores';
import {
  loadSettings,
  saveSettings,
  sanitizeSettingsPatch,
  defaultSettings,
} from '../platform/settings';
import { MobileHistoryStore } from '../platform/history';
import {
  initializeNetwork,
  refreshNetworkInfo,
  registerMobilePlatform,
  files,
  getCachedNetwork,
  FeigeNative,
} from '../platform';

const THEME_HINT_KEY = 'feige:theme-mode';

function fileUriToPath(uri) {
  const text = String(uri || '');
  if (!text.startsWith('file://')) return text;
  try {
    return decodeURIComponent(text.slice('file://'.length));
  } catch {
    return text.slice('file://'.length);
  }
}

function fileStateFromTransfer(transfer) {
  return {
    status: String(transfer.status || 'waiting').slice(0, 24),
    doneBytes: Math.max(0, Math.floor(Number(transfer.doneBytes) || 0)),
    totalBytes: Math.max(0, Math.floor(Number(transfer.totalBytes) || 0)),
    completedFiles: Math.max(0, Math.floor(Number(transfer.completedFiles) || 0)),
    totalFiles: Math.max(0, Math.floor(Number(transfer.totalFiles) || 0)),
    error: transfer.error ? String(transfer.error).slice(0, 500) : null,
    root: transfer.root ? String(transfer.root) : null,
  };
}

function incomingFileMessage(offer) {
  return {
    id: `offer:${offer.id}`,
    peerKey: offer.peerKey,
    peerName: offer.peerName,
    direction: 'in',
    kind: 'files',
    text: offer.text || '',
    files: offer.files,
    totalBytes: offer.totalBytes,
    totalFiles: offer.totalFiles,
    totalDirs: offer.totalDirs,
    totalEntries: offer.totalEntries,
    rootName: offer.rootName,
    isFolder: offer.isFolder,
    transferId: offer.id,
    offerId: offer.id,
    at: offer.at || Date.now(),
    fileState: {
      status: 'pending',
      doneBytes: 0,
      totalBytes: offer.totalBytes || 0,
      completedFiles: 0,
      totalFiles: offer.totalFiles || 0,
      error: null,
      root: null,
    },
  };
}

function outgoingFileMessage(snapshot, peerKey, caption = '') {
  return {
    id: `file-out:${snapshot.id}`,
    peerKey,
    peerName: snapshot.peerName,
    direction: 'out',
    kind: 'files',
    text: caption || '',
    files: snapshot.files,
    totalBytes: snapshot.totalBytes,
    totalFiles: snapshot.totalFiles,
    totalDirs: snapshot.totalDirs,
    totalEntries: snapshot.totalEntries,
    rootName: snapshot.rootName,
    isFolder: snapshot.isFolder,
    transferId: snapshot.id,
    at: snapshot.createdAt || Date.now(),
    fileState: fileStateFromTransfer(snapshot),
  };
}

function previewOf(message) {
  if (!message) return '';
  if (message.kind === 'image') return message.text || '[图片]';
  if (message.kind === 'files') return message.text || `[文件] ${message.rootName || ''}`.trim();
  return String(message.text || '');
}

export class MobileController extends Emitter {
  constructor(storage = AsyncStorage) {
    super();
    setLocale('zh-CN');
    this.storage = storage;
    this.localPass = new LocalPass(storage);
    this.identity = null;
    this.settings = null;
    this.deviceInfo = {};
    this.contacts = null;
    this.pairings = null;
    this.history = null;
    this.node = null;
    this.wiredNode = null;
    this.activePeer = null;
    this.historyPeers = [];
    this.networkTimer = null;
    this.backgroundStarted = false;
    this.peerConfirmedSessions = new Set();
    this.state = {
      phase: 'boot',
      configured: false,
      corrupted: false,
      error: '',
      self: null,
      settings: null,
      peers: [],
      messages: {},
      loadedPeers: {},
      activePeer: null,
      unread: {},
      offers: [],
      transfers: [],
      verification: null,
      peerConfirmed: null,
      warning: null,
      secureSessions: [],
      pairings: [],
      aliases: [],
      hubStatus: null,
      lastError: '',
      listenersReady: false,
    };
  }

  subscribe(listener) {
    this._subscribers = this._subscribers || new Set();
    this._subscribers.add(listener);
    return () => this._subscribers.delete(listener);
  }

  getSnapshot() {
    return this.state;
  }

  _set(patch) {
    this.state = { ...this.state, ...patch };
    if (this._subscribers) {
      for (const listener of [...this._subscribers]) {
        try {
          listener(this.state);
        } catch {
          /* ignore UI callback errors */
        }
      }
    }
  }

  async boot() {
    await this.localPass.init();
    this.deviceInfo = await initializeNetwork();
    registerMobilePlatform();
    if (!this.localPass.isConfigured()) {
      this._set({ phase: 'setup', configured: false, corrupted: false });
      return this.state;
    }
    if (this.localPass.isCorrupted()) {
      this._set({
        phase: 'setup',
        configured: true,
        corrupted: true,
        error: this.localPass.error ? this.localPass.error.message : '本地密码配置损坏',
      });
      return this.state;
    }
    this._set({ phase: 'locked', configured: true, corrupted: false, error: '' });
    return this.state;
  }

  async setupPassword(pass) {
    await this.localPass.setup(pass);
    await this._activateRuntime();
    return this.state;
  }

  async unlock(pass) {
    const ok = await this.localPass.unlock(pass);
    if (!ok) return false;
    await this._activateRuntime();
    return true;
  }

  async _activateRuntime() {
    const key = this.localPass.getKey();
    this.deviceInfo = await refreshNetworkInfo();
    this.identity = await loadOrCreateIdentity(this.storage, key);
    this.settings = await loadSettings(this.storage, key, this.deviceInfo);
    if (!this.state.settings) {
      // 首次加载时把解密后的设置写入本地存储，确保默认下载目录落地
      await saveSettings(this.storage, key, this.settings).catch(() => {});
    }
    this.contacts = await new ContactsStore(this.storage, key).init();
    this.pairings = await createPairingStore(this.storage, key);
    this.history = await new MobileHistoryStore(this.storage, key).init();
    this._set({
      self: this._selfInfo(),
      settings: this.settings,
      pairings: this.pairings.list(),
      aliases: this.contacts.list(),
      phase: 'starting',
      error: '',
    });
    await this._refreshHistoryPeers();
    try {
      await this._startNode();
    } catch (error) {
      this._set({ lastError: (error && error.message) || String(error) });
    }
    this._recomputePeers();
    this._set({ phase: 'ready' });
    this._startNetworkWatcher();
    this._bindAppState();
    this._startBackgroundService();
    return this.state;
  }

  _startBackgroundService() {
    if (this.backgroundStarted) return;
    this.backgroundStarted = true;
    Promise.resolve(FeigeNative.startBackgroundService()).catch(() => {
      this.backgroundStarted = false;
    });
  }

  _isAppBackground() {
    return AppState.currentState !== 'active';
  }

  _notificationName(peerKey, fallback) {
    const peer = this.node ? this.node.peers.get(peerKey) : null;
    const payload = {
      ...(peer || {}),
      key: peerKey,
      user: (peer && peer.user) || fallback || '',
    };
    return this._decorate(payload).label || fallback || '未知联系人';
  }

  _notifyIncomingMessage(message) {
    if (!message || message.direction !== 'in' || !this._isAppBackground()) return;
    const body = String(previewOf(message) || '收到新消息').slice(0, 240);
    const title = this._notificationName(message.peerKey, message.peerName);
    FeigeNative.notifyMessage(message.peerKey, title, body).catch(() => {});
  }

  _selfInfo() {
    const settings = this.settings || {};
    return {
      id: this.identity ? this.identity.id : '',
      fingerprint: this.identity ? shortIdentity(this.identity.id) : '',
      nickname: settings.nickname || '飞鸽用户',
      host: getCachedNetwork().hostname || Platform.OS,
      port: settings.port || 24250,
      addresses: getCachedNetwork().addresses || [],
      online: this.node ? this.node.online : settings.online !== false,
      lanEnabled: settings.lanEnabled !== false,
      hubEnabled: !!settings.hubEnabled,
      ready: !!(this.node && this.node.started),
    };
  }

  async _startNode() {
    if (this.node) {
      const previous = this.node;
      this.node = null;
      await previous.stop().catch(() => {});
    }
    const settings = this.settings;
    const node = new FeigeNode({
      port: settings.port,
      discoveryPort: settings.discoveryPort || settings.port,
      user: settings.nickname,
      host: getCachedNetwork().hostname || 'Android',
      identityKey: this.identity,
      secureStore: this.pairings,
      downloadDir: settings.downloadDir,
      autoAccept: !!settings.autoAccept,
      online: settings.online !== false,
      lanEnabled: settings.lanEnabled !== false,
      hubUrl: settings.hubEnabled ? settings.hubUrl : '',
      stunUrl: settings.hubStunUrl || '',
      platform: registerMobilePlatform(),
    });
    this.node = node;
    this._wireNode(node);
    this._set({ self: this._selfInfo() });
    await node.start();
    this._set({ self: this._selfInfo(), lastError: '' });
  }

  _wireNode(node) {
    if (this.wiredNode === node) return;
    this.wiredNode = node;

    node.on('peers', () => {
      this._recomputePeers();
      this._set({ self: this._selfInfo() });
    });
    node.on('self', () => this._set({ self: this._selfInfo() }));
    node.on('message', (message) => this._handleIncomingMessage(message));
    node.on('ack', async (ack) => {
      await this._patchMessage(ack.peerKey, ack.messageId, { status: 'read' });
    });
    node.on('offer', (offer) => {
      const message = incomingFileMessage(offer);
      this._appendMessage(message, offer.peer);
      const unread = { ...this.state.unread };
      if (this.activePeer !== offer.peerKey) {
        unread[offer.peerKey] = (unread[offer.peerKey] || 0) + 1;
      }
      const offers = [...this.state.offers.filter((item) => item.id !== offer.id), offer];
      this._set({ offers, unread, transfers: this.node ? this.node.getTransfers() : [] });
      this._recomputePeers();
      if (!(this.settings && this.settings.autoAccept) && this._isAppBackground()) {
        const title = this._notificationName(offer.peerKey, offer.peerName);
        const name = offer.rootName || (offer.isFolder ? '文件夹' : '文件');
        FeigeNative.notifyMessage(
          offer.peerKey,
          title,
          `发来${offer.isFolder ? '文件夹' : '文件'}：${name}`
        ).catch(() => {});
      }
    });
    node.on('offer-closed', async (info) => {
      await this._patchMessage(info.peerKey, `offer:${info.id}`, {
        fileState: { status: info.reason === 'declined' ? 'declined' : 'canceled' },
      });
      this._set({
        offers: this.state.offers.filter((item) => item.id !== info.id),
        transfers: this.node ? this.node.getTransfers() : [],
      });
    });
    node.on('transfer', (transfer) => {
      this._handleTransfer(transfer);
    });
    node.on('transfer-done', (info) => {
      this._set({
        offers: this.state.offers.filter((item) => item.id !== info.id),
        transfers: this.node ? this.node.getTransfers() : [],
      });
      if (info && !info.image && this._isAppBackground()) {
        const record = this.node
          ? this.node.getTransfers().find((item) => item.id === info.id)
          : null;
        const incoming = info.direction === 'in';
        const name = (record && record.rootName) || (record && record.isFolder ? '文件夹' : '文件');
        const label = this._notificationName(info.peerKey, info.peerName);
        FeigeNative.notifyTransfer(
          info.peerKey || '',
          info.id || '',
          incoming ? '文件接收完成' : '文件发送完成',
          incoming ? `${label} 发来的「${name}」已保存` : `「${name}」已发送给 ${label}`
        ).catch(() => {});
      }
    });
    node.on('transfer-closed', (info) => {
      this._set({
        offers: this.state.offers.filter((item) => item.id !== info.id),
        transfers: this.node ? this.node.getTransfers() : [],
      });
    });
    node.on('transfer-error', (info) => {
      this._set({
        lastError: info.message || '传输失败',
        transfers: this.node ? this.node.getTransfers() : [],
      });
      if (!this._isAppBackground()) return;
      const record = this.node && info && info.id
        ? this.node.getTransfers().find((item) => item.id === info.id)
        : null;
      if (record && record.image) return;
      const peerKey = (record && record.peerKey) || '';
      const label = this._notificationName(peerKey, record && record.peerName);
      FeigeNative.notifyTransfer(
        peerKey,
        (info && info.id) || '',
        '文件传输失败',
        (info && info.message) || `${label} 的传输失败`
      ).catch(() => {});
    });
    node.on('secure-pending', (info) => this._refreshSecure(info));
    node.on('secure-sas', (info) => {
      this._refreshSecure(info);
      if (info.authRequested || info.auto === false || !info.temporary) {
        const existing = this.state.verification;
        const same = existing && existing.sessionId === info.sessionId;
        this._set({
          verification: {
            sessionId: info.sessionId,
            peerKey: info.peerKey,
            peerName: info.peerName,
            code: info.code,
            temporary: !!info.temporary,
            authRequested: !!info.authRequested,
            incoming: !!info.incoming,
            revoked: false,
            confirmed: same ? !!existing.confirmed : false,
            peerConfirmed: !!(this.peerConfirmedSessions.has(info.sessionId)
              || (same && existing.peerConfirmed)),
          },
        });
      }
    });
    node.on('secure-peer-confirmed', (info) => {
      this._refreshSecure(info);
      this.peerConfirmedSessions.add(info.sessionId);
      const verification = this.state.verification;
      if (verification && verification.sessionId === info.sessionId) {
        this._set({ verification: { ...verification, peerConfirmed: true } });
      }
    });
    node.on('secure-authenticated', (info) => {
      this._refreshSecure(info);
      if (info && info.sessionId) this.peerConfirmedSessions.delete(info.sessionId);
      if (this.state.verification && this.state.verification.peerKey === info.peerKey) {
        this._set({ verification: null });
      }
      this._set({ aliases: this.contacts ? this.contacts.list() : [] });
      this._recomputePeers();
    });
    node.on('secure-up', (info) => {
      this._refreshSecure(info);
      if (info && info.mode === 'pair' && info.authenticated && !info.temporary
        && this.state.verification && this.state.verification.peerKey === info.peerKey) {
        if (info.sessionId) this.peerConfirmedSessions.delete(info.sessionId);
        this._set({ verification: null, aliases: this.contacts ? this.contacts.list() : [] });
      } else if (this.state.verification && info && this.state.verification.peerKey === info.peerKey
        && !info.temporary && info.code) {
        this._set({ verification: { ...this.state.verification, code: info.code } });
      }
      this._recomputePeers();
    });
    node.on('secure-down', (info) => {
      this._refreshSecure(info);
      if (this.state.verification && info && this.state.verification.peerKey === info.peerKey) {
        if (info.sessionId) this.peerConfirmedSessions.delete(info.sessionId);
        this._set({ verification: null });
      }
      if (info && info.wasActive && !info.temporary) {
        this._set({ warning: { message: `加密会话已断开：${info.reason || ''}` } });
      }
      this._recomputePeers();
    });
    node.on('secure-warning', (info) => {
      this._refreshSecure(info);
      if (info && info.message) this._set({ warning: { message: info.message } });
      this._recomputePeers();
    });
    node.on('discovery-status', (info) => {
      this._set({ hubStatus: info });
    });
    node.on('error', (error) => {
      this._set({ lastError: (error && error.message) || String(error) });
    });
    node.on('network-change', async () => {
      await refreshNetworkInfo();
      this._set({ self: this._selfInfo() });
    });
  }

  _refreshSecure(info) {
    this._set({
      secureSessions: this.node && this.node.secure ? this.node.secure.getActiveSessions() : [],
      pairings: this.pairings ? this.pairings.list() : [],
    });
  }

  _handleIncomingMessage(message) {
    const peerKey = message.peerKey;
    const peer = this.node ? this.node.peers.get(peerKey) : null;
    const existing = this.state.messages[peerKey] || [];
    const index = existing.findIndex((item) => item.id === message.id);
    const isNew = index < 0;
    let nextMessages;
    if (index >= 0) {
      nextMessages = existing.slice();
      nextMessages[index] = { ...nextMessages[index], ...message };
    } else {
      nextMessages = [...existing, { ...message, peerName: message.peerName || (peer && peer.user) || '' }];
    }
    const unread = { ...this.state.unread };
    if (message.direction === 'in' && this.activePeer !== peerKey) {
      unread[peerKey] = (unread[peerKey] || 0) + 1;
    }
    this._set({
      messages: { ...this.state.messages, [peerKey]: nextMessages },
      unread,
    });
    this._upsertHistoryPeer(message, peer);
    if (this.history) {
      this.history.append(message, peer).catch(() => {});
    }
    this._recomputePeers();
    if (isNew) this._notifyIncomingMessage(message);
  }

  _appendMessage(message, peer = null) {
    const peerKey = message.peerKey;
    const existing = this.state.messages[peerKey] || [];
    const index = existing.findIndex((item) => item.id === message.id);
    let nextMessages;
    if (index >= 0) {
      nextMessages = existing.slice();
      nextMessages[index] = { ...nextMessages[index], ...message };
    } else {
      nextMessages = [...existing, message];
    }
    this._set({ messages: { ...this.state.messages, [peerKey]: nextMessages } });
    this._upsertHistoryPeer(message, peer);
    this._recomputePeers();
    if (this.history) {
      this.history.append(message, peer).catch(() => {});
    }
  }

  async _patchMessage(peerKey, messageId, patch) {
    const existing = this.state.messages[peerKey] || [];
    const index = existing.findIndex((item) => item.id === messageId);
    if (index >= 0) {
      const nextMessages = existing.slice();
      nextMessages[index] = { ...nextMessages[index], ...patch };
      this._set({ messages: { ...this.state.messages, [peerKey]: nextMessages } });
    }
    if (this.history) {
      await this.history.patch(peerKey, messageId, patch).catch(() => {});
    }
  }

  _handleTransfer(transfer) {
    const peerKey = transfer.peerKey;
    const transfers = this.node ? this.node.getTransfers() : [];
    this._set({ transfers });
    if (!transfer || !transfer.id) return;
    const messageId = transfer.direction === 'in'
      ? (transfer.image ? `image-in:${transfer.id}` : `offer:${transfer.id}`)
      : (transfer.image ? `image-out:${transfer.id}` : `file-out:${transfer.id}`);
    const state = fileStateFromTransfer(transfer);
    if (transfer.image) {
      const patch = { imageState: state };
      if (transfer.status === 'done' && transfer.direction === 'in' && transfer.root && transfer.files && transfer.files[0]) {
        patch.localPath = files.join(transfer.root, transfer.files[0].relPath);
      }
      this._patchMessage(peerKey, messageId, patch);
    } else {
      this._patchMessage(peerKey, messageId, { fileState: state });
    }
    if (transfer.direction === 'in' && transfer.status !== 'waiting' && transfer.status !== 'active') {
      this._set({ offers: this.state.offers.filter((item) => item.id !== transfer.id) });
    } else if (transfer.direction === 'in' && transfer.status === 'active') {
      this._set({ offers: this.state.offers.filter((item) => item.id !== transfer.id) });
    }
    this._set({ transfers: this.node ? this.node.getTransfers() : transfers });
  }

  refreshTransfers() {
    this._set({ transfers: this.node ? this.node.getTransfers() : this.state.transfers || [] });
    return this.state.transfers || [];
  }

  setThemeMode(mode) {
    if (!this.settings) return null;
    const clean = sanitizeSettingsPatch({ themeMode: mode });
    const next = { ...this.settings, themeMode: clean.themeMode || 'system' };
    this.settings = next;
    this._set({ settings: next });
    AsyncStorage.setItem(THEME_HINT_KEY, clean.themeMode || 'system').catch(() => {});
    saveSettings(this.storage, this.localPass.getKey(), next).catch(() => {});
    return next;
  }

  _upsertHistoryPeer(message, peer) {
    const peerKey = message.peerKey;
    const index = this.historyPeers.findIndex((item) => item.key === peerKey);
    const previous = index >= 0 ? this.historyPeers[index] : { key: peerKey, online: false, history: true };
    const next = {
      ...previous,
      key: peerKey,
      user: (peer && peer.user) || previous.user || message.peerName || '未知联系人',
      host: (peer && peer.host) || previous.host || '',
      ip: (peer && peer.ip) || previous.ip || '',
      port: (peer && peer.port) || previous.port || 0,
      lastAt: Math.max(Number(previous.lastAt) || 0, Number(message.at) || Date.now()),
      lastMessage: previewOf(message),
    };
    if (index >= 0) {
      this.historyPeers = this.historyPeers.slice();
      this.historyPeers[index] = next;
    } else {
      this.historyPeers = [...this.historyPeers, next];
    }
  }

  async _refreshHistoryPeers() {
    if (!this.history) return;
    const contacts = await this.history.contacts();
    const result = [];
    for (const contact of contacts) {
      const messages = await this.history.getMessages(contact.key);
      const last = messages[messages.length - 1];
      result.push({ ...contact, lastMessage: previewOf(last) });
    }
    this.historyPeers = result;
  }

  _decorate(peer) {
    const key = peer.key || peer.peerKey;
    const identity = identityOfPeerKey(key);
    const valid = isIdentity(identity);
    const alias = valid && this.contacts ? this.contacts.aliasForPeerKey(key) : '';
    const verified = !!(this.pairings && this.pairings.get(key));
    const claimed = peer.user || peer.claimedName || '';
    const label = verified
      ? (alias || claimed || '已认证设备')
      : (claimed || '未认证设备');
    return {
      ...peer,
      key,
      identity,
      claimedName: claimed,
      alias: verified ? alias : '',
      verified,
      valid,
      label,
      fingerprint: valid ? shortIdentity(identity) : '—',
      unread: this.state.unread[key] || 0,
    };
  }

  _recomputePeers() {
    const byKey = new Map();
    for (const item of this.historyPeers) byKey.set(item.key, { ...item, online: false });
    const livePeers = this.node && this.node.registry ? this.node.registry.list() : [];
    for (const live of livePeers) {
      const previous = byKey.get(live.key) || {};
      byKey.set(live.key, {
        ...previous,
        ...live,
        online: !!live.online,
        user: live.user || previous.user,
        host: live.host || previous.host,
        path: live.path,
        sources: live.sources,
      });
    }
    const peers = [...byKey.values()]
      .filter((peer) => isIdentity(identityOfPeerKey(peer.key)))
      .map((peer) => this._decorate(peer))
      .sort((a, b) => {
        if (Number(b.online) !== Number(a.online)) return Number(b.online) - Number(a.online);
        return (b.lastAt || 0) - (a.lastAt || 0) || String(a.label).localeCompare(String(b.label), 'zh-Hans-CN');
      });
    this._set({ peers });
  }

  async openChat(peerKey) {
    this.activePeer = peerKey;
    const unread = { ...this.state.unread };
    delete unread[peerKey];
    const patch = { activePeer: peerKey, unread };
    if (!this.state.loadedPeers[peerKey] && this.history) {
      const messages = await this.history.getMessages(peerKey);
      patch.messages = { ...this.state.messages, [peerKey]: messages };
      patch.loadedPeers = { ...this.state.loadedPeers, [peerKey]: true };
    }
    this._set(patch);
    this._recomputePeers();
    FeigeNative.cancelNotification(peerKey).catch(() => {});
  }

  closeChat() {
    this.activePeer = null;
    this._set({ activePeer: null });
  }

  _requireNode() {
    if (!this.node) throw new Error('网络服务尚未启动');
    return this.node;
  }

  async sendText(peerKey, text) {
    const value = String(text || '').trim();
    if (!value) return false;
    try {
      await this._requireNode().sendText(peerKey, value);
      this._set({ lastError: '' });
      return true;
    } catch (error) {
      this._set({ lastError: (error && error.message) || String(error) });
      return false;
    }
  }

  async sendImage(peerKey, asset) {
    try {
      const path = fileUriToPath(asset.uri);
      let thumb = typeof asset.thumb === 'string' ? asset.thumb : '';
      if (!thumb) {
        try {
          thumb = await FeigeNative.createImageThumbnail(path, 420);
        } catch {
          thumb = '';
        }
      }
      await this._requireNode().sendImage(peerKey, path, {
        name: asset.fileName || files.basename(path),
        thumb: typeof thumb === 'string' ? thumb : '',
      });
      this._set({ lastError: '' });
      return true;
    } catch (error) {
      this._set({ lastError: (error && error.message) || String(error) });
      return false;
    }
  }

  async sendFile(peerKey, asset) {
    try {
      const path = fileUriToPath(asset.uri);
      const snapshot = await this._requireNode().sendPaths(peerKey, [path], '', {
        name: asset.fileName || files.basename(path),
      });
      const peer = this.node.peers.get(peerKey) || null;
      const message = outgoingFileMessage(snapshot, peerKey, '');
      this._appendMessage(message, peer);
      this._set({ lastError: '' });
      return true;
    } catch (error) {
      this._set({ lastError: (error && error.message) || String(error) });
      return false;
    }
  }

  async acceptOffer(offerId) {
    try {
      await this._requireNode().acceptOffer(offerId, this.settings.downloadDir);
      this._set({ offers: this.state.offers.filter((item) => item.id !== offerId), lastError: '' });
      return true;
    } catch (error) {
      this._set({ lastError: (error && error.message) || String(error) });
      return false;
    }
  }

  declineOffer(offerId) {
    try {
      this._requireNode().declineOffer(offerId);
      this._set({ offers: this.state.offers.filter((item) => item.id !== offerId) });
      return true;
    } catch (error) {
      this._set({ lastError: (error && error.message) || String(error) });
      return false;
    }
  }

  cancelTransfer(transferId) {
    try {
      this._requireNode().cancelTransfer(transferId);
      this._set({ offers: this.state.offers.filter((item) => item.id !== transferId) });
      return true;
    } catch (error) {
      this._set({ lastError: (error && error.message) || String(error) });
      return false;
    }
  }

  startVerification(peerKey) {
    try {
      const result = this._requireNode().secure.start(peerKey);
      this._set({ lastError: '' });
      return result;
    } catch (error) {
      this._set({ lastError: (error && error.message) || String(error) });
      return null;
    }
  }

  confirmVerification(sessionId) {
    try {
      const ok = this._requireNode().secure.confirm(sessionId);
      const verification = this.state.verification;
      if (verification && verification.sessionId === sessionId) {
        this._set({ verification: { ...verification, confirmed: true } });
      }
      return ok;
    } catch (error) {
      this._set({ lastError: (error && error.message) || String(error) });
      return false;
    }
  }

  cancelVerification(sessionId) {
    try {
      this._requireNode().secure.cancel(sessionId, '用户取消');
    } catch {
      /* ignore */
    }
    if (sessionId) this.peerConfirmedSessions.delete(sessionId);
    this._set({ verification: null });
  }

  resetPairing(peerKey) {
    try {
      const removed = this._requireNode().secure.resetPairing(peerKey);
      this._refreshSecure({ peerKey });
      this._recomputePeers();
      return removed;
    } catch (error) {
      this._set({ lastError: (error && error.message) || String(error) });
      return false;
    }
  }

  async revokePairing(peerKey) {
    try {
      const removed = await this._requireNode().secure.revokePairing(peerKey);
      this._refreshSecure({ peerKey });
      this._recomputePeers();
      return removed;
    } catch (error) {
      this._set({ lastError: (error && error.message) || String(error) });
      return false;
    }
  }

  async setAlias(peerKey, alias) {
    if (!this.pairings || !this.pairings.get(peerKey)) {
      throw new Error('请先核对 6 位码认证身份，再设置本地别名');
    }
    this.contacts.setAlias(peerKey, alias);
    await this.contacts.flush();
    this._set({ aliases: this.contacts.list() });
    this._recomputePeers();
    return true;
  }

  removeAlias(peerKey) {
    this.contacts.removeAlias(peerKey);
    this._set({ aliases: this.contacts.list() });
    this._recomputePeers();
  }

  dismissWarning() {
    this._set({ warning: null });
  }

  clearError() {
    this._set({ lastError: '' });
  }

  async updateSettings(patch) {
    const clean = sanitizeSettingsPatch(patch);
    const next = { ...this.settings, ...clean };
    const restart = (clean.port != null && clean.port !== this.settings.port)
      || (clean.lanEnabled != null && clean.lanEnabled !== this.settings.lanEnabled)
      || (clean.hubEnabled != null && clean.hubEnabled !== this.settings.hubEnabled)
      || (clean.hubUrl != null && clean.hubUrl !== this.settings.hubUrl)
      || (clean.hubStunUrl != null && clean.hubStunUrl !== this.settings.hubStunUrl);
    this.settings = next;
    if (clean.themeMode) AsyncStorage.setItem(THEME_HINT_KEY, clean.themeMode).catch(() => {});
    this._set({ settings: next, self: this._selfInfo() });
    await saveSettings(this.storage, this.localPass.getKey(), next);
    if (!this.node) return next;
    this.node.user = next.nickname;
    this.node.downloadDir = next.downloadDir;
    this.node.autoAccept = !!next.autoAccept;
    if (clean.online != null) {
      this.node.setOnline(clean.online);
    }
    if (restart) {
      try {
        await this._startNode();
        this._set({ lastError: '' });
      } catch (error) {
        this._set({ lastError: (error && error.message) || String(error) });
        throw error;
      }
    } else if (clean.nickname != null) {
      this.node.updateProfile();
    }
    this._set({ self: this._selfInfo() });
    return next;
  }

  async changePassword(oldPass, newPass) {
    const ok = await this.localPass.changePass(oldPass, newPass);
    if (!ok) throw new Error('原密码不正确');
    return true;
  }

  async clearHistory() {
    if (!this.history) return;
    await this.history.clear();
    this.historyPeers = [];
    this._set({ messages: {}, unread: {}, offers: [] });
    this._recomputePeers();
  }

  refreshDiscovery() {
    try {
      this._requireNode().refresh();
      return true;
    } catch (error) {
      this._set({ lastError: (error && error.message) || String(error) });
      return false;
    }
  }

  _startNetworkWatcher() {
    if (this.networkTimer) return;
    this.networkTimer = setInterval(async () => {
      if (!this.node || !this.node.started) return;
      const previous = getCachedNetwork().signature;
      const info = await refreshNetworkInfo();
      if (info.signature !== previous) {
        try {
          this.node.networkChanged();
        } catch {
          /* ignore */
        }
        this._set({ self: this._selfInfo() });
      }
    }, 5000);
  }

  _bindAppState() {
    if (this._appStateBound) return;
    this._appStateBound = true;
    AppState.addEventListener('change', async (state) => {
      if (state !== 'active' || !this.node) return;
      await refreshNetworkInfo();
      try {
        this.node.refresh();
      } catch {
        /* ignore */
      }
      this._set({ self: this._selfInfo() });
    });
  }

  async shutdown() {
    if (this.networkTimer) clearInterval(this.networkTimer);
    this.networkTimer = null;
    this.backgroundStarted = false;
    FeigeNative.stopBackgroundService().catch(() => {});
    if (this.history) await this.history.flush().catch(() => {});
    if (this.contacts) await this.contacts.flush().catch(() => {});
    if (this.pairings) await this.pairings.flush().catch(() => {});
    if (this.node) {
      const node = this.node;
      this.node = null;
      this.wiredNode = null;
      await node.stop().catch(() => {});
    }
  }
}

export const controller = new MobileController();

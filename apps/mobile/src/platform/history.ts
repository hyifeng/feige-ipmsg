// @ts-nocheck
import { AAD, decryptJson, encryptJson, isEnvelope } from './crypto';

const STORAGE_KEY = 'feige:history';
const MAX_MESSAGES_PER_PEER = 2000;

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

export class MobileHistoryStore {
  constructor(storage, key) {
    this.storage = storage;
    this.key = key;
    this.peers = new Map();
    this.messages = new Map();
    this.timer = null;
    this.queue = Promise.resolve();
    this.dirty = false;
  }

  async init() {
    try {
      const raw = await this.storage.getItem(STORAGE_KEY);
      if (!raw) return this;
      let data = JSON.parse(raw);
      if (isEnvelope(data)) data = decryptJson(this.key, data, AAD.HISTORY);
      if (data && data.v === 1) {
        for (const [key, peer] of Object.entries(data.peers || {})) this.peers.set(key, peer);
        for (const [key, list] of Object.entries(data.messages || {})) {
          if (Array.isArray(list)) this.messages.set(key, list);
        }
      }
    } catch {
      /* ignore corrupted history */
    }
    return this;
  }

  async append(message, peer = null) {
    if (!message || !message.id || !message.peerKey) throw new Error('无效的聊天记录');
    const peerKey = message.peerKey;
    const list = this.messages.get(peerKey) || [];
    const existingIndex = list.findIndex((item) => item.id === message.id);
    const record = {
      ...clone(message),
      peerName: message.peerName || (peer && peer.user) || (this.peers.get(peerKey) || {}).user || '未知联系人',
    };
    if (existingIndex >= 0) list[existingIndex] = { ...list[existingIndex], ...record };
    else list.push(record);
    if (list.length > MAX_MESSAGES_PER_PEER) list.splice(0, list.length - MAX_MESSAGES_PER_PEER);
    this.messages.set(peerKey, list);

    const previous = this.peers.get(peerKey) || {};
    const at = Number(record.at) || Date.now();
    this.peers.set(peerKey, {
      ...previous,
      ...(peer ? {
        key: peerKey,
        user: peer.user || previous.user || record.peerName,
        host: peer.host || previous.host || '',
        ip: peer.ip || previous.ip || '',
        port: peer.port || previous.port || 0,
      } : {}),
      user: previous.user || record.peerName || '未知联系人',
      lastAt: Math.max(Number(previous.lastAt) || 0, at),
      count: list.length,
    });
    this._schedulePersist();
    return record;
  }

  async patch(peerKey, messageId, patch) {
    const list = this.messages.get(peerKey) || [];
    const message = list.find((item) => item.id === messageId);
    if (message) {
      Object.assign(message, clone(patch));
      this._schedulePersist();
    }
    return !!message;
  }

  async updateImage(peerKey, messageId, patch) {
    return this.patch(peerKey, messageId, patch);
  }

  async loadMessages(peerKey, options = {}) {
    const limit = Math.max(1, Math.min(500, Number(options.limit) || 200));
    const all = this.messages.get(peerKey) || [];
    let messages = all;
    if (options.before != null) messages = messages.filter((item) => Number(item.at) < Number(options.before));
    const hasMore = messages.length > limit;
    return { messages: clone(hasMore ? messages.slice(messages.length - limit) : messages), hasMore };
  }

  async getMessages(peerKey) {
    return clone(this.messages.get(peerKey) || []);
  }

  async contacts() {
    return [...this.peers.values()]
      .map((peer) => ({ ...peer, online: false, history: true }))
      .sort((a, b) => (b.lastAt || 0) - (a.lastAt || 0));
  }

  async search(query, limit = 100) {
    const needle = String(query || '').trim().toLowerCase();
    if (!needle) return [];
    const found = [];
    for (const [peerKey, list] of this.messages) {
      const peer = this.peers.get(peerKey) || { key: peerKey, user: '未知联系人', online: false, history: true };
      for (const message of list) {
        const text = [peer.user, message.text, message.name, message.rootName].join(' ').toLowerCase();
        if (!text.includes(needle)) continue;
        found.push({ ...clone(message), peer: { ...peer, online: false, history: true } });
        if (found.length >= limit) return found;
      }
    }
    return found;
  }

  async clear() {
    this.peers = new Map();
    this.messages = new Map();
    this._schedulePersist();
    await this.flush();
  }

  _schedulePersist() {
    this.dirty = true;
    if (this.timer) return;
    this.timer = setTimeout(() => {
      this.timer = null;
      this._persist().catch(() => {});
    }, 120);
  }

  _persist() {
    if (!this.dirty) return this.queue;
    this.dirty = false;
    const peers = Object.fromEntries(this.peers);
    const messages = Object.fromEntries(this.messages);
    const envelope = encryptJson(this.key, { v: 1, peers, messages }, AAD.HISTORY);
    this.queue = this.queue
      .then(() => this.storage.setItem(STORAGE_KEY, JSON.stringify(envelope)))
      .catch(() => {});
    return this.queue;
  }

  async flush() {
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    await this._persist();
    await this.queue;
  }
}

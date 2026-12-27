// @ts-nocheck
import { DEFAULT_PORT } from '@feige/protocol';
import { AAD, decryptJson, encryptJson, isEnvelope } from './crypto';

const STORAGE_KEY = 'feige:settings';

export function defaultSettings(deviceInfo = {}) {
  const filesDir = String(deviceInfo.filesDir || '');
  return {
    nickname: String(deviceInfo.hostname || '飞鸽用户').slice(0, 32),
    port: DEFAULT_PORT,
    discoveryPort: DEFAULT_PORT,
    downloadDir: filesDir ? `${filesDir}/received` : '/received',
    autoAccept: false,
    sound: true,
    online: true,
    themeMode: 'system',
    lanEnabled: true,
    hubEnabled: false,
    hubUrl: '',
    hubStunUrl: '',
  };
}

export function normalizeSettings(raw = {}, deviceInfo = {}) {
  const defaults = defaultSettings(deviceInfo);
  const cleanUrl = (value, protocols) => {
    const text = String(value || '').trim().slice(0, 512);
    if (!text) return '';
    try {
      const url = new URL(text);
      return protocols.includes(url.protocol) ? text : '';
    } catch {
      return '';
    }
  };
  const rawPort = Number(raw.port);
  const port = Number.isInteger(rawPort) && rawPort >= 1024 && rawPort <= 65535 ? rawPort : defaults.port;
  return {
    nickname: typeof raw.nickname === 'string' && raw.nickname.trim()
      ? raw.nickname.replace(/[\0:\r\n]/g, ' ').trim().slice(0, 32)
      : defaults.nickname,
    port,
    discoveryPort: defaults.discoveryPort,
    downloadDir: typeof raw.downloadDir === 'string' && raw.downloadDir
      ? raw.downloadDir
      : defaults.downloadDir,
    autoAccept: !!raw.autoAccept,
    sound: raw.sound !== false,
    online: raw.online !== false,
    themeMode: ['system', 'light', 'dark'].includes(raw.themeMode) ? raw.themeMode : 'system',
    lanEnabled: typeof raw.lanEnabled === 'boolean' ? raw.lanEnabled : true,
    hubEnabled: raw.hubEnabled === true,
    hubUrl: cleanUrl(raw.hubUrl, ['ws:', 'wss:']),
    hubStunUrl: cleanUrl(raw.hubStunUrl, ['stun:']),
  };
}

export async function loadSettings(storage, key, deviceInfo) {
  const defaults = defaultSettings(deviceInfo);
  try {
    const raw = await storage.getItem(STORAGE_KEY);
    if (!raw) return defaults;
    let value = JSON.parse(raw);
    if (isEnvelope(value)) value = decryptJson(key, value, AAD.SETTINGS);
    return normalizeSettings(value, deviceInfo);
  } catch {
    return defaults;
  }
}

export async function saveSettings(storage, key, settings) {
  const envelope = encryptJson(key, settings, AAD.SETTINGS);
  await storage.setItem(STORAGE_KEY, JSON.stringify(envelope));
}

export function sanitizeSettingsPatch(patch = {}) {
  const clean = {};
  if (typeof patch.nickname === 'string') {
    const nickname = patch.nickname.replace(/[\0:\r\n]/g, ' ').trim().slice(0, 32);
    if (nickname) clean.nickname = nickname;
  }
  if (patch.port != null) {
    const port = Number(patch.port);
    if (Number.isInteger(port) && port >= 1024 && port <= 65535) clean.port = port;
    else throw new Error('端口必须在 1024 到 65535 之间');
  }
  if (typeof patch.autoAccept === 'boolean') clean.autoAccept = patch.autoAccept;
  if (typeof patch.sound === 'boolean') clean.sound = patch.sound;
  if (typeof patch.lanEnabled === 'boolean') clean.lanEnabled = patch.lanEnabled;
  if (typeof patch.hubEnabled === 'boolean') clean.hubEnabled = patch.hubEnabled;
  if (typeof patch.online === 'boolean') clean.online = patch.online;
  if (patch.themeMode != null) {
    if (!['system', 'light', 'dark'].includes(patch.themeMode)) throw new Error('主题模式无效');
    clean.themeMode = patch.themeMode;
  }
  if (patch.hubUrl != null) {
    const text = String(patch.hubUrl || '').trim();
    if (text) {
      try {
        const url = new URL(text);
        if (url.protocol !== 'ws:' && url.protocol !== 'wss:') throw new Error('bad protocol');
      } catch {
        throw new Error('Hub 地址必须是 ws:// 或 wss://');
      }
    }
    clean.hubUrl = text;
  }
  if (patch.hubStunUrl != null) {
    const text = String(patch.hubStunUrl || '').trim();
    if (text) {
      try {
        if (new URL(text).protocol !== 'stun:') throw new Error('bad protocol');
      } catch {
        throw new Error('STUN 地址必须以 stun: 开头');
      }
    }
    clean.hubStunUrl = text;
  }
  return clean;
}

// @ts-nocheck
import { Buffer } from 'buffer';
import { getCryptoProvider } from '@feige/protocol';
import { AAD, decryptJson, encryptJson, isEnvelope, randomBytes } from './crypto';
import { FeigeNative } from './native';

const STORAGE_KEY = 'feige:local-pass';
const FILE_VERSION = 2;
const MIN_LENGTH = 6;
const MAX_LENGTH = 256;
const DEK_MAGIC = 'feige-dek-v1';

export function validatePass(pass) {
  if (typeof pass !== 'string') return { ok: false, message: '请输入本地密码' };
  if (!pass.trim()) return { ok: false, message: '本地密码不能为空' };
  const length = [...pass].length;
  if (length < MIN_LENGTH) return { ok: false, message: `本地密码至少需要 ${MIN_LENGTH} 位` };
  if (length > MAX_LENGTH) return { ok: false, message: `本地密码不能超过 ${MAX_LENGTH} 位` };
  return { ok: true, message: '' };
}

function validKdf(kdf) {
  if (!kdf || typeof kdf.salt !== 'string') return false;
  if (kdf.name === 'pbkdf2-sha256') {
    const iterations = Number(kdf.iterations);
    return Number.isInteger(iterations) && iterations >= 10000 && iterations <= 2000000;
  }
  return kdf.name === 'scrypt'
    && [1 << 14, 1 << 15, 1 << 16, 1 << 17].includes(Number(kdf.N))
    && Number.isInteger(Number(kdf.r))
    && Number.isInteger(Number(kdf.p));
}

async function derive(pass, salt, kdf) {
  if (kdf.name === 'pbkdf2-sha256') {
    const encoded = await FeigeNative.pbkdf2(
      pass,
      salt.toString('base64'),
      Number(kdf.iterations),
      32,
    );
    return Buffer.from(encoded, 'base64');
  }
  const provider = getCryptoProvider();
  return Buffer.from(provider.scrypt(
    Buffer.from(pass, 'utf8'),
    salt,
    { N: Number(kdf.N), r: Number(kdf.r), p: Number(kdf.p) },
    32,
  ));
}

export class LocalPass {
  constructor(storage) {
    this.storage = storage;
    this.key = null;
    this.meta = null;
    this.configured = false;
    this.error = null;
  }

  async init() {
    try {
      const raw = await this.storage.getItem(STORAGE_KEY);
      if (!raw) return this;
      const data = JSON.parse(raw);
      if (!data || data.v !== FILE_VERSION || !validKdf(data.kdf)
        || !isEnvelope(data.wrap) || !isEnvelope(data.keyCheck)) {
        throw new Error('本地密码配置损坏');
      }
      this.meta = data;
      this.configured = true;
    } catch (error) {
      this.error = error;
      this.configured = true;
    }
    return this;
  }

  isConfigured() {
    return this.configured;
  }

  isCorrupted() {
    return this.configured && !this.meta;
  }

  isUnlocked() {
    return !!this.key;
  }

  getKey() {
    if (!this.key) throw new Error('本地资料尚未解锁');
    return this.key;
  }

  lock() {
    if (this.key) this.key.fill(0);
    this.key = null;
  }

  async setup(pass) {
    if (this.configured) throw new Error('本地密码已经设置');
    const validation = validatePass(pass);
    if (!validation.ok) throw new Error(validation.message);
    const dek = randomBytes(32);
    await this._write(pass, dek, Date.now());
    this.key = dek;
    return Buffer.from(dek);
  }

  async unlock(pass) {
    if (!this.meta) throw new Error(this.error ? this.error.message : '本地密码尚未设置');
    if (typeof pass !== 'string' || !pass) return false;
    const kdf = this.meta.kdf;
    let kek;
    try {
      kek = await derive(pass, Buffer.from(kdf.salt, 'base64'), kdf);
      const wrapped = decryptJson(kek, this.meta.wrap, AAD.LOCAL_PASS_WRAP);
      const dek = Buffer.from(String(wrapped.dek || ''), 'base64');
      if (dek.length !== 32) return false;
      const check = decryptJson(dek, this.meta.keyCheck, AAD.LOCAL_PASS_KEY_CHECK);
      if (!check || check.magic !== DEK_MAGIC) return false;
      this.key = dek;
      return true;
    } catch {
      return false;
    } finally {
      if (kek) kek.fill(0);
    }
  }

  async changePass(oldPass, newPass) {
    if (!this.meta) throw new Error('本地密码尚未设置');
    const validation = validatePass(newPass);
    if (!validation.ok) throw new Error(validation.message);
    if (!oldPass) return false;
    let kek;
    let dek;
    try {
      kek = await derive(oldPass, Buffer.from(this.meta.kdf.salt, 'base64'), this.meta.kdf);
      const wrapped = decryptJson(kek, this.meta.wrap, AAD.LOCAL_PASS_WRAP);
      dek = Buffer.from(String(wrapped.dek || ''), 'base64');
      if (dek.length !== 32) return false;
      const check = decryptJson(dek, this.meta.keyCheck, AAD.LOCAL_PASS_KEY_CHECK);
      if (!check || check.magic !== DEK_MAGIC) return false;
    } catch {
      return false;
    } finally {
      if (kek) kek.fill(0);
    }
    await this._write(newPass, dek, this.meta.createdAt || Date.now());
    return true;
  }

  async _write(pass, dek, createdAt) {
    const kdf = { name: 'pbkdf2-sha256', iterations: 120000, keylen: 32 };
    const salt = randomBytes(16);
    const kek = await derive(pass, salt, kdf);
    let wrap;
    let keyCheck;
    try {
      wrap = encryptJson(kek, { dek: dek.toString('base64') }, AAD.LOCAL_PASS_WRAP);
      keyCheck = encryptJson(dek, { magic: DEK_MAGIC }, AAD.LOCAL_PASS_KEY_CHECK);
    } finally {
      kek.fill(0);
    }
    const now = Date.now();
    const meta = {
      v: FILE_VERSION,
      kdf: { ...kdf, salt: salt.toString('base64') },
      wrap,
      keyCheck,
      createdAt: Number(createdAt) || now,
      updatedAt: now,
    };
    await this.storage.setItem(STORAGE_KEY, JSON.stringify(meta));
    this.meta = meta;
    this.configured = true;
    this.error = null;
  }
}

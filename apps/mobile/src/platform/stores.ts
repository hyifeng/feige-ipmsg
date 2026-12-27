// @ts-nocheck
import { Buffer } from 'buffer';
import {
  createIdentity,
  exportPrivateKey,
  identityFromPublicKey,
  identityOfPeerKey,
  importPrivateKey,
  isIdentity,
  peerKeyOf,
  publicKeyFromPrivateKey,
} from '@feige/protocol';
import { AAD, decryptJson, encryptJson, isEnvelope } from './crypto';

const IDENTITY_KEY = 'feige:identity';
const CONTACTS_KEY = 'feige:contacts';
const PAIRINGS_KEY = 'feige:pairings';

export function cleanAlias(value) {
  return String(value == null ? '' : value)
    .normalize('NFKC')
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/[\u200b-\u200f\u202a-\u202e\u2060-\u206f]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 32);
}

export async function loadOrCreateIdentity(storage, key) {
  try {
    const raw = await storage.getItem(IDENTITY_KEY);
    if (raw) {
      let record = JSON.parse(raw);
      if (isEnvelope(record)) record = decryptJson(key, record, AAD.IDENTITY);
      if (record && record.v === 1 && typeof record.privateKey === 'string' && isIdentity(record.id)) {
        const privateKey = importPrivateKey(record.privateKey);
        const publicKey = publicKeyFromPrivateKey(privateKey);
        const id = identityFromPublicKey(publicKey);
        if (id === record.id) {
          return { id, publicKey, privateKey };
        }
      }
    }
  } catch {
    /* damaged record -> recreate */
  }
  const identity = createIdentity();
  const envelope = encryptJson(key, {
    v: 1,
    id: identity.id,
    privateKey: exportPrivateKey(identity.privateKey),
  }, AAD.IDENTITY);
  await storage.setItem(IDENTITY_KEY, JSON.stringify(envelope));
  return identity;
}

export class ContactsStore {
  constructor(storage, key) {
    this.storage = storage;
    this.key = key;
    this.entries = new Map();
    this.queue = Promise.resolve();
  }

  async init() {
    try {
      const raw = await this.storage.getItem(CONTACTS_KEY);
      if (!raw) return this;
      let data = JSON.parse(raw);
      if (isEnvelope(data)) data = decryptJson(this.key, data, AAD.CONTACTS);
      const contacts = data && data.v === 1 && data.contacts ? data.contacts : {};
      for (const [identity, record] of Object.entries(contacts)) {
        if (!isIdentity(identity) || !record) continue;
        const alias = cleanAlias(record.alias);
        if (alias) this.entries.set(identity, { alias, updatedAt: Number(record.updatedAt) || Date.now() });
      }
    } catch {
      /* ignore corrupted contacts */
    }
    return this;
  }

  get(identity) {
    if (!isIdentity(identity)) return null;
    return this.entries.get(identity) || null;
  }

  aliasFor(identity) {
    const record = this.get(identity);
    return record ? record.alias : '';
  }

  aliasForPeerKey(peerKey) {
    return this.aliasFor(identityOfPeerKey(peerKey));
  }

  setAlias(peerKey, value) {
    const identity = identityOfPeerKey(peerKey);
    if (!isIdentity(identity)) throw new Error('无效的联系人身份');
    const alias = cleanAlias(value);
    if (!alias) throw new Error('别名不能为空');
    this.entries.set(identity, { alias, updatedAt: Date.now() });
    this._persist();
    return true;
  }

  removeAlias(peerKey) {
    return this.entries.delete(identityOfPeerKey(peerKey)) && (this._persist(), true);
  }

  list() {
    return [...this.entries.entries()].map(([identity, record]) => ({
      identity,
      alias: record.alias,
      updatedAt: record.updatedAt,
    }));
  }



  _persist() {
    const contacts = {};
    for (const [identity, record] of this.entries) contacts[identity] = record;
    const payload = encryptJson(this.key, { v: 1, contacts }, AAD.CONTACTS);
    this.queue = this.queue
      .then(() => this.storage.setItem(CONTACTS_KEY, JSON.stringify(payload)))
      .catch(() => {});
    return this.queue;
  }

  flush() {
    return this.queue;
  }
}

export async function createPairingStore(storage, key) {
  const records = new Map();
  let queue = Promise.resolve();
  try {
    const raw = await storage.getItem(PAIRINGS_KEY);
    if (raw) {
      let data = JSON.parse(raw);
      if (isEnvelope(data)) data = decryptJson(key, data, AAD.PAIRINGS);
      const peers = data && data.v === 1 && data.peers ? data.peers : {};
      for (const [peerKey, record] of Object.entries(peers)) {
        if (!record || typeof record.key !== 'string') continue;
        const seed = Buffer.from(record.key, 'base64');
        if (seed.length !== 32) continue;
        records.set(peerKey, { key: seed, user: String(record.user || '未知联系人'), updatedAt: Number(record.updatedAt) || 0 });
      }
    }
  } catch {
    /* ignore corrupted pairings */
  }

  const persist = () => {
    const peers = {};
    for (const [peerKey, record] of records) {
      peers[peerKey] = {
        key: record.key.toString('base64'),
        user: record.user,
        updatedAt: record.updatedAt,
      };
    }
    const envelope = encryptJson(key, { v: 1, peers }, AAD.PAIRINGS);
    queue = queue
      .then(() => storage.setItem(PAIRINGS_KEY, JSON.stringify(envelope)))
      .catch(() => {});
    return queue;
  };

  return {
    get(peerKey) {
      const record = records.get(peerKey);
      if (!record) return null;
      return { key: Buffer.from(record.key), user: record.user };
    },
    set(peerKey, value) {
      if (!value || !Buffer.isBuffer(value.key) || value.key.length !== 32) {
        throw new Error('无效的配对密钥');
      }
      records.set(peerKey, {
        key: Buffer.from(value.key),
        user: String(value.user || '未知联系人').slice(0, 64),
        updatedAt: Date.now(),
      });
      persist();
    },
    delete(peerKey) {
      if (!records.delete(peerKey)) return false;
      persist();
      return true;
    },
    list() {
      return [...records.entries()]
        .map(([peerKey, record]) => ({ peerKey, user: record.user }))
        .sort((a, b) => a.user.localeCompare(b.user, 'zh-Hans-CN'));
    },
    flush: () => queue,
  };
}

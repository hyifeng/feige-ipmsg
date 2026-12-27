// @ts-nocheck
import { Buffer } from 'buffer';
import { getCryptoProvider } from '@feige/protocol';

export const AAD = {
  IDENTITY: 'feige:identity:v1',
  SETTINGS: 'feige:settings:v1',
  CONTACTS: 'feige:contacts:v1',
  HISTORY: 'feige:history:v1',
  PAIRINGS: 'feige:secure-pairings:v1',
  LOCAL_PASS_WRAP: 'feige:local-pass-wrap:v2',
  LOCAL_PASS_KEY_CHECK: 'feige:local-pass-key-check:v2',
};

export function isEnvelope(value) {
  return !!(value
    && value.v === 1
    && value.alg === 'aes-256-gcm'
    && typeof value.iv === 'string'
    && typeof value.tag === 'string'
    && typeof value.data === 'string');
}

export function encryptJson(key, value, aad = '') {
  const provider = getCryptoProvider();
  const iv = Buffer.from(provider.randomBytes(12));
  const sealed = provider.aes256GcmEncrypt(
    key,
    iv,
    Buffer.from(JSON.stringify(value), 'utf8'),
    Buffer.from(aad, 'utf8'),
  );
  return {
    v: 1,
    alg: 'aes-256-gcm',
    iv: iv.toString('base64'),
    tag: Buffer.from(sealed.tag).toString('base64'),
    data: Buffer.from(sealed.ciphertext).toString('base64'),
  };
}

export function decryptJson(key, envelope, aad = '') {
  if (!isEnvelope(envelope)) throw new Error('invalid encrypted envelope');
  const provider = getCryptoProvider();
  const plaintext = provider.aes256GcmDecrypt(
    key,
    Buffer.from(envelope.iv, 'base64'),
    Buffer.from(envelope.data, 'base64'),
    Buffer.from(envelope.tag, 'base64'),
    Buffer.from(aad, 'utf8'),
  );
  return JSON.parse(Buffer.from(plaintext).toString('utf8'));
}

export function randomBytes(size) {
  return Buffer.from(getCryptoProvider().randomBytes(size));
}

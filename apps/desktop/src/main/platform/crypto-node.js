'use strict';

const crypto = require('node:crypto');
const { Buffer } = require('buffer');

const ED_PKCS8 = Buffer.from('302e020100300506032b657004220420', 'hex');
const ED_SPKI = Buffer.from('302a300506032b6570032100', 'hex');
const X_PKCS8 = Buffer.from('302e020100300506032b656e04220420', 'hex');
const X_SPKI = Buffer.from('302a300506032b656e032100', 'hex');

function toBytes(value) {
  if (Buffer.isBuffer(value)) return value;
  if (value instanceof Uint8Array) return Buffer.from(value);
  if (value instanceof ArrayBuffer) return Buffer.from(new Uint8Array(value));
  if (ArrayBuffer.isView(value)) return Buffer.from(value.buffer, value.byteOffset, value.byteLength);
  throw new TypeError('expected bytes');
}

function concat(parts) {
  return Buffer.concat(parts.map(toBytes));
}

function edPrivate(seed) {
  return crypto.createPrivateKey({ key: Buffer.concat([ED_PKCS8, toBytes(seed)]), format: 'der', type: 'pkcs8' });
}

function edPublic(raw) {
  return crypto.createPublicKey({ key: Buffer.concat([ED_SPKI, toBytes(raw)]), format: 'der', type: 'spki' });
}

function xPrivate(raw) {
  return crypto.createPrivateKey({ key: Buffer.concat([X_PKCS8, toBytes(raw)]), format: 'der', type: 'pkcs8' });
}

function xPublic(raw) {
  return crypto.createPublicKey({ key: Buffer.concat([X_SPKI, toBytes(raw)]), format: 'der', type: 'spki' });
}

function rawFromSpki(key) {
  return Buffer.from(key.export({ type: 'spki', format: 'der' }).subarray(-32));
}

function rawFromPkcs8(key) {
  return Buffer.from(key.export({ type: 'pkcs8', format: 'der' }).subarray(-32));
}

function sha256(...parts) {
  const hash = crypto.createHash('sha256');
  for (const part of parts) hash.update(toBytes(part));
  return hash.digest();
}

function hmac(key, ...parts) {
  const mac = crypto.createHmac('sha256', toBytes(key));
  for (const part of parts) mac.update(toBytes(part));
  return mac.digest();
}

function hkdf(ikm, salt, info, length) {
  return Buffer.from(crypto.hkdfSync('sha256', toBytes(ikm), toBytes(salt), toBytes(info), Number(length)));
}

function scrypt(password, salt, params, keylen) {
  const N = Number(params && params.N);
  const r = Number(params && params.r);
  const p = Number(params && params.p);
  const maxmem = Math.max(64 * 1024 * 1024, 128 * N * r + 2 * 1024 * 1024);
  return crypto.scryptSync(toBytes(password), toBytes(salt), Number(keylen) || 32, { N, r, p, maxmem });
}

function timingSafeEqual(left, right) {
  const a = toBytes(left);
  const b = toBytes(right);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function ed25519GenerateKeypair() {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519');
  const privateRaw = Buffer.from(privateKey.export({ type: 'pkcs8', format: 'der' }).subarray(-32));
  const publicRaw = rawFromSpki(publicKey);
  return { publicKey: publicRaw, privateKey: privateRaw };
}

function ed25519PublicKey(privateKey) {
  return rawFromSpki(crypto.createPublicKey(edPrivate(privateKey)));
}

function ed25519Sign(privateKey, data) {
  return crypto.sign(null, toBytes(data), edPrivate(privateKey));
}

function ed25519Verify(publicKey, data, signature) {
  try {
    return crypto.verify(null, toBytes(data), edPublic(publicKey), toBytes(signature));
  } catch {
    return false;
  }
}

function x25519GenerateKeypair() {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('x25519');
  return { publicKey: rawFromSpki(publicKey), privateKey: rawFromPkcs8(privateKey) };
}

function x25519PublicKey(privateKey) {
  return rawFromSpki(crypto.createPublicKey(xPrivate(privateKey)));
}

function x25519SharedSecret(privateKey, peerPublicKey) {
  return crypto.diffieHellman({ privateKey: xPrivate(privateKey), publicKey: xPublic(peerPublicKey) });
}

function aes256GcmEncrypt(key, iv, plaintext, aad) {
  const cipher = crypto.createCipheriv('aes-256-gcm', toBytes(key), toBytes(iv));
  if (aad != null) cipher.setAAD(toBytes(aad));
  const data = Buffer.concat([cipher.update(toBytes(plaintext)), cipher.final()]);
  return { ciphertext: data, tag: cipher.getAuthTag() };
}

function aes256GcmDecrypt(key, iv, ciphertext, tag, aad) {
  const decipher = crypto.createDecipheriv('aes-256-gcm', toBytes(key), toBytes(iv));
  if (aad != null) decipher.setAAD(toBytes(aad));
  decipher.setAuthTag(toBytes(tag));
  return Buffer.concat([decipher.update(toBytes(ciphertext)), decipher.final()]);
}

function createNodeCryptoProvider() {
  return {
    randomBytes: (size) => crypto.randomBytes(size),
    sha256,
    hmac,
    hkdf,
    scrypt,
    timingSafeEqual,
    ed25519GenerateKeypair,
    ed25519PublicKey,
    ed25519Sign,
    ed25519Verify,
    x25519GenerateKeypair,
    x25519PublicKey,
    x25519SharedSecret,
    aes256GcmEncrypt,
    aes256GcmDecrypt,
  };
}

module.exports = { createNodeCryptoProvider };

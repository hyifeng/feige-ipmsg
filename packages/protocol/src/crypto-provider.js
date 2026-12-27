'use strict';

const { Buffer } = require('buffer');
const { ed25519, x25519 } = require('@noble/curves/ed25519');
const { sha256: nobleSha256 } = require('@noble/hashes/sha256');
const { hmac: nobleHmac } = require('@noble/hashes/hmac');
const { hkdf: nobleHkdf } = require('@noble/hashes/hkdf');
const { scrypt: nobleScrypt } = require('@noble/hashes/scrypt');
const { gcm } = require('@noble/ciphers/aes');

function toBytes(value) {
  if (value instanceof Uint8Array) return value;
  if (value instanceof ArrayBuffer) return new Uint8Array(value);
  if (ArrayBuffer.isView(value)) return new Uint8Array(value.buffer, value.byteOffset, value.byteLength);
  throw new TypeError('expected bytes');
}

function concatBytes(parts) {
  const list = parts.filter((part) => part != null).map(toBytes);
  let total = 0;
  for (const part of list) total += part.length;
  const out = Buffer.alloc(total);
  let offset = 0;
  for (const part of list) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
}

function timingSafeEqual(left, right) {
  const a = toBytes(left);
  const b = toBytes(right);
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let index = 0; index < a.length; index += 1) diff |= a[index] ^ b[index];
  return diff === 0;
}

function randomBytes(size) {
  const length = Number(size);
  if (!Number.isInteger(length) || length < 0) throw new RangeError('invalid random byte length');
  const out = Buffer.alloc(length);
  const source = globalThis.crypto;
  if (!source || typeof source.getRandomValues !== 'function') {
    throw new Error('CSPRNG unavailable');
  }
  source.getRandomValues(out);
  return out;
}

function sha256(...parts) {
  const hash = nobleSha256.create();
  for (const part of parts) hash.update(toBytes(part));
  return Buffer.from(hash.digest());
}

function hmac(key, ...parts) {
  return Buffer.from(nobleHmac(nobleSha256, toBytes(key), concatBytes(parts)));
}

function hkdf(ikm, salt, info, length) {
  return Buffer.from(nobleHkdf(nobleSha256, toBytes(ikm), toBytes(salt), toBytes(info), Number(length)));
}

function scrypt(password, salt, params, keylen) {
  const options = {
    N: Number(params && params.N),
    r: Number(params && params.r),
    p: Number(params && params.p),
    dkLen: Number(keylen) || Number(params && params.keylen) || 32,
  };
  return Buffer.from(nobleScrypt(toBytes(password), toBytes(salt), options));
}

function ed25519GenerateKeypair() {
  const privateKey = randomBytes(32);
  const publicKey = Buffer.from(ed25519.getPublicKey(privateKey));
  return { publicKey, privateKey };
}

function ed25519PublicKey(privateKey) {
  return Buffer.from(ed25519.getPublicKey(toBytes(privateKey)));
}

function ed25519Sign(privateKey, data) {
  return Buffer.from(ed25519.sign(toBytes(data), toBytes(privateKey)));
}

function ed25519Verify(publicKey, data, signature) {
  try {
    return ed25519.verify(toBytes(signature), toBytes(data), toBytes(publicKey));
  } catch {
    return false;
  }
}

function x25519GenerateKeypair() {
  const privateKey = randomBytes(32);
  const publicKey = Buffer.from(x25519.getPublicKey(privateKey));
  return { publicKey, privateKey };
}

function x25519PublicKey(privateKey) {
  return Buffer.from(x25519.getPublicKey(toBytes(privateKey)));
}

function x25519SharedSecret(privateKey, peerPublicKey) {
  return Buffer.from(x25519.getSharedSecret(toBytes(privateKey), toBytes(peerPublicKey)));
}

function aes256GcmEncrypt(key, iv, plaintext, aad) {
  const data = toBytes(plaintext);
  const auth = aad == null ? undefined : toBytes(aad);
  const sealed = gcm(toBytes(key), toBytes(iv), auth).encrypt(data);
  const out = Buffer.from(sealed);
  const tagLength = 16;
  return {
    ciphertext: Buffer.from(out.subarray(0, out.length - tagLength)),
    tag: Buffer.from(out.subarray(out.length - tagLength)),
  };
}

function aes256GcmDecrypt(key, iv, ciphertext, tag, aad) {
  const auth = aad == null ? undefined : toBytes(aad);
  const sealed = concatBytes([toBytes(ciphertext), toBytes(tag)]);
  return Buffer.from(gcm(toBytes(key), toBytes(iv), auth).decrypt(sealed));
}

function createJsCryptoProvider() {
  return {
    randomBytes,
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

let activeProvider = createJsCryptoProvider();

function setCryptoProvider(provider) {
  if (!provider || typeof provider !== 'object') throw new TypeError('invalid crypto provider');
  const required = [
    'randomBytes', 'sha256', 'hmac', 'hkdf', 'scrypt', 'timingSafeEqual',
    'ed25519GenerateKeypair', 'ed25519PublicKey', 'ed25519Sign', 'ed25519Verify',
    'x25519GenerateKeypair', 'x25519PublicKey', 'x25519SharedSecret',
    'aes256GcmEncrypt', 'aes256GcmDecrypt',
  ];
  for (const name of required) {
    if (typeof provider[name] !== 'function') throw new TypeError(`crypto provider missing ${name}`);
  }
  activeProvider = provider;
}

function getCryptoProvider() {
  return activeProvider;
}

module.exports = {
  createJsCryptoProvider,
  setCryptoProvider,
  getCryptoProvider,
  toBytes,
  concatBytes,
  timingSafeEqual,
};

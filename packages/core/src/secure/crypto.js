'use strict';

const { Buffer } = require('buffer');
const { getCryptoProvider } = require('@feige/protocol');
const { t } = require('@feige/i18n');

function sha256(...parts) {
  return getCryptoProvider().sha256(...parts);
}

function hmac(key, ...parts) {
  return getCryptoProvider().hmac(key, ...parts);
}

function hkdf(ikm, salt, info, length) {
  return Buffer.from(getCryptoProvider().hkdf(ikm, salt, Buffer.from(info), length));
}

function xorZero(buffer) {
  let value = 0;
  for (const byte of buffer) value |= byte;
  return value === 0;
}

function jsonBuffer(value) {
  return Buffer.from(JSON.stringify(value));
}

function encryptFrame(key, noncePrefix, counter, payload) {
  const plaintext = jsonBuffer(payload);
  const nonce = Buffer.alloc(12);
  noncePrefix.copy(nonce, 0);
  nonce.writeUInt32BE(counter >>> 0, 8);
  const aad = Buffer.from(`${noncePrefix.toString('hex')}:${counter}`);
  const sealed = getCryptoProvider().aes256GcmEncrypt(key, nonce, plaintext, aad);
  return {
    t: 'enc',
    n: counter,
    d: Buffer.from(sealed.ciphertext).toString('base64'),
    tag: Buffer.from(sealed.tag).toString('base64'),
  };
}

function decryptFrame(key, noncePrefix, expectedCounter, frame) {
  const counter = Number(frame.n);
  if (counter !== expectedCounter) throw new Error(t('main.secure.error.messageOrder'));
  const nonce = Buffer.alloc(12);
  noncePrefix.copy(nonce, 0);
  nonce.writeUInt32BE(counter >>> 0, 8);
  const aad = Buffer.from(`${noncePrefix.toString('hex')}:${counter}`);
  const plaintext = getCryptoProvider().aes256GcmDecrypt(
    key,
    nonce,
    Buffer.from(String(frame.d || ''), 'base64'),
    Buffer.from(String(frame.tag || ''), 'base64'),
    aad,
  );
  return JSON.parse(Buffer.from(plaintext).toString('utf8'));
}

module.exports = {
  sha256,
  hmac,
  hkdf,
  xorZero,
  jsonBuffer,
  encryptFrame,
  decryptFrame,
};

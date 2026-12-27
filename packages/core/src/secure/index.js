'use strict';

const { SecureManager } = require('./manager');
const { FrameSocket } = require('./frame-socket');
const { createMemoryStore } = require('./memory-store');
const {
  sha256,
  hmac,
  hkdf,
  xorZero,
  encryptFrame,
  decryptFrame,
} = require('./crypto');

module.exports = {
  SecureManager,
  FrameSocket,
  createMemoryStore,
  sha256,
  hmac,
  hkdf,
  xorZero,
  encryptFrame,
  decryptFrame,
};

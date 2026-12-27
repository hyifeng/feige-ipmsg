'use strict';

const core = require('@feige/core');
const { SecurePairingStore } = require('./pairing-store');

module.exports = {
  SecureManager: core.SecureManager,
  SecurePairingStore,
  FrameSocket: core.FrameSocket,
  createMemoryStore: core.createMemoryStore,
  sha256: core.sha256,
  hmac: core.hmac,
  hkdf: core.hkdf,
  encryptFrame: core.encryptFrame,
  decryptFrame: core.decryptFrame,
};

'use strict';

const os = require('node:os');
const { setDefaultPlatform } = require('@feige/core');
const lan = require('./lan-io');
const files = require('./files');
const webrtc = require('./webrtc-werift');

const platform = {
  hostname: () => os.hostname(),
  lanAddresses: lan.lanAddresses,
  profileAddresses: lan.profileAddresses,
  networkSignature: lan.networkSignature,
  broadcastTargets: lan.broadcastTargets,
  lan,
  files,
  webrtc,
  WebSocketImpl: globalThis.WebSocket,
};

let registered = false;

function register() {
  if (registered) return platform;
  registered = true;
  setDefaultPlatform(platform);
  return platform;
}

module.exports = { platform, register, ...lan };

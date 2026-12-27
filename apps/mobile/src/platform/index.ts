// @ts-nocheck
import { setDefaultPlatform } from '@feige/core';
import { lan, initializeNetwork, refreshNetworkInfo, getCachedNetwork } from './lan-io';
import { files } from './files';
import { webrtc } from './webrtc';

export const mobilePlatform = {
  hostname: () => getCachedNetwork().hostname || 'Android',
  lanAddresses: lan.lanAddresses,
  profileAddresses: lan.profileAddresses,
  networkSignature: lan.networkSignature,
  lan,
  files,
  webrtc,
  WebSocketImpl: globalThis.WebSocket,
};

let registered = false;

export function registerMobilePlatform() {
  if (registered) return mobilePlatform;
  registered = true;
  setDefaultPlatform(mobilePlatform);
  return mobilePlatform;
}

export { lan, files, webrtc, initializeNetwork, refreshNetworkInfo, getCachedNetwork };
export { FeigeNative } from './native';

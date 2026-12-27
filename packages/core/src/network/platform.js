'use strict';

let defaultPlatform = null;

function setDefaultPlatform(platform) {
  defaultPlatform = platform;
}

function getDefaultPlatform() {
  if (!defaultPlatform) {
    throw new Error('Feige core platform is not configured; call setDefaultPlatform() first');
  }
  return defaultPlatform;
}

function resolvePlatform(override) {
  if (!override) return getDefaultPlatform();
  if (!defaultPlatform) return override;
  return { ...defaultPlatform, ...override };
}

module.exports = { setDefaultPlatform, getDefaultPlatform, resolvePlatform };

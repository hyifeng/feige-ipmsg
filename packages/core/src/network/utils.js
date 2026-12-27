'use strict';

const { getCryptoProvider } = require('@feige/protocol');

function now() {
  return Date.now();
}

function uid() {
  return getCryptoProvider().randomBytes(8).toString('hex');
}

function computeSpeed(samples) {
  if (!samples || samples.length < 2) return 0;
  const first = samples[0];
  const last = samples[samples.length - 1];
  const seconds = (last[0] - first[0]) / 1000;
  if (seconds < 0.2) return 0;
  return Math.max(0, Math.round((last[1] - first[1]) / seconds));
}

function ipv4Broadcast(address, netmask) {
  try {
    const ip = address.split('.').reduce((acc, part) => ((acc << 8) + Number(part)) >>> 0, 0);
    const mask = String(netmask || '255.255.255.255')
      .split('.')
      .reduce((acc, part) => ((acc << 8) + Number(part)) >>> 0, 0);
    const broadcast = (ip | (~mask >>> 0)) >>> 0;
    return [broadcast >>> 24, (broadcast >>> 16) & 255, (broadcast >>> 8) & 255, broadcast & 255].join('.');
  } catch {
    return '255.255.255.255';
  }
}

module.exports = {
  now,
  uid,
  computeSpeed,
  ipv4Broadcast,
};

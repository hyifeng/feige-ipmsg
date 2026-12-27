'use strict';

const { Buffer } = require('buffer');
const { RTCPeerConnection } = require('werift');

function normalizeChannel(channel) {
  return {
    get label() { return channel.label; },
    get readyState() { return channel.readyState; },
    get bufferedAmount() { return channel.bufferedAmount; },
    setBufferedAmountLowThreshold(value) { channel.bufferedAmountLowThreshold = value; },
    send(data) {
      channel.send(Buffer.isBuffer(data) ? data : Buffer.from(data));
    },
    close() { channel.close(); },
    onMessage(callback) {
      channel.onMessage.subscribe((data) => callback(Buffer.isBuffer(data) ? data : Buffer.from(data)));
    },
    onStateChange(callback) { channel.stateChange.subscribe(callback); },
    onBufferedAmountLow(callback) { channel.bufferedAmountLow.subscribe(callback); },
    onError(callback) { channel.error.subscribe(callback); },
  };
}

function createPeerConnection(config) {
  const pc = new RTCPeerConnection(config);
  return {
    get connectionState() { return pc.connectionState; },
    get localDescription() { return pc.localDescription; },
    get remoteDescription() { return pc.remoteDescription; },
    createDataChannel(label, options) {
      return normalizeChannel(pc.createDataChannel(label, options));
    },
    createOffer(...args) { return pc.createOffer(...args); },
    setLocalDescription(...args) { return pc.setLocalDescription(...args); },
    setRemoteDescription(...args) { return pc.setRemoteDescription(...args); },
    createAnswer(...args) { return pc.createAnswer(...args); },
    addIceCandidate(...args) { return pc.addIceCandidate(...args); },
    close() { return pc.close(); },
    onDataChannel(callback) {
      pc.onDataChannel.subscribe((channel) => callback(normalizeChannel(channel)));
    },
    onIceCandidate(callback) { pc.onIceCandidate.subscribe(callback); },
    onConnectionStateChange(callback) { pc.connectionStateChange.subscribe(callback); },
  };
}

module.exports = { createPeerConnection };

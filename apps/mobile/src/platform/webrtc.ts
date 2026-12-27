// @ts-nocheck
import { Buffer } from 'buffer';
import { RTCPeerConnection } from 'react-native-webrtc';

function toBuffer(value) {
  if (Buffer.isBuffer(value)) return value;
  if (value instanceof ArrayBuffer) return Buffer.from(new Uint8Array(value));
  if (ArrayBuffer.isView(value)) return Buffer.from(value.buffer, value.byteOffset, value.byteLength);
  if (typeof value === 'string') return Buffer.from(value, 'utf8');
  return Buffer.from([]);
}

function normalizeChannel(channel) {
  const messageListeners = [];
  const stateListeners = [];
  const lowListeners = [];
  const errorListeners = [];

  channel.onmessage = (event) => {
    const data = toBuffer(event && event.data);
    for (const listener of messageListeners) listener(data);
  };
  channel.onopen = () => {
    for (const listener of stateListeners) listener('open');
  };
  channel.onclose = () => {
    for (const listener of stateListeners) listener('closed');
  };
  channel.onbufferedamountlow = () => {
    for (const listener of lowListeners) listener();
  };
  channel.onerror = (event) => {
    const error = new Error((event && event.error && event.error.message) || 'WebRTC DataChannel error');
    for (const listener of errorListeners) listener(error);
  };

  return {
    get label() { return channel.label; },
    get readyState() { return channel.readyState; },
    get bufferedAmount() { return channel.bufferedAmount; },
    setBufferedAmountLowThreshold(value) { channel.bufferedAmountLowThreshold = value; },
    send(data) {
      const bytes = Buffer.isBuffer(data) ? data : Buffer.from(data);
      const arrayBuffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
      channel.send(arrayBuffer);
    },
    close() {
      try {
        channel.close();
      } catch {
        /* ignore */
      }
    },
    onMessage(listener) { messageListeners.push(listener); },
    onStateChange(listener) {
      stateListeners.push(listener);
      if (channel.readyState === 'open') setTimeout(() => listener('open'), 0);
    },
    onBufferedAmountLow(listener) { lowListeners.push(listener); },
    onError(listener) { errorListeners.push(listener); },
  };
}

function createPeerConnection(config = {}) {
  const iceServers = (config.iceServers || []).map((server) => ({
    urls: server.urls || server.url,
    ...(server.username ? { username: server.username } : {}),
    ...(server.credential ? { credential: server.credential } : {}),
  }));
  const pc = new RTCPeerConnection({ iceServers });
  const dataChannelListeners = [];
  const iceListeners = [];
  const stateListeners = [];

  pc.ondatachannel = (event) => {
    if (!event || !event.channel) return;
    const wrapped = normalizeChannel(event.channel);
    for (const listener of dataChannelListeners) listener(wrapped);
  };
  pc.onicecandidate = (event) => {
    if (!event || !event.candidate) return;
    const candidate = typeof event.candidate.toJSON === 'function'
      ? event.candidate.toJSON()
      : event.candidate;
    for (const listener of iceListeners) listener(candidate);
  };
  pc.onconnectionstatechange = () => {
    for (const listener of stateListeners) listener(pc.connectionState);
  };

  return {
    get connectionState() { return pc.connectionState; },
    get localDescription() { return pc.localDescription; },
    get remoteDescription() { return pc.remoteDescription; },
    createDataChannel(label, options) {
      return normalizeChannel(pc.createDataChannel(label, options));
    },
    createOffer(options) { return pc.createOffer(options); },
    setLocalDescription(description) { return pc.setLocalDescription(description); },
    setRemoteDescription(description) { return pc.setRemoteDescription(description); },
    createAnswer() { return pc.createAnswer(); },
    addIceCandidate(candidate) { return pc.addIceCandidate(candidate); },
    close() { try { pc.close(); } catch { /* ignore */ } },
    onDataChannel(listener) { dataChannelListeners.push(listener); },
    onIceCandidate(listener) { iceListeners.push(listener); },
    onConnectionStateChange(listener) {
      stateListeners.push(listener);
      if (pc.connectionState && pc.connectionState !== 'new') setTimeout(() => listener(pc.connectionState), 0);
    },
  };
}

export const webrtc = { createPeerConnection };

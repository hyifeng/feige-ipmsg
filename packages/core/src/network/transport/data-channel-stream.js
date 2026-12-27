'use strict';

const { Buffer } = require('buffer');
const { t } = require('@feige/i18n');
const { Emitter } = require('../../runtime/emitter');

const CHUNK_BYTES = 64 * 1024;
const HIGH_WATER_BYTES = 1024 * 1024;
const LOW_WATER_BYTES = 256 * 1024;

function toBuffer(value) {
  if (Buffer.isBuffer(value)) return value;
  if (value instanceof Uint8Array) return Buffer.from(value);
  if (value instanceof ArrayBuffer) return Buffer.from(new Uint8Array(value));
  if (ArrayBuffer.isView(value)) return Buffer.from(value.buffer, value.byteOffset, value.byteLength);
  return Buffer.from(String(value));
}

/**
 * 把平台 WebRTC DataChannel 适配成与 Node net.Socket 兼容的字节流。
 *
 * 支持：on/once/removeListener/emit、write/end/destroy、pause/resume、
 * data/connect/drain/end/close/error 事件。不依赖 node:stream。
 */
class DataChannelStream extends Emitter {
  constructor(channel, options = {}) {
    super();
    this.channel = channel;
    this.peerKey = options.peerKey || '';
    this.purpose = options.purpose || '';
    this.transport = 'direct';
    this.connected = false;
    this.channelClosed = false;
    this.destroyed = false;
    this.paused = false;
    this.ending = false;
    this.ended = false;
    this.endEmitted = false;
    this.closeEmitted = false;
    this.readQueue = [];
    this.writeQueue = [];
    this.writeOffset = 0;
    this.waitingDrain = false;
    this.closeTimer = null;
    this.connectTimer = null;

    if (typeof channel.setBufferedAmountLowThreshold === 'function') {
      channel.setBufferedAmountLowThreshold(LOW_WATER_BYTES);
    }
    channel.onMessage((data) => this._onMessage(data));
    channel.onStateChange((state) => {
      if (state === 'open') this._markOpen();
      else if (state === 'closed') this._markClosed();
    });
    channel.onBufferedAmountLow(() => this._flush());
    channel.onError((error) => this.destroy(error));

    if (channel.readyState === 'open') {
      setTimeout(() => this._markOpen(), 0);
    } else {
      this.connectTimer = setTimeout(() => {
        if (!this.connected && !this.channelClosed) {
          this.destroy(new Error(t('main.network.error.directChannelTimeout')));
        }
      }, 45000);
    }
  }

  on(event, listener) {
    super.on(event, listener);
    if (event === 'data') setTimeout(() => this._flushRead(), 0);
    return this;
  }

  _onMessage(data) {
    if (this.destroyed) return;
    this.readQueue.push(toBuffer(data));
    setTimeout(() => this._flushRead(), 0);
  }

  _flushRead() {
    if (this.destroyed || this.paused) return;
    while (this.readQueue.length && !this.paused && this.listenerCount('data') > 0) {
      const chunk = this.readQueue.shift();
      this.emit('data', chunk);
    }
    if (this.channelClosed && !this.paused && !this.readQueue.length && !this.endEmitted) {
      this.endEmitted = true;
      this.emit('end');
    }
  }

  pause() {
    this.paused = true;
  }

  resume() {
    this.paused = false;
    this._flushRead();
  }

  _markOpen() {
    if (this.connected || this.destroyed || this.channelClosed) return;
    if (this.connectTimer) clearTimeout(this.connectTimer);
    this.connectTimer = null;
    this.connected = true;
    this.emit('connect');
    this._flush();
    this._flushRead();
  }

  _markClosed() {
    if (this.channelClosed) return;
    this.channelClosed = true;
    this._flushRead();
    this.destroy();
  }

  write(chunk) {
    if (this.destroyed || this.channelClosed || this.ending) return false;
    if (chunk == null || chunk.length === 0) return true;
    this.writeQueue.push(toBuffer(chunk));
    if (!this.connected) {
      this.waitingDrain = true;
      return false;
    }
    this._flush();
    if (this.writeQueue.length === 0 && !this.waitingDrain) return true;
    this.waitingDrain = true;
    return false;
  }

  end(chunk) {
    if (chunk) this.write(chunk);
    this.ending = true;
    this._flush();
    return this;
  }

  _flush() {
    if (!this.connected || this.destroyed || this.channelClosed) {
      if (this.ending && (this.destroyed || this.channelClosed)) this._finish();
      return;
    }
    while (this.writeQueue.length) {
      if (this.channel.bufferedAmount > HIGH_WATER_BYTES) {
        this.waitingDrain = true;
        return;
      }
      const current = this.writeQueue[0];
      const remaining = current.length - this.writeOffset;
      const piece = remaining > CHUNK_BYTES
        ? current.subarray(this.writeOffset, this.writeOffset + CHUNK_BYTES)
        : current.subarray(this.writeOffset);
      try {
        this.channel.send(piece);
      } catch (error) {
        this.destroy(error);
        return;
      }
      this.writeOffset += piece.length;
      if (this.writeOffset >= current.length) {
        this.writeQueue.shift();
        this.writeOffset = 0;
      }
    }
    if (this.waitingDrain) {
      this.waitingDrain = false;
      this.emit('drain');
    }
    if (this.ending) this._finish();
  }

  _finish() {
    if (this.closeTimer || this.channelClosed || this.destroyed) return;
    const wait = () => {
      this.closeTimer = null;
      if (this.destroyed) return;
      if (this.channel && this.channel.bufferedAmount > 0) {
        this.closeTimer = setTimeout(wait, 50);
        return;
      }
      try {
        this.channel.close();
      } catch {
        /* ignore */
      }
      this.emit('finish');
      this.destroy();
    };
    // 给 SCTP 一点时间把最后的数据交给 DTLS/ICE。
    this.closeTimer = setTimeout(wait, 120);
  }

  destroy(error) {
    if (this.destroyed) return;
    this.destroyed = true;
    if (this.connectTimer) clearTimeout(this.connectTimer);
    this.connectTimer = null;
    if (this.closeTimer) clearTimeout(this.closeTimer);
    this.closeTimer = null;
    this.readQueue = [];
    this.writeQueue = [];
    this.writeOffset = 0;
    if (error && this.listenerCount('error') > 0) this.emit('error', error);
    try {
      if (this.channel) this.channel.close();
    } catch {
      /* ignore */
    }
    if (!this.closeEmitted) {
      this.closeEmitted = true;
      this.emit('close');
    }
  }

  setTimeout() {}
  setNoDelay() {}
  setKeepAlive() {}
}

module.exports = { DataChannelStream };

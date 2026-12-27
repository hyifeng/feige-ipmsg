// @ts-nocheck
import { Buffer } from 'buffer';
import { Emitter } from '@feige/core';
import { FeigeNative, TcpEvents } from './native';

const HIGH_WATER_BYTES = 128 * 1024;

let nextConnectionId = 1;
let nextServerId = 1;

const sockets = new Map();
const servers = new Map();

class NativeTcpSocket extends Emitter {
  constructor(connectionId, info = {}) {
    super();
    this.id = connectionId;
    this.remoteAddress = info.remoteAddress || '';
    this.remotePort = Number(info.remotePort) || 0;
    this.destroyed = false;
    this.readyState = info.connected ? 'open' : 'opening';
    this.paused = false;
    this.pausedEvents = [];
    this.writeBufferSize = 0;
    this.needDrain = false;
    this.msgSeq = 0;
    this.pendingSizes = new Map();
    this.timeoutMs = 0;
    this.timeoutTimer = null;
  }

  _touchTimeout() {
    if (!this.timeoutMs) return;
    if (this.timeoutTimer) clearTimeout(this.timeoutTimer);
    this.timeoutTimer = setTimeout(() => {
      this.timeoutTimer = null;
      if (this.listenerCount('timeout') > 0) this.emit('timeout');
    }, this.timeoutMs);
  }

  _handleEvent(event) {
    switch (event.type) {
      case 'connect':
        this.remoteAddress = event.address || this.remoteAddress;
        this.remotePort = Number(event.port) || this.remotePort;
        this.readyState = 'open';
        this.emit('connect');
        break;
      case 'data': {
        const chunk = Buffer.from(String(event.data || ''), 'base64');
        if (this.paused) this.pausedEvents.push(chunk);
        else this.emit('data', chunk);
        break;
      }
      case 'end':
        if (!this.paused && this.pausedEvents.length) {
          while (this.pausedEvents.length) this.emit('data', this.pausedEvents.shift());
        }
        this.emit('end');
        break;
      case 'close':
        this._finish();
        break;
      case 'error': {
        const error = new Error(event.message || event.error || 'TCP socket error');
        if (this.listenerCount('error') > 0) this.emit('error', error);
        break;
      }
      case 'written': {
        const size = Number(this.pendingSizes.get(Number(event.msgId))) || 0;
        this.pendingSizes.delete(Number(event.msgId));
        this.writeBufferSize = Math.max(0, this.writeBufferSize - size);
        if (event.message && this.listenerCount('error') > 0) {
          this.emit('error', new Error(String(event.message)));
        }
        if (this.needDrain && this.writeBufferSize < HIGH_WATER_BYTES) {
          this.needDrain = false;
          this.emit('drain');
        }
        break;
      }
      default:
        break;
    }
  }

  _finish() {
    if (this.destroyed) return;
    this.destroyed = true;
    this.readyState = 'closed';
    if (this.timeoutTimer) clearTimeout(this.timeoutTimer);
    this.timeoutTimer = null;
    sockets.delete(this.id);
    this.emit('close');
  }

  write(buffer) {
    if (this.destroyed || this.readyState === 'closed') throw new Error('Socket is closed.');
    const data = Buffer.isBuffer(buffer) ? buffer : Buffer.from(buffer);
    const msgId = this.msgSeq;
    this.msgSeq += 1;
    this.writeBufferSize += data.length;
    this.pendingSizes.set(msgId, data.length);
    this._touchTimeout();
    FeigeNative.writeTcp(this.id, data.toString('base64'), msgId).catch(() => {});
    const ok = this.writeBufferSize < HIGH_WATER_BYTES;
    if (!ok) this.needDrain = true;
    return ok;
  }

  end(data) {
    if (data) {
      try {
        this.write(data);
      } catch {
        /* ignore */
      }
    }
    if (!this.destroyed) FeigeNative.endTcp(this.id).catch(() => {});
    return this;
  }

  destroy() {
    if (this.destroyed) {
      this._finish();
      return this;
    }
    FeigeNative.destroyTcp(this.id).catch(() => {});
    this._finish();
    return this;
  }

  pause() {
    if (this.paused) return this;
    this.paused = true;
    FeigeNative.pauseTcp(this.id, true).catch(() => {});
    return this;
  }

  resume() {
    if (!this.paused) return;
    this.paused = false;
    FeigeNative.pauseTcp(this.id, false).catch(() => {});
    while (this.pausedEvents.length) this.emit('data', this.pausedEvents.shift());
    return this;
  }

  setTimeout(ms, callback) {
    this.timeoutMs = Number(ms) || 0;
    if (callback) this.once('timeout', callback);
    if (this.timeoutTimer) clearTimeout(this.timeoutTimer);
    this.timeoutTimer = null;
    if (this.timeoutMs) this._touchTimeout();
    return this;
  }

  setNoDelay() {
    return this;
  }

  setKeepAlive() {
    return this;
  }
}

class NativeTcpServer extends Emitter {
  constructor() {
    super();
    this.id = nextServerId;
    nextServerId += 1;
    this.listening = false;
    this.closed = false;
  }

  listen(options = {}, callback) {
    if (this.listening) throw new Error('ERR_SERVER_ALREADY_LISTEN');
    const port = typeof options === 'number' ? options : Number(options.port);
    servers.set(this.id, this);
    const ready = () => {
      this.listening = true;
      this.emit('listening');
      if (typeof callback === 'function') callback();
    };
    FeigeNative.startTcpServer(this.id, port).then(() => {
      ready();
    }).catch((error) => {
      servers.delete(this.id);
      this.emit('error', error instanceof Error ? error : new Error(String(error)));
    });
    return this;
  }

  close(callback) {
    if (callback) this.once('close', callback);
    if (this.closed) return this;
    this.closed = true;
    this.listening = false;
    servers.delete(this.id);
    FeigeNative.closeTcpServer(this.id)
      .catch(() => {})
      .then(() => this.emit('close'));
    return this;
  }
}

TcpEvents.onEvent((event) => {
  if (!event) return;
  if (event.type === 'connection') {
    const server = servers.get(Number(event.serverId));
    const socket = new NativeTcpSocket(Number(event.connectionId), {
      connected: true,
      remoteAddress: event.address,
      remotePort: event.port,
    });
    sockets.set(socket.id, socket);
    if (server) server.emit('connection', socket);
    return;
  }
  const socket = sockets.get(Number(event.connectionId));
  if (socket) socket._handleEvent(event);
});

export function createTcpServer(onConnection) {
  const server = new NativeTcpServer();
  if (typeof onConnection === 'function') server.on('connection', onConnection);
  return server;
}

export function listenTcp(server, port, host) {
  return new Promise((resolve, reject) => {
    const onError = (error) => {
      server.removeListener('listening', onListening);
      reject(error instanceof Error ? error : new Error(String(error)));
    };
    const onListening = () => {
      server.removeListener('error', onError);
      resolve();
    };
    server.once('error', onError);
    server.once('listening', onListening);
    server.listen({ port: Number(port), host });
  });
}

export function connectTcp({ host, port, timeout, keepAlive }) {
  const id = nextConnectionId;
  nextConnectionId += 1;
  const socket = new NativeTcpSocket(id, { connected: false });
  sockets.set(id, socket);
  if (timeout) {
    socket.setTimeout(timeout, () => {
      try {
        socket.destroy();
      } catch {
        /* ignore */
      }
    });
  }
  FeigeNative.connectTcp(id, String(host), Number(port), Number(timeout) || 30000, !!keepAlive).catch(() => {});
  return socket;
}

export { NativeTcpSocket, NativeTcpServer };

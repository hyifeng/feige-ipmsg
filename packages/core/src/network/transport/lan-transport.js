'use strict';

const { Buffer } = require('buffer');
const { t } = require('@feige/i18n');
const { Emitter: EventEmitter } = require('../../runtime/emitter');
const { resolvePlatform } = require('../platform');

/**
 * 局域网传输实现。
 *
 * 对外只暴露：
 * - sendControl(peerKey, packet)
 * - connectStream(peerKey, purpose, meta)
 * - 事件 'datagram' / 'stream' / 'error' / 'warn'
 *
 * 底层 dgram/net 能力由平台适配器 `io` 注入：
 * - createUdpSocket(options)
 * - bindUdp(socket, port)
 * - createTcpServer(onSocket)
 * - listenTcp(server, port, host)
 * - connectTcp({ host, port, timeout, keepAlive })
 * - broadcastTargets()
 */
class LanTransport extends EventEmitter {
  constructor(options = {}) {
    super();
    this.port = Number(options.port) || 0;
    this.discoveryPort = Number(options.discoveryPort) || this.port;
    this.getPeer = options.getPeer || (() => null);
    this.io = options.io || resolvePlatform(options.platform).lan;
    this.started = false;
    this.udp = null;
    this.disco = null;
    this.tcp = null;
    this.sockets = new Set();
  }

  async start() {
    if (this.started) return;
    try {
      this.udp = this.io.createUdpSocket({ type: 'udp4', reuseAddr: true });
      this.udp.on('error', (err) => this.emit('error', err));
      this.udp.on('message', (msg, rinfo) => this.emit('datagram', msg, rinfo, 'service'));
      await this.io.bindUdp(this.udp, this.port);
      try {
        this.udp.setBroadcast(true);
      } catch {
        /* 某些环境不允许，退化为子网广播 */
      }

      if (this.discoveryPort !== this.port) {
        this.disco = this.io.createUdpSocket({ type: 'udp4', reuseAddr: true });
        this.disco.on('error', (err) => this.emit('error', err));
        this.disco.on('message', (msg, rinfo) => this.emit('datagram', msg, rinfo, 'discovery'));
        await this.io.bindUdp(this.disco, this.discoveryPort);
        try {
          this.disco.setBroadcast(true);
        } catch {
          /* ignore */
        }
      } else {
        this.disco = this.udp;
      }

      await this._listenTcp();
      this.started = true;
    } catch (error) {
      await this.stop();
      throw error;
    }
  }

  async _listenTcp() {
    this.tcp = this.io.createTcpServer((socket) => this._onSocket(socket));
    await this.io.listenTcp(this.tcp, this.port, '0.0.0.0');
    this.tcp.on('error', (err) => this.emit('error', err));
  }

  _onSocket(socket) {
    this.sockets.add(socket);
    if (typeof socket.setNoDelay === 'function') socket.setNoDelay(true);
    if (typeof socket.setTimeout === 'function') {
      socket.setTimeout(120000, () => socket.destroy(new Error('连接超时')));
    }
    socket.on('error', () => {});
    socket.on('close', () => this.sockets.delete(socket));
    socket.transport = 'lan';
    this.emit('stream', socket, { transport: 'lan' });
  }

  _endpoint(peer) {
    if (!peer) return null;
    const lan = peer.sources && peer.sources.lan && peer.sources.lan.online
      ? peer.sources.lan
      : null;
    const ip = (lan && lan.ip) || peer.ip;
    const port = (lan && lan.port) || peer.port;
    if (!ip || !port) return null;
    return { ip, port: Number(port) };
  }

  closePeer() {}

  sendControl(peerKey, packet) {
    const endpoint = this._endpoint(this.getPeer(peerKey));
    if (!endpoint) return false;
    return this.sendDatagram(packet, endpoint.ip, endpoint.port, 'service');
  }

  connectStream(peerKey, purpose, meta = {}) {
    const endpoint = this._endpoint(this.getPeer(peerKey));
    if (!endpoint) throw new Error(t('main.error.peerOffline'));
    const port = Number(meta.port) || endpoint.port;
    const timeout = meta.timeout === 0 ? 0 : (Number(meta.timeout) || 60000);
    const socket = this.io.connectTcp({
      host: endpoint.ip,
      port,
      timeout,
      keepAlive: !!meta.keepAlive,
    });
    if (typeof socket.setNoDelay === 'function') socket.setNoDelay(true);
    if (typeof socket.setTimeout === 'function' && timeout) socket.setTimeout(timeout);
    if (typeof socket.setKeepAlive === 'function' && meta.keepAlive) socket.setKeepAlive(true, 30000);
    socket.on('error', () => {});
    socket.peerKey = peerKey;
    socket.transport = 'lan';
    socket.purpose = purpose;
    this.sockets.add(socket);
    socket.on('close', () => this.sockets.delete(socket));
    return socket;
  }

  networkChanged() {
    // 本地地址变化后，旧 TCP 流已经不可用；UDP/TCP 监听仍在 0.0.0.0 上，
    // 广播目标会在下一次发送时重新按当前网卡计算。
    for (const socket of this.sockets) {
      try {
        socket.destroy();
      } catch {
        /* ignore */
      }
    }
    this.sockets.clear();
  }

  sendDatagram(buffer, address, port, channel = 'service') {
    const socket = channel === 'discovery' ? this.disco : this.udp;
    if (!socket || !address) return false;
    socket.send(Buffer.from(buffer), Number(port) || this.port, address, (err) => {
      if (err) this.emit('warn', err);
    });
    return true;
  }

  broadcast(buffer, port) {
    if (!this.disco) return false;
    const payload = Buffer.from(buffer);
    const targetPort = Number(port) || this.discoveryPort;
    let targets = [];
    try {
      targets = this.io.broadcastTargets();
    } catch {
      targets = ['255.255.255.255'];
    }
    for (const target of targets) {
      this.disco.send(payload, targetPort, target, (err) => {
        if (err) this.emit('warn', err);
      });
    }
    return true;
  }

  async stop() {
    this.started = false;

    for (const socket of this.sockets) {
      try {
        socket.destroy();
      } catch {
        /* ignore */
      }
    }
    this.sockets.clear();

    if (this.tcp) {
      const server = this.tcp;
      this.tcp = null;
      try {
        await Promise.race([
          new Promise((resolve) => server.close(() => resolve())),
          new Promise((resolve) => setTimeout(resolve, 800)),
        ]);
      } catch {
        /* ignore */
      }
    }

    if (this.disco && this.disco !== this.udp) {
      try {
        this.disco.close();
      } catch {
        /* ignore */
      }
    }
    this.disco = null;

    if (this.udp) {
      try {
        this.udp.close();
      } catch {
        /* ignore */
      }
    }
    this.udp = null;
  }
}

module.exports = { LanTransport };

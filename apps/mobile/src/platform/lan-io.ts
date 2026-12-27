// @ts-nocheck
import { Buffer } from 'buffer';
import { Emitter } from '@feige/core';
import { FeigeNative, UdpEvents } from './native';
import { createTcpServer, listenTcp, connectTcp } from './tcp';

let nextSocketId = 1;

class NativeUdpSocket extends Emitter {
  constructor() {
    super();
    this.id = nextSocketId;
    nextSocketId += 1;
    this.bound = false;
    this.unsubscribe = UdpEvents.onDatagram((event) => {
      if (!event || Number(event.id) !== this.id) return;
      const data = Buffer.from(event.data || '', 'base64');
      this.emit('message', data, {
        address: event.address,
        port: Number(event.port) || 0,
        family: 'IPv4',
        size: data.length,
      });
    });
  }

  async bind(port) {
    try {
      await FeigeNative.openUdpSocket(this.id, Number(port));
      this.bound = true;
      this.emit('listening');
    } catch (error) {
      this.emit('error', error instanceof Error ? error : new Error(String(error)));
      throw error;
    }
  }

  setBroadcast(enabled) {
    FeigeNative.setUdpBroadcast(this.id, !!enabled).catch(() => {});
  }

  send(buffer, port, address, callback) {
    const data = Buffer.isBuffer(buffer) ? buffer : Buffer.from(buffer);
    FeigeNative.sendUdp(this.id, data.toString('base64'), Number(port), String(address))
      .then(() => { if (callback) callback(null); })
      .catch((error) => { if (callback) callback(error instanceof Error ? error : new Error(String(error))); });
  }

  close(callback) {
    if (this.unsubscribe) {
      this.unsubscribe();
      this.unsubscribe = null;
    }
    FeigeNative.closeUdpSocket(this.id).catch(() => {});
    this.emit('close');
    if (callback) callback();
  }
}

let cachedNetwork = {
  addresses: [],
  broadcastTargets: ['255.255.255.255'],
  signature: '',
  hostname: 'Android',
  filesDir: '',
  cacheDir: '',
};

let initialized = false;

export async function refreshNetworkInfo() {
  try {
    const info = await FeigeNative.getNetworkInfo();
    if (info) {
      cachedNetwork = {
        ...cachedNetwork,
        addresses: Array.isArray(info.addresses) ? info.addresses : [],
        broadcastTargets: Array.isArray(info.broadcastTargets) && info.broadcastTargets.length
          ? [...new Set(['255.255.255.255', ...info.broadcastTargets])]
          : ['255.255.255.255'],
        signature: String(info.signature || ''),
        hostname: String(info.hostname || cachedNetwork.hostname || 'Android'),
      };
    }
  } catch {
    /* keep previous cache */
  }
  return cachedNetwork;
}

export async function initializeNetwork() {
  if (!initialized) {
    initialized = true;
    try {
      const paths = await FeigeNative.getPaths();
      if (paths) {
        cachedNetwork = {
          ...cachedNetwork,
          filesDir: String(paths.filesDir || ''),
          cacheDir: String(paths.cacheDir || ''),
        };
      }
    } catch {
      /* ignore */
    }
  }
  return refreshNetworkInfo();
}

export function getCachedNetwork() {
  return cachedNetwork;
}

function lanAddresses() {
  return [...cachedNetwork.addresses];
}

function profileAddresses() {
  const list = cachedNetwork.addresses.slice(0, 16);
  return list.length ? list : ['127.0.0.1'];
}

function broadcastTargets() {
  return [...cachedNetwork.broadcastTargets];
}

function networkSignature() {
  return cachedNetwork.signature;
}

function createUdpSocket() {
  return new NativeUdpSocket();
}

function bindUdp(socket, port) {
  return new Promise((resolve, reject) => {
    const onError = (error) => {
      socket.removeListener('listening', onListening);
      reject(error);
    };
    const onListening = () => {
      socket.removeListener('error', onError);
      resolve();
    };
    socket.once('error', onError);
    socket.once('listening', onListening);
    socket.bind(port).catch(() => {});
  });
}

export const lan = {
  lanAddresses,
  profileAddresses,
  broadcastTargets,
  networkSignature,
  createUdpSocket,
  bindUdp,
  createTcpServer,
  listenTcp,
  connectTcp,
  refreshNetworkInfo,
  initializeNetwork,
  getCachedNetwork,
};

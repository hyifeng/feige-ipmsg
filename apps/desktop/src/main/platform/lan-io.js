'use strict';

const dgram = require('node:dgram');
const net = require('node:net');
const os = require('node:os');
const { ipv4Broadcast } = require('@feige/core');

function lanAddresses() {
  const addresses = [];
  const interfaces = os.networkInterfaces();
  for (const list of Object.values(interfaces)) {
    for (const info of list || []) {
      const v4 = info.family === 'IPv4' || info.family === 4;
      if (v4 && !info.internal) addresses.push(info.address);
    }
  }
  return [...new Set(addresses)];
}

function profileAddresses() {
  const list = lanAddresses().slice(0, 16);
  if (!list.length) list.push('127.0.0.1');
  return list;
}

function broadcastTargets() {
  const targets = new Set(['255.255.255.255']);
  const interfaces = os.networkInterfaces();
  for (const list of Object.values(interfaces)) {
    for (const info of list || []) {
      const v4 = info.family === 'IPv4' || info.family === 4;
      if (!v4 || info.internal) continue;
      targets.add(ipv4Broadcast(info.address, info.netmask));
    }
  }
  return [...targets];
}

function networkSignature() {
  const parts = [];
  const interfaces = os.networkInterfaces();
  for (const [name, list] of Object.entries(interfaces)) {
    for (const info of list || []) {
      const v4 = info.family === 'IPv4' || info.family === 4;
      if (!v4 || info.internal) continue;
      parts.push(`${name}:${info.address}:${info.netmask || ''}`);
    }
  }
  return parts.sort().join('|');
}

function createUdpSocket(options) {
  return dgram.createSocket(options);
}

function bindUdp(socket, port) {
  return new Promise((resolve, reject) => {
    const onError = (err) => {
      socket.removeListener('listening', onListening);
      reject(err);
    };
    const onListening = () => {
      socket.removeListener('error', onError);
      resolve();
    };
    socket.once('error', onError);
    socket.once('listening', onListening);
    socket.bind(port, '0.0.0.0');
  });
}

function createTcpServer(onSocket) {
  return net.createServer(onSocket);
}

function listenTcp(server, port, host = '0.0.0.0') {
  return new Promise((resolve, reject) => {
    const onError = (err) => {
      server.removeListener('listening', onListening);
      reject(err);
    };
    const onListening = () => {
      server.removeListener('error', onError);
      resolve();
    };
    server.once('error', onError);
    server.once('listening', onListening);
    server.listen(port, host);
  });
}

function connectTcp({ host, port, timeout, keepAlive }) {
  const socket = net.connect({ host, port });
  socket.setNoDelay(true);
  if (timeout) socket.setTimeout(timeout);
  if (keepAlive) socket.setKeepAlive(true, 30000);
  socket.on('error', () => {});
  return socket;
}

const lan = {
  lanAddresses,
  profileAddresses,
  broadcastTargets,
  networkSignature,
  createUdpSocket,
  bindUdp,
  createTcpServer,
  listenTcp,
  connectTcp,
};

module.exports = lan;

// @ts-nocheck
import { NativeModules, DeviceEventEmitter } from 'react-native';

const Native = NativeModules.FeigeNative || {};

export const TcpEvents = {
  onEvent(callback) {
    const subscription = DeviceEventEmitter.addListener('FeigeTcpEvent', (event) => {
      callback(event);
    });
    return () => subscription.remove();
  },
};

export const UdpEvents = {
  onDatagram(callback) {
    const subscription = DeviceEventEmitter.addListener('FeigeUdpMessage', (event) => {
      callback(event);
    });
    return () => subscription.remove();
  },
};

export const FeigeNative = {
  getPaths: () => Native.getPaths(),
  getNetworkInfo: () => Native.getNetworkInfo(),
  openUdpSocket: (id, port) => Native.openUdpSocket(id, port),
  sendUdp: (id, base64, port, address) => Native.sendUdp(id, base64, port, address),
  closeUdpSocket: (id) => Native.closeUdpSocket(id),
  setUdpBroadcast: (id, enabled) => Native.setUdpBroadcast(id, enabled),
  pbkdf2: (password, saltBase64, iterations, keylen) => Native.pbkdf2(password, saltBase64, iterations, keylen),
  statFile: (path) => Native.statFile(path),
  listDir: (path) => Native.listDir(path),
  mkdirs: (path) => Native.mkdirs(path),
  deleteFile: (path) => Native.deleteFile(path),
  exists: (path) => Native.exists(path),
  readChunk: (path, offset, length) => Native.readChunk(path, offset, length),
  openWrite: (path) => Native.openWrite(path),
  writeChunk: (handle, base64) => Native.writeChunk(handle, base64),
  closeWrite: (handle) => Native.closeWrite(handle),
  startTcpServer: (serverId, port) => Native.startTcpServer(serverId, port),
  closeTcpServer: (serverId) => Native.closeTcpServer(serverId),
  connectTcp: (connectionId, host, port, timeoutMs, keepAlive) => Native.connectTcp(connectionId, host, port, timeoutMs, keepAlive),
  writeTcp: (connectionId, base64, msgId) => Native.writeTcp(connectionId, base64, msgId),
  endTcp: (connectionId) => Native.endTcp(connectionId),
  destroyTcp: (connectionId) => Native.destroyTcp(connectionId),
  pauseTcp: (connectionId, paused) => Native.pauseTcp(connectionId, paused),
  startBackgroundService: () => (
    Native.startBackgroundService ? Native.startBackgroundService() : Promise.resolve(false)
  ),
  stopBackgroundService: () => (
    Native.stopBackgroundService ? Native.stopBackgroundService() : Promise.resolve(false)
  ),
  notifyMessage: (peerKey, title, body) => (
    Native.notifyMessage ? Native.notifyMessage(peerKey, title, body) : Promise.resolve(false)
  ),
  notifyTransfer: (peerKey, transferId, title, body) => (
    Native.notifyTransfer
      ? Native.notifyTransfer(peerKey, transferId, title, body)
      : Promise.resolve(false)
  ),
  cancelNotification: (peerKey) => (
    Native.cancelNotification ? Native.cancelNotification(peerKey) : Promise.resolve(false)
  ),
  getNotificationStatus: () => (
    Native.getNotificationStatus ? Native.getNotificationStatus() : Promise.resolve(null)
  ),
  openNotificationSettings: () => (
    Native.openNotificationSettings ? Native.openNotificationSettings() : Promise.resolve(false)
  ),
  createImageThumbnail: (path, maxSize = 420) => (
    Native.createImageThumbnail
      ? Native.createImageThumbnail(path, maxSize)
      : Promise.resolve('')
  ),
  isIgnoringBatteryOptimizations: () => (
    Native.isIgnoringBatteryOptimizations
      ? Native.isIgnoringBatteryOptimizations()
      : Promise.resolve(true)
  ),
  requestIgnoreBatteryOptimizations: () => (
    Native.requestIgnoreBatteryOptimizations
      ? Native.requestIgnoreBatteryOptimizations()
      : Promise.resolve(false)
  ),
};

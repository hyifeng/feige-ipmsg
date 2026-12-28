package io.github.spirithuang.feige

import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Matrix
import android.media.ExifInterface
import android.net.Uri
import android.net.wifi.WifiManager
import android.os.Build
import android.os.PowerManager
import android.provider.Settings
import android.system.Os
import android.system.OsConstants
import android.util.Base64
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.bridge.UiThreadUtil
import com.facebook.react.jstasks.HeadlessJsTaskConfig
import com.facebook.react.jstasks.HeadlessJsTaskContext
import com.facebook.react.modules.core.DeviceEventManagerModule
import java.io.ByteArrayOutputStream
import java.io.File
import java.io.RandomAccessFile
import java.net.DatagramPacket
import java.net.DatagramSocket
import java.net.Inet4Address
import java.net.InetAddress
import java.net.InetSocketAddress
import java.net.NetworkInterface
import java.net.ServerSocket
import java.net.Socket
import java.util.concurrent.Executors
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.atomic.AtomicInteger
import javax.crypto.SecretKeyFactory
import javax.crypto.spec.PBEKeySpec

class FeigeNativeModule(reactContext: ReactApplicationContext) : ReactContextBaseJavaModule(reactContext) {
  override fun getName(): String = "FeigeNative"

  private fun isSymbolicLink(file: File): Boolean {
    return try {
      OsConstants.S_ISLNK(Os.lstat(file.absolutePath).st_mode)
    } catch (_: Throwable) {
      false
    }
  }

  private data class UdpEndpoint(val socket: DatagramSocket, val thread: Thread)

  private data class TcpServerEndpoint(val socket: ServerSocket, val thread: Thread)
  private class TcpConnection(val id: Int, val socket: Socket) {
    val input = socket.getInputStream()
    val output = socket.getOutputStream()
    val pauseLock = Object()
    @Volatile var paused = false
    @Volatile var closed = false
  }

  private val udpSockets = ConcurrentHashMap<Int, UdpEndpoint>()
  private val tcpServers = ConcurrentHashMap<Int, TcpServerEndpoint>()
  private val tcpConnections = ConcurrentHashMap<Int, TcpConnection>()
  private val tcpSeq = AtomicInteger(10000)
  private val tcpWriteExecutor = Executors.newSingleThreadExecutor()
  private val cryptoExecutor = Executors.newSingleThreadExecutor()
  private val writeHandles = ConcurrentHashMap<Int, RandomAccessFile>()
  private val handleSeq = AtomicInteger(1)
  private var multicastLock: WifiManager.MulticastLock? = null
  private var multicastRefs = 0
  private var headlessTaskId: Int? = null

  @Synchronized
  private fun acquireMulticastLock() {
    try {
      val wifi = reactApplicationContext.applicationContext
        .getSystemService(Context.WIFI_SERVICE) as WifiManager
      if (multicastRefs == 0) {
        if (multicastLock == null) {
          multicastLock = wifi.createMulticastLock("feige-udp").also {
            it.setReferenceCounted(false)
          }
        }
        multicastLock?.acquire()
      }
      multicastRefs += 1
    } catch (_: Throwable) {
      // Some Android versions / emulators do not expose a multicast lock.
    }
  }

  @Synchronized
  private fun releaseMulticastLock() {
    try {
      if (multicastRefs > 0) multicastRefs -= 1
      if (multicastRefs == 0) {
        multicastLock?.release()
      }
    } catch (_: Throwable) {
      // ignore
    }
  }

  private fun emitUdp(id: Int, data: ByteArray, address: String?, port: Int) {
    try {
      val payload = Arguments.createMap().apply {
        putInt("id", id)
        putString("data", Base64.encodeToString(data, Base64.NO_WRAP))
        putString("address", address ?: "")
        putInt("port", port)
      }
      reactApplicationContext
        .getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
        .emit("FeigeUdpMessage", payload)
    } catch (_: Throwable) {
      // JS context may already be torn down.
    }
  }

  @ReactMethod
  fun openUdpSocket(id: Int, port: Int, promise: Promise) {
    try {
      closeUdpSocketInternal(id)
      val socket = DatagramSocket(null)
      socket.reuseAddress = true
      socket.broadcast = true
      socket.bind(InetSocketAddress("0.0.0.0", port))
      acquireMulticastLock()
      val thread = Thread {
        val buffer = ByteArray(65535)
        while (!socket.isClosed) {
          try {
            val packet = DatagramPacket(buffer, buffer.size)
            socket.receive(packet)
            val data = packet.data.copyOf(packet.length)
            emitUdp(id, data, packet.address?.hostAddress, packet.port)
          } catch (_: Throwable) {
            if (socket.isClosed) break
          }
        }
      }
      thread.isDaemon = true
      thread.name = "feige-udp-$id"
      udpSockets[id] = UdpEndpoint(socket, thread)
      thread.start()
      promise.resolve(true)
    } catch (error: Throwable) {
      promise.reject("E_UDP_OPEN", error.message ?: "Unable to open UDP socket", error)
    }
  }

  @ReactMethod
  fun setUdpBroadcast(id: Int, enabled: Boolean, promise: Promise) {
    // Broadcast is enabled before bind in openUdpSocket; toggling it on a bound
    // DatagramSocket while the receive thread is blocked can hang some Android versions.
    promise.resolve(true)
  }

  @ReactMethod
  fun pbkdf2(password: String, saltBase64: String, iterations: Int, keylen: Int, promise: Promise) {
    cryptoExecutor.execute {
      try {
        val salt = Base64.decode(saltBase64, Base64.DEFAULT)
        val spec = PBEKeySpec(password.toCharArray(), salt, iterations, keylen * 8)
        val factory = SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256")
        val derived = factory.generateSecret(spec).encoded
        promise.resolve(Base64.encodeToString(derived, Base64.NO_WRAP))
      } catch (error: Throwable) {
        promise.reject("E_PBKDF2", error.message ?: "Unable to derive key", error)
      }
    }
  }

  @ReactMethod
  fun sendUdp(id: Int, base64: String, port: Int, address: String, promise: Promise) {
    try {
      val endpoint = udpSockets[id]
      if (endpoint == null) {
        promise.reject("E_UDP_CLOSED", "UDP socket is not open")
        return
      }
      val data = Base64.decode(base64, Base64.DEFAULT)
      val packet = DatagramPacket(data, data.size, InetAddress.getByName(address), port)
      endpoint.socket.send(packet)
      promise.resolve(true)
    } catch (error: Throwable) {
      promise.reject("E_UDP_SEND", error.message ?: "Unable to send UDP datagram", error)
    }
  }

  private fun closeUdpSocketInternal(id: Int) {
    val endpoint = udpSockets.remove(id) ?: return
    try {
      endpoint.socket.close()
    } catch (_: Throwable) {
      // ignore
    }
    try {
      endpoint.thread.interrupt()
    } catch (_: Throwable) {
      // ignore
    }
    releaseMulticastLock()
  }

  @ReactMethod
  fun closeUdpSocket(id: Int, promise: Promise) {
    try {
      closeUdpSocketInternal(id)
      promise.resolve(true)
    } catch (error: Throwable) {
      promise.reject("E_UDP_CLOSE", error.message ?: "Unable to close UDP socket", error)
    }
  }

  @ReactMethod
  fun getPaths(promise: Promise) {
    try {
      val context = reactApplicationContext.applicationContext
      val result = Arguments.createMap().apply {
        putString("filesDir", context.filesDir.absolutePath)
        putString("cacheDir", context.cacheDir.absolutePath)
      }
      promise.resolve(result)
    } catch (error: Throwable) {
      promise.reject("E_PATHS", error.message ?: "Unable to read app paths", error)
    }
  }

  @ReactMethod
  fun getNetworkInfo(promise: Promise) {
    try {
      val addresses = Arguments.createArray()
      val broadcasts = Arguments.createArray()
      val signatures = mutableListOf<String>()
      val seenAddresses = LinkedHashSet<String>()
      val seenBroadcasts = LinkedHashSet<String>()

      val interfaces = NetworkInterface.getNetworkInterfaces()
      while (interfaces != null && interfaces.hasMoreElements()) {
        val iface = interfaces.nextElement()
        if (!iface.isUp || iface.isLoopback) continue
        val interfaceAddresses = iface.interfaceAddresses
        for (item in interfaceAddresses) {
          val address = item.address
          if (address !is Inet4Address || address.isLoopbackAddress) continue
          val host = address.hostAddress ?: continue
          if (seenAddresses.add(host)) addresses.pushString(host)
          item.broadcast?.hostAddress?.let { broadcast ->
            if (seenBroadcasts.add(broadcast)) broadcasts.pushString(broadcast)
          }
          signatures.add("${iface.name}:$host:${item.networkPrefixLength}")
        }
      }
      signatures.sort()
      val context = reactApplicationContext.applicationContext
      val result = Arguments.createMap().apply {
        putArray("addresses", addresses)
        putArray("broadcastTargets", broadcasts)
        putString("signature", signatures.joinToString("|"))
        putString("hostname", (Build.MODEL ?: "Android").replace(" ", "-"))
        putString("filesDir", context.filesDir.absolutePath)
        putString("cacheDir", context.cacheDir.absolutePath)
      }
      promise.resolve(result)
    } catch (error: Throwable) {
      promise.reject("E_NETINFO", error.message ?: "Unable to read network info", error)
    }
  }

  private fun ensureParent(file: File) {
    val parent = file.parentFile
    if (parent != null && !parent.exists()) parent.mkdirs()
  }

  @ReactMethod
  fun exists(path: String, promise: Promise) {
    try {
      promise.resolve(File(path).exists())
    } catch (error: Throwable) {
      promise.reject("E_STAT", error.message ?: "Unable to check file", error)
    }
  }

  @ReactMethod
  fun statFile(path: String, promise: Promise) {
    try {
      val file = File(path)
      if (!file.exists()) {
        promise.reject("ENOENT", "File not found: $path")
        return
      }
      val symlink = isSymbolicLink(file)
      val result = Arguments.createMap().apply {
        putBoolean("isFile", file.isFile)
        putBoolean("isDirectory", file.isDirectory)
        putBoolean("isSymbolicLink", symlink)
        putDouble("size", file.length().toDouble())
        putDouble("mtimeMs", file.lastModified().toDouble())
      }
      promise.resolve(result)
    } catch (error: Throwable) {
      promise.reject("E_STAT", error.message ?: "Unable to stat file", error)
    }
  }

  @ReactMethod
  fun listDir(path: String, promise: Promise) {
    try {
      val file = File(path)
      val children = file.listFiles() ?: emptyArray()
      val list = Arguments.createArray()
      for (child in children) {
        val item = Arguments.createMap().apply {
          putString("name", child.name)
          putBoolean("isFile", child.isFile)
          putBoolean("isDirectory", child.isDirectory)
          putBoolean("isSymbolicLink", isSymbolicLink(child))
        }
        list.pushMap(item)
      }
      promise.resolve(list)
    } catch (error: Throwable) {
      promise.reject("E_LISTDIR", error.message ?: "Unable to list directory", error)
    }
  }

  @ReactMethod
  fun mkdirs(path: String, promise: Promise) {
    try {
      val file = File(path)
      val ok = file.exists() || file.mkdirs()
      promise.resolve(ok)
    } catch (error: Throwable) {
      promise.reject("E_MKDIR", error.message ?: "Unable to create directory", error)
    }
  }

  @ReactMethod
  fun deleteFile(path: String, promise: Promise) {
    try {
      val file = File(path)
      if (!file.exists()) {
        promise.resolve(false)
        return
      }
      promise.resolve(file.delete())
    } catch (error: Throwable) {
      promise.reject("E_DELETE", error.message ?: "Unable to delete file", error)
    }
  }

  @ReactMethod
  fun readChunk(path: String, offset: Double, length: Double, promise: Promise) {
    try {
      val file = File(path)
      if (!file.exists()) {
        promise.reject("ENOENT", "File not found: $path")
        return
      }
      val start = offset.toLong().coerceAtLeast(0L)
      val fileLength = file.length()
      if (start >= fileLength) {
        promise.resolve("")
        return
      }
      val size = length.toLong().coerceAtLeast(0L).coerceAtMost(fileLength - start).toInt()
      val buffer = ByteArray(size)
      RandomAccessFile(file, "r").use { raf ->
        raf.seek(start)
        raf.readFully(buffer)
      }
      promise.resolve(Base64.encodeToString(buffer, Base64.NO_WRAP))
    } catch (error: Throwable) {
      promise.reject("E_READ", error.message ?: "Unable to read file chunk", error)
    }
  }

  @ReactMethod
  fun openWrite(path: String, promise: Promise) {
    try {
      val file = File(path)
      ensureParent(file)
      val raf = RandomAccessFile(file, "rw")
      raf.setLength(0)
      val handle = handleSeq.getAndIncrement()
      writeHandles[handle] = raf
      promise.resolve(handle)
    } catch (error: Throwable) {
      promise.reject("E_OPEN_WRITE", error.message ?: "Unable to open file for writing", error)
    }
  }

  @ReactMethod
  fun writeChunk(handle: Int, base64: String, promise: Promise) {
    try {
      val raf = writeHandles[handle]
      if (raf == null) {
        promise.reject("E_WRITE_HANDLE", "Write handle is closed")
        return
      }
      val data = Base64.decode(base64, Base64.DEFAULT)
      raf.write(data)
      promise.resolve(true)
    } catch (error: Throwable) {
      promise.reject("E_WRITE", error.message ?: "Unable to write file chunk", error)
    }
  }

  @ReactMethod
  fun closeWrite(handle: Int, promise: Promise) {
    try {
      val raf = writeHandles.remove(handle)
      raf?.close()
      promise.resolve(true)
    } catch (error: Throwable) {
      promise.reject("E_CLOSE_WRITE", error.message ?: "Unable to close file", error)
    }
  }
  private fun emitTcpEvent(
    type: String,
    connectionId: Int = -1,
    serverId: Int = -1,
    data: String? = null,
    address: String? = null,
    port: Int = -1,
    msgId: Int = -1,
    message: String? = null,
  ) {
    try {
      val payload = Arguments.createMap().apply {
        putString("type", type)
        if (connectionId >= 0) putInt("connectionId", connectionId)
        if (serverId >= 0) putInt("serverId", serverId)
        if (data != null) putString("data", data)
        if (address != null) putString("address", address)
        if (port >= 0) putInt("port", port)
        if (msgId >= 0) putInt("msgId", msgId)
        if (message != null) putString("message", message)
      }
      reactApplicationContext
        .getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
        .emit("FeigeTcpEvent", payload)
    } catch (_: Throwable) {
      // JS context may already be torn down.
    }
  }

  private fun closeTcpConnection(connectionId: Int) {
    val connection = tcpConnections.remove(connectionId) ?: return
    if (connection.closed) return
    connection.closed = true
    try {
      connection.socket.close()
    } catch (_: Throwable) {
      // ignore
    }
    emitTcpEvent("close", connectionId = connectionId)
  }

  private fun startTcpReader(connection: TcpConnection) {
    val reader = Thread {
      val buffer = ByteArray(64 * 1024)
      var errorMessage: String? = null
      try {
        while (!connection.closed) {
          while (connection.paused && !connection.closed) {
            synchronized(connection.pauseLock) {
              try {
                connection.pauseLock.wait(100)
              } catch (_: InterruptedException) {
                // ignore
              }
            }
          }
          if (connection.closed) break
          val read = connection.input.read(buffer)
          if (read < 0) break
          if (read > 0) {
            val chunk = buffer.copyOf(read)
            emitTcpEvent(
              "data",
              connectionId = connection.id,
              data = Base64.encodeToString(chunk, Base64.NO_WRAP),
            )
          }
        }
      } catch (error: Throwable) {
        if (!connection.closed) errorMessage = error.message ?: "TCP read failed"
      } finally {
        if (!connection.closed) {
          if (errorMessage != null) {
            emitTcpEvent("error", connectionId = connection.id, message = errorMessage)
          }
          emitTcpEvent("end", connectionId = connection.id)
        }
        closeTcpConnection(connection.id)
      }
    }
    reader.isDaemon = true
    reader.name = "feige-tcp-read-${connection.id}"
    reader.start()
  }

  @ReactMethod
  fun startTcpServer(serverId: Int, port: Int, promise: Promise) {
    try {
      val serverSocket = ServerSocket()
      serverSocket.reuseAddress = true
      serverSocket.bind(InetSocketAddress("0.0.0.0", port), 50)
      val acceptThread = Thread {
        while (!serverSocket.isClosed) {
          try {
            val client = serverSocket.accept()
            val connectionId = tcpSeq.getAndIncrement()
            val connection = TcpConnection(connectionId, client)
            tcpConnections[connectionId] = connection
            emitTcpEvent(
              "connection",
              connectionId = connectionId,
              serverId = serverId,
              address = client.inetAddress?.hostAddress,
              port = client.port,
            )
            startTcpReader(connection)
          } catch (error: Throwable) {
            if (!serverSocket.isClosed) {
              emitTcpEvent("error", serverId = serverId, message = error.message ?: "TCP accept failed")
            }
            break
          }
        }
      }
      acceptThread.isDaemon = true
      acceptThread.name = "feige-tcp-server-$serverId"
      acceptThread.start()
      val previous = tcpServers.put(serverId, TcpServerEndpoint(serverSocket, acceptThread))
      try {
        previous?.socket?.close()
      } catch (_: Throwable) {
        // ignore
      }
      promise.resolve(true)
    } catch (error: Throwable) {
      promise.reject("E_TCP_SERVER", error.message ?: "Unable to start TCP server", error)
    }
  }

  @ReactMethod
  fun closeTcpServer(serverId: Int, promise: Promise) {
    try {
      val endpoint = tcpServers.remove(serverId)
      if (endpoint != null) {
        try {
          endpoint.socket.close()
        } catch (_: Throwable) {
          // ignore
        }
        try {
          endpoint.thread.interrupt()
        } catch (_: Throwable) {
          // ignore
        }
      }
      promise.resolve(true)
    } catch (error: Throwable) {
      promise.reject("E_TCP_SERVER_CLOSE", error.message ?: "Unable to close TCP server", error)
    }
  }

  @ReactMethod
  fun connectTcp(connectionId: Int, host: String, port: Int, timeoutMs: Int, keepAlive: Boolean, promise: Promise) {
    val worker = Thread {
      try {
        val socket = Socket()
        socket.tcpNoDelay = true
        if (keepAlive) socket.keepAlive = true
        val timeout = if (timeoutMs > 0) timeoutMs else 30000
        socket.connect(InetSocketAddress(host, port), timeout)
        val connection = TcpConnection(connectionId, socket)
        tcpConnections[connectionId] = connection
        emitTcpEvent(
          "connect",
          connectionId = connectionId,
          address = socket.inetAddress?.hostAddress,
          port = socket.port,
        )
        startTcpReader(connection)
        promise.resolve(true)
      } catch (error: Throwable) {
        emitTcpEvent("error", connectionId = connectionId, message = error.message ?: "TCP connect failed")
        promise.resolve(false)
      }
    }
    worker.isDaemon = true
    worker.name = "feige-tcp-connect-$connectionId"
    worker.start()
  }

  @ReactMethod
  fun writeTcp(connectionId: Int, base64: String, msgId: Int, promise: Promise) {
    promise.resolve(true)
    tcpWriteExecutor.execute {
      val connection = tcpConnections[connectionId]
      if (connection == null || connection.closed) {
        emitTcpEvent("written", connectionId = connectionId, msgId = msgId, message = "Socket is closed.")
        return@execute
      }
      try {
        val bytes = Base64.decode(base64, Base64.DEFAULT)
        synchronized(connection.output) {
          connection.output.write(bytes)
        }
        emitTcpEvent("written", connectionId = connectionId, msgId = msgId)
      } catch (error: Throwable) {
        emitTcpEvent("written", connectionId = connectionId, msgId = msgId, message = error.message ?: "TCP write failed")
        closeTcpConnection(connectionId)
      }
    }
  }

  @ReactMethod
  fun endTcp(connectionId: Int, promise: Promise) {
    promise.resolve(true)
    tcpWriteExecutor.execute {
      val connection = tcpConnections[connectionId]
      if (connection != null && !connection.closed) {
        try {
          connection.socket.shutdownOutput()
        } catch (_: Throwable) {
          // ignore
        }
      }
    }
  }

  @ReactMethod
  fun destroyTcp(connectionId: Int, promise: Promise) {
    closeTcpConnection(connectionId)
    promise.resolve(true)
  }

  @ReactMethod
  fun pauseTcp(connectionId: Int, paused: Boolean, promise: Promise) {
    val connection = tcpConnections[connectionId]
    if (connection != null) {
      connection.paused = paused
      if (!paused) {
        synchronized(connection.pauseLock) {
          connection.pauseLock.notifyAll()
        }
      }
    }
    promise.resolve(true)
  }

  private fun startHeadlessTask() {
    if (headlessTaskId != null) return
    val taskContext = HeadlessJsTaskContext.getInstance(reactApplicationContext)
    headlessTaskId = taskContext.startTask(
      HeadlessJsTaskConfig("FeigeBackground", Arguments.createMap(), 0, true)
    )
  }

  private fun stopHeadlessTask() {
    val id = headlessTaskId ?: return
    headlessTaskId = null
    try {
      HeadlessJsTaskContext.getInstance(reactApplicationContext).finishTask(id)
    } catch (_: Throwable) {
      // ignore
    }
  }

  @ReactMethod
  fun startBackgroundService(promise: Promise) {
    try {
      val context = reactApplicationContext.applicationContext
      val intent = Intent(context, FeigeBackgroundService::class.java)
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
        context.startForegroundService(intent)
      } else {
        context.startService(intent)
      }
      FeigeBackgroundService.onDestroyHook = {
        UiThreadUtil.runOnUiThread { stopHeadlessTask() }
      }
      UiThreadUtil.runOnUiThread {
        try {
          startHeadlessTask()
          promise.resolve(true)
        } catch (error: Throwable) {
          FeigeBackgroundService.onDestroyHook = null
          context.stopService(intent)
          promise.reject("E_BG_TASK", error.message ?: "Unable to start background task", error)
        }
      }
    } catch (error: Throwable) {
      promise.reject("E_BG_START", error.message ?: "Unable to start background service", error)
    }
  }

  @ReactMethod
  fun stopBackgroundService(promise: Promise) {
    try {
      val context = reactApplicationContext.applicationContext
      context.stopService(Intent(context, FeigeBackgroundService::class.java))
      UiThreadUtil.runOnUiThread {
        FeigeBackgroundService.onDestroyHook = null
        stopHeadlessTask()
        promise.resolve(true)
      }
    } catch (error: Throwable) {
      promise.reject("E_BG_STOP", error.message ?: "Unable to stop background service", error)
    }
  }

  @ReactMethod
  fun notifyMessage(peerKey: String, title: String, body: String, promise: Promise) {
    try {
      FeigeNotifications.notifyMessage(reactApplicationContext, peerKey, title, body)
      promise.resolve(true)
    } catch (error: Throwable) {
      promise.reject("E_NOTIFY", error.message ?: "Unable to post notification", error)
    }
  }

  @ReactMethod
  fun notifyTransfer(peerKey: String, transferId: String, title: String, body: String, promise: Promise) {
    try {
      FeigeNotifications.notifyTransfer(reactApplicationContext, peerKey, transferId, title, body)
      promise.resolve(true)
    } catch (error: Throwable) {
      promise.reject("E_NOTIFY", error.message ?: "Unable to post notification", error)
    }
  }

  @ReactMethod
  fun cancelNotification(peerKey: String, promise: Promise) {
    try {
      FeigeNotifications.cancelPeerMessages(reactApplicationContext, peerKey)
      promise.resolve(true)
    } catch (error: Throwable) {
      promise.reject("E_NOTIFY", error.message ?: "Unable to cancel notification", error)
    }
  }

  @ReactMethod
  fun getNotificationStatus(promise: Promise) {
    try {
      val context = reactApplicationContext.applicationContext
      FeigeNotifications.ensureChannels(context)
      val status = FeigeNotifications.status(context)
      val result = Arguments.createMap().apply {
        putBoolean("permissionGranted", status.permissionGranted)
        putBoolean("enabled", status.enabled)
        putBoolean("channelExists", status.channelExists)
        putBoolean("soundEnabled", status.soundEnabled)
        putBoolean("vibrateEnabled", status.vibrateEnabled)
        putInt("importance", status.importance)
      }
      promise.resolve(result)
    } catch (error: Throwable) {
      promise.reject("E_NOTIFY_STATUS", error.message ?: "Unable to read notification status", error)
    }
  }

  @ReactMethod
  fun openNotificationSettings(promise: Promise) {
    try {
      val context = reactApplicationContext.applicationContext
      FeigeNotifications.ensureChannels(context)
      val activity = currentActivity
      UiThreadUtil.runOnUiThread {
        try {
          val opened = FeigeNotifications.openSettings(context, activity)
          if (opened) {
            promise.resolve(true)
          } else {
            promise.reject("E_NOTIFY_SETTINGS", "Unable to open notification settings")
          }
        } catch (error: Throwable) {
          promise.reject(
            "E_NOTIFY_SETTINGS",
            error.message ?: "Unable to open notification settings",
            error
          )
        }
      }
    } catch (error: Throwable) {
      promise.reject("E_NOTIFY_SETTINGS", error.message ?: "Unable to open notification settings", error)
    }
  }

  private fun openImageStream(path: String): java.io.InputStream? {
    val context = reactApplicationContext.applicationContext
    if (path.startsWith("content://")) {
      return try {
        context.contentResolver.openInputStream(Uri.parse(path))
      } catch (_: Throwable) {
        null
      }
    }
    val filePath = if (path.startsWith("file://")) Uri.parse(path).path ?: path else path
    val file = File(filePath)
    if (!file.isFile) return null
    return try {
      file.inputStream()
    } catch (_: Throwable) {
      null
    }
  }

  private fun imageExifOrientation(path: String): Int {
    val context = reactApplicationContext.applicationContext
    try {
      if (path.startsWith("content://")) {
        context.contentResolver.openInputStream(Uri.parse(path))?.use { stream ->
          return ExifInterface(stream).getAttributeInt(
            ExifInterface.TAG_ORIENTATION,
            ExifInterface.ORIENTATION_NORMAL
          )
        }
      } else {
        val filePath = if (path.startsWith("file://")) Uri.parse(path).path ?: path else path
        val file = File(filePath)
        if (file.isFile) {
          return ExifInterface(file.absolutePath).getAttributeInt(
            ExifInterface.TAG_ORIENTATION,
            ExifInterface.ORIENTATION_NORMAL
          )
        }
      }
    } catch (_: Throwable) {
      // EXIF is optional; fall back to the decoded bitmap as-is.
    }
    return ExifInterface.ORIENTATION_NORMAL
  }

  @ReactMethod
  fun createImageThumbnail(path: String, maxSize: Int, promise: Promise) {
    try {
      val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
      openImageStream(path)?.use { stream ->
        BitmapFactory.decodeStream(stream, null, bounds)
      }
      if (bounds.outWidth <= 0 || bounds.outHeight <= 0) {
        promise.resolve("")
        return
      }
      val target = if (maxSize in 64..1024) maxSize else 420
      val longest = maxOf(bounds.outWidth, bounds.outHeight)
      var sample = 1
      while (longest / (sample * 2) >= target) sample *= 2
      val options = BitmapFactory.Options().apply { inSampleSize = sample }
      val decoded = openImageStream(path)?.use { stream ->
        BitmapFactory.decodeStream(stream, null, options)
      }
      if (decoded == null) {
        promise.resolve("")
        return
      }
      var bitmap: Bitmap = decoded
      val orientation = imageExifOrientation(path)
      val matrix = Matrix()
      when (orientation) {
        ExifInterface.ORIENTATION_FLIP_HORIZONTAL -> matrix.postScale(-1f, 1f)
        ExifInterface.ORIENTATION_ROTATE_180 -> matrix.postRotate(180f)
        ExifInterface.ORIENTATION_FLIP_VERTICAL -> matrix.postScale(1f, -1f)
        ExifInterface.ORIENTATION_TRANSPOSE -> {
          matrix.postRotate(90f)
          matrix.postScale(-1f, 1f)
        }
        ExifInterface.ORIENTATION_ROTATE_90 -> matrix.postRotate(90f)
        ExifInterface.ORIENTATION_TRANSVERSE -> {
          matrix.postRotate(270f)
          matrix.postScale(-1f, 1f)
        }
        ExifInterface.ORIENTATION_ROTATE_270 -> matrix.postRotate(270f)
      }
      if (!matrix.isIdentity) {
        val rotated = Bitmap.createBitmap(bitmap, 0, 0, bitmap.width, bitmap.height, matrix, true)
        if (rotated !== bitmap) {
          bitmap = rotated
        }
      }
      val currentLongest = maxOf(bitmap.width, bitmap.height)
      if (currentLongest > target) {
        val scale = target.toFloat() / currentLongest.toFloat()
        val width = maxOf(1, Math.round(bitmap.width * scale))
        val height = maxOf(1, Math.round(bitmap.height * scale))
        bitmap = Bitmap.createScaledBitmap(bitmap, width, height, true)
      }

      var current = bitmap
      var quality = 72
      var result = ""
      val prefix = "data:image/jpeg;base64,"
      val maxChars = 28000
      for (attempt in 0 until 6) {
        val output = ByteArrayOutputStream()
        current.compress(Bitmap.CompressFormat.JPEG, quality, output)
        val encoded = prefix + Base64.encodeToString(output.toByteArray(), Base64.NO_WRAP)
        if (encoded.length <= maxChars) {
          result = encoded
          break
        }
        if (quality > 44) {
          quality -= 12
        } else {
          val nextWidth = maxOf(1, Math.round(current.width * 0.75f))
          val nextHeight = maxOf(1, Math.round(current.height * 0.75f))
          if (nextWidth == current.width && nextHeight == current.height) break
          current = Bitmap.createScaledBitmap(current, nextWidth, nextHeight, true)
          quality = 60
        }
      }
      promise.resolve(result)
    } catch (_: Throwable) {
      promise.resolve("")
    }
  }

  @ReactMethod
  fun isIgnoringBatteryOptimizations(promise: Promise) {
    try {
      val power = reactApplicationContext.getSystemService(Context.POWER_SERVICE) as? PowerManager
      val ignoring = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M && power != null) {
        power.isIgnoringBatteryOptimizations(reactApplicationContext.packageName)
      } else {
        true
      }
      promise.resolve(ignoring)
    } catch (error: Throwable) {
      promise.resolve(false)
    }
  }

  @ReactMethod
  fun requestIgnoreBatteryOptimizations(promise: Promise) {
    try {
      val context = reactApplicationContext
      val power = context.getSystemService(Context.POWER_SERVICE) as? PowerManager
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M && power != null
        && power.isIgnoringBatteryOptimizations(context.packageName)) {
        promise.resolve(true)
        return
      }
      val intent = Intent(
        Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS,
        Uri.parse("package:${context.packageName}")
      )
      val activity = currentActivity
      if (activity != null) {
        activity.startActivity(intent)
      } else {
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        context.startActivity(intent)
      }
      promise.resolve(true)
    } catch (error: Throwable) {
      try {
        val fallback = Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS)
        fallback.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        reactApplicationContext.startActivity(fallback)
        promise.resolve(true)
      } catch (fallbackError: Throwable) {
        promise.reject("E_BATTERY", error.message ?: "Unable to open battery settings", error)
      }
    }
  }
}

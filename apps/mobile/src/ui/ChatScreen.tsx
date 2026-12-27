// @ts-nocheck
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert, FlatList, Image, KeyboardAvoidingView, Modal, Platform,
  StyleSheet, Text, TextInput, TouchableOpacity, View,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import * as ImagePicker from 'expo-image-picker';
import * as DocumentPicker from 'expo-document-picker';
import { ImagePlaceholderArt } from './Art';
import { Icon } from './Icon';
import {
  Avatar, Backdrop, BottomSheet, GhostButton, IconButton, PrimaryButton, SealBadge,
} from './Ui';
import {
  dayLabel, fonts, formatBytes, formatTime, statusText, useTheme,
} from './theme';

function fileUri(path) {
  if (!path) return '';
  const text = String(path);
  if (text.startsWith('file://') || text.startsWith('data:') || text.startsWith('content://')) return text;
  return `file://${text}`;
}

function imageUri(message) {
  if (message.localPath) return fileUri(message.localPath);
  if (message.thumb && String(message.thumb).startsWith('data:')) return message.thumb;
  return '';
}

function dayKey(value) {
  const date = new Date(value || 0);
  return `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
}

function pathLabel(peer) {
  if (!peer) return '离线';
  if (!peer.online) return '离线';
  if (peer.path === 'lan') return '局域网';
  if (peer.path === 'direct') return '直连';
  return '在线';
}

function ProgressBar({ value, total, warm }) {
  const theme = useTheme();
  const c = theme.colors;
  const ratio = total > 0 ? Math.max(0, Math.min(1, value / total)) : 0;
  return (
    <View style={[styles.progressTrack, { backgroundColor: c.track }]}>
      <LinearGradient
        colors={warm ? c.progressWarm : c.progressJade}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 0 }}
        style={[styles.progressFill, { width: `${Math.round(ratio * 100)}%` }]}
      />
    </View>
  );
}

function FileTile({ image, size = 40 }) {
  const theme = useTheme();
  const c = theme.colors;
  return (
    <LinearGradient
      colors={image ? c.gradient : c.progressWarm}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={[styles.fileTile, { width: size, height: size, borderRadius: Math.round(size * 0.33) }]}
    >
      <Icon
        name={image ? 'image' : 'file'}
        size={Math.round(size * 0.46)}
        color={image ? c.accentText : '#fff7ec'}
      />
    </LinearGradient>
  );
}

function StatusChip({ tone, label }) {
  const theme = useTheme();
  const c = theme.colors;
  const jade = tone === 'jade';
  return (
    <View style={[
      styles.statusChip,
      {
        backgroundColor: jade ? c.jadeSoft : c.terraSoft,
        borderColor: jade ? c.jadeLine : c.terraLine,
      },
    ]}
    >
      <Text style={[styles.statusChipText, { color: jade ? c.jade : c.terracotta }]}>{label}</Text>
    </View>
  );
}

function MessageTime({ message, mine, style }) {
  const theme = useTheme();
  const c = theme.colors;
  return (
    <Text style={[styles.msgTime, mine ? { textAlign: 'right' } : null, { color: c.faint }, style]}>
      {formatTime(message.at)}
      {mine ? (
        <Text style={{ color: message.status === 'read' ? c.tick : c.faint }}>
          {'  '}{message.status === 'read' ? '✓✓' : '✓'}
        </Text>
      ) : null}
    </Text>
  );
}

function ImageMessage({ message, mine, onPreview }) {
  const theme = useTheme();
  const c = theme.colors;
  const stateInfo = message.imageState || {};
  const uri = imageUri(message);
  const status = stateInfo.status || 'waiting';
  const progress = status === 'waiting' || status === 'active';
  const totalBytes = stateInfo.totalBytes || message.size || 0;
  const doneBytes = stateInfo.doneBytes || 0;
  return (
    <View style={[styles.msgRow, mine ? styles.rowOut : styles.rowIn]}>
      <View style={styles.msgCol}>
        <View style={[
          styles.imageCard,
          mine
            ? { backgroundColor: 'rgba(20,68,60,0.86)', borderColor: c.outgoingBorder }
            : { backgroundColor: c.bubbleIn, borderColor: c.bubbleInBorder },
        ]}
        >
          <TouchableOpacity activeOpacity={0.85} onPress={() => uri && onPreview(uri)} disabled={!uri}>
            {uri ? (
              <Image source={{ uri }} style={styles.imagePreview} resizeMode="cover" />
            ) : (
              <ImagePlaceholderArt theme={theme} width={238} height={148} />
            )}
          </TouchableOpacity>
          {message.text ? (
            <Text style={[styles.imageCaption, { color: mine ? c.outgoingText : c.bubbleInText }]}>
              {message.text}
            </Text>
          ) : null}
          {message.name ? (
            <Text style={[styles.imageName, { color: mine ? 'rgba(247,241,228,0.7)' : c.muted }]} numberOfLines={1}>
              {message.name}{totalBytes ? ` · ${formatBytes(totalBytes)}` : ''}
            </Text>
          ) : null}
          {progress ? (
            <View style={styles.fileProgress}>
              <ProgressBar value={doneBytes} total={totalBytes} warm={!mine} />
              <View style={styles.progressMetaRow}>
                <Text style={[styles.progressMeta, { color: mine ? 'rgba(247,241,228,0.72)' : c.muted }]}>
                  {statusText(status)}
                </Text>
                <Text style={[styles.progressMeta, { color: mine ? 'rgba(247,241,228,0.72)' : c.muted }]}>
                  {formatBytes(doneBytes)} / {formatBytes(totalBytes)}
                </Text>
              </View>
            </View>
          ) : null}
          {status === 'error' && stateInfo.error ? (
            <Text style={[styles.errorText, { color: c.terracotta }]}>{stateInfo.error}</Text>
          ) : null}
          {mine ? (
            <View style={{ alignSelf: 'flex-end', marginTop: 6 }}>
              <MessageTime message={message} mine style={{ marginTop: 0 }} />
            </View>
          ) : null}
        </View>
        {!mine ? <MessageTime message={message} mine={false} /> : null}
      </View>
    </View>
  );
}

function FileMessage({ message, mine, state, controller, peer, onPreview }) {
  const theme = useTheme();
  const c = theme.colors;
  const fileState = message.fileState || {};
  const status = fileState.status || 'pending';
  const pendingOffer = !mine && status === 'pending'
    ? (state.offers || []).find((offer) => offer.id === (message.offerId || message.transferId))
    : null;
  const active = status === 'active';
  const waitingOutgoing = mine && (status === 'waiting' || (status === 'pending' && !!message.transferId));
  const canCancel = (mine && (status === 'waiting' || status === 'active'))
    || (!mine && active);
  const canAccept = !mine && status === 'pending' && !!pendingOffer;
  const totalBytes = Number(fileState.totalBytes || message.totalBytes) || 0;
  const doneBytes = Number(fileState.doneBytes) || 0;
  const fileCount = Number(message.totalFiles) || 0;
  const kindLabel = message.isFolder ? `${fileCount || 1} 个文件` : (fileCount > 1 ? `${fileCount} 个文件` : '文件');
  const peerName = peer?.label || message.peerName || '联系人';
  const jadeStatus = status === 'done' || status === 'active';
  const pendingStatus = status === 'pending' || status === 'waiting';
  const statusLabel = pendingStatus ? '等待接收' : status === 'done' ? '已完成' : statusText(status);
  const savedPath = fileState.root
    ? `${String(fileState.root).replace(/\/$/, '')}/${message.rootName || ''}`
    : '';

  return (
    <View style={[styles.msgRow, mine ? styles.rowOut : styles.rowIn]}>
      <View style={styles.fileCol}>
        <View style={[
          styles.fileCard,
          {
            backgroundColor: c.card,
            borderColor: pendingStatus && !mine ? c.terraLine : c.cardBorder,
            shadowColor: c.shadow,
          },
        ]}
        >
          <View style={styles.offerHead}>
            <FileTile image={!!message.image} size={40} />
            <View style={styles.offerMain}>
              <Text style={[styles.offerName, { color: c.text }]} numberOfLines={1}>
                {message.rootName || '文件'}
              </Text>
              <Text style={[styles.offerMeta, { color: c.muted }]} numberOfLines={1}>
                {kindLabel} · {formatBytes(totalBytes)}
              </Text>
            </View>
          </View>
          <View style={[styles.offerDivider, { backgroundColor: c.line }]} />
          <View style={styles.offerInfo}>
            <Text style={[styles.offerInfoText, { color: c.muted }]} numberOfLines={1}>
              {mine ? '发送给' : '来自'} {peerName}{fileCount ? ` · ${fileCount} 个文件` : ''}
            </Text>
            <StatusChip tone={jadeStatus ? 'jade' : 'terra'} label={statusLabel} />
          </View>

          {(active || waitingOutgoing) ? (
            <View style={styles.fileProgress}>
              <ProgressBar value={doneBytes} total={totalBytes} warm={!mine} />
              <View style={styles.progressMetaRow}>
                <Text style={[styles.progressMeta, { color: c.muted }]}>
                  {status === 'active' ? (mine ? '发送中' : '接收中') : '等待对方接收'}
                </Text>
                <Text style={[styles.progressMeta, { color: c.text2 }]}>
                  {formatBytes(doneBytes)} / {formatBytes(totalBytes)}
                </Text>
              </View>
            </View>
          ) : null}

          {status === 'error' ? (
            <Text style={[styles.errorText, { color: c.terracotta }]}>
              {fileState.error || statusText(status)}
            </Text>
          ) : null}

          {canAccept ? (
            <>
              <View style={styles.offerActions}>
                <PrimaryButton
                  label="接收"
                  icon="check"
                  iconSize={13}
                  height={38}
                  radius={11}
                  onPress={() => controller.acceptOffer(pendingOffer.id)}
                  style={{ flex: 1.25 }}
                />
                <GhostButton
                  label="拒绝"
                  danger
                  height={38}
                  radius={11}
                  onPress={() => controller.declineOffer(pendingOffer.id)}
                  style={{ flex: 1, marginLeft: 8 }}
                />
              </View>
              <Text style={[styles.offerNote, { color: c.faint }]} numberOfLines={1}>
                接收后将保存到 {(state.settings && state.settings.downloadDir) || '接收目录'}
              </Text>
            </>
          ) : null}

          {canCancel ? (
            <GhostButton
              label="取消传输"
              danger
              height={36}
              radius={11}
              onPress={() => controller.cancelTransfer(message.transferId)}
              style={{ marginTop: 10 }}
            />
          ) : null}

          {status === 'done' ? (
            <Text style={[styles.fileDoneText, { color: c.muted }]} numberOfLines={1}>
              {savedPath ? `保存位置：${savedPath}` : '传输完成'}
            </Text>
          ) : null}
          {status === 'declined' || status === 'canceled' ? (
            <Text style={[styles.fileDoneText, { color: c.faint }]}>
              {statusText(status)}
            </Text>
          ) : null}
        </View>
        <MessageTime message={message} mine={mine} />
      </View>
    </View>
  );
}

function TextMessage({ message, mine }) {
  const theme = useTheme();
  const c = theme.colors;
  const bubbleContent = (
    <Text style={[styles.messageText, { color: mine ? c.outgoingText : c.bubbleInText }]}>
      {message.text}
    </Text>
  );
  return (
    <View style={[styles.msgRow, mine ? styles.rowOut : styles.rowIn]}>
      <View style={styles.textCol}>
        {mine ? (
          <LinearGradient
            colors={c.outgoing}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={[styles.bubble, styles.bubbleOut, { borderColor: c.outgoingBorder }]}
          >
            {bubbleContent}
          </LinearGradient>
        ) : (
          <View
            style={[
              styles.bubble,
              styles.bubbleIn,
              { borderColor: c.bubbleInBorder, backgroundColor: c.bubbleIn },
            ]}
          >
            {bubbleContent}
          </View>
        )}
        <MessageTime message={message} mine={mine} />
      </View>
    </View>
  );
}

function MessageItem({ message, state, controller, peer, onPreview }) {
  const mine = message.direction === 'out';
  if (message.kind === 'image') {
    return <ImageMessage message={message} mine={mine} onPreview={onPreview} />;
  }
  if (message.kind === 'files') {
    return (
      <FileMessage
        message={message}
        mine={mine}
        state={state}
        controller={controller}
        peer={peer}
        onPreview={onPreview}
      />
    );
  }
  return <TextMessage message={message} mine={mine} />;
}

export function ChatScreen({ state, controller, peerKey }) {
  const theme = useTheme();
  const c = theme.colors;
  const [text, setText] = useState('');
  const [identityOpen, setIdentityOpen] = useState(false);
  const [alias, setAlias] = useState('');
  const [previewUri, setPreviewUri] = useState('');
  const listRef = useRef(null);
  const peer = useMemo(() => (state.peers || []).find((item) => item.key === peerKey), [state.peers, peerKey]);
  const messages = state.messages[peerKey] || [];
  useEffect(() => {
    if (!messages.length) return undefined;
    const timers = [0, 80, 240, 500].map((delay) => setTimeout(() => {
      if (listRef.current) listRef.current.scrollToEnd({ animated: false });
    }, delay));
    return () => timers.forEach((timer) => clearTimeout(timer));
  }, [messages.length, peerKey]);
  const verification = state.verification;
  const verifying = verification && verification.peerKey === peerKey;
  const verified = !!peer?.verified;
  const displayName = peer?.label || '联系人';

  const openIdentity = () => {
    if (!peer) return;
    if (!peer.verified) {
      controller.startVerification(peerKey);
      return;
    }
    setAlias(peer.alias || '');
    setIdentityOpen(true);
  };

  const saveAlias = async () => {
    try {
      await controller.setAlias(peerKey, alias);
      setIdentityOpen(false);
    } catch (error) {
      Alert.alert('设置失败', (error && error.message) || String(error));
    }
  };

  const confirmRevoke = () => {
    Alert.alert('解除认证', '解绑后需要重新核对 6 位安全码。', [
      { text: '取消', style: 'cancel' },
      {
        text: '解除',
        style: 'destructive',
        onPress: async () => {
          await controller.revokePairing(peerKey);
          setIdentityOpen(false);
        },
      },
    ]);
  };

  const confirmReset = () => {
    Alert.alert('重置本机配对', '只删除本机保存的认证密钥，适合双方配对状态不一致时使用。', [
      { text: '取消', style: 'cancel' },
      {
        text: '重置',
        style: 'destructive',
        onPress: () => {
          controller.resetPairing(peerKey);
          setIdentityOpen(false);
        },
      },
    ]);
  };

  const send = async () => {
    const value = text;
    if (!value.trim()) return;
    setText('');
    await controller.sendText(peerKey, value);
  };

  const pickImage = async () => {
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        quality: 1,
      });
      if (!result.canceled && result.assets && result.assets[0]) {
        const asset = result.assets[0];
        await controller.sendImage(peerKey, { uri: asset.uri, fileName: asset.fileName });
      }
    } catch (error) {
      Alert.alert('发送图片失败', (error && error.message) || String(error));
    }
  };

  const pickFile = async () => {
    try {
      const result = await DocumentPicker.getDocumentAsync({
        copyToCacheDirectory: true,
        multiple: false,
      });
      if (!result.canceled && result.assets && result.assets[0]) {
        const asset = result.assets[0];
        await controller.sendFile(peerKey, { uri: asset.uri, fileName: asset.name });
      }
    } catch (error) {
      Alert.alert('发送文件失败', (error && error.message) || String(error));
    }
  };

  const securityLabel = verified ? '端到端加密 · 已核验 6 位安全码' : '端到端加密 · 尚未核验身份';
  const offline = !peer || !peer.online;
  const chatGradient = theme.dark
    ? ['rgba(46,230,184,0.11)', 'rgba(63,189,247,0.04)']
    : ['rgba(15,169,155,0.10)', 'rgba(20,159,214,0.03)'];

  return (
    <Backdrop>
      <KeyboardAvoidingView
        style={styles.container}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={styles.header}>
          <IconButton icon="chevron-left" size={34} iconSize={18} onPress={() => controller.closeChat()} />
          <Avatar
            label={displayName}
            seed={peerKey}
            size={38}
            radius={12}
            online={!!peer?.online}
            dotBorderColor={theme.dark ? '#12211c' : c.cardSolid}
            style={{ marginLeft: 8 }}
          />
          <View style={styles.headerMain}>
            <View style={styles.nameRow}>
              <Text style={[styles.chatName, { color: c.text }]} numberOfLines={1}>
                {displayName}
              </Text>
              <SealBadge
                verified={verified}
                onPress={peer ? openIdentity : undefined}
                style={{ marginLeft: 6 }}
              />
            </View>
            <Text style={[styles.chatSub, { color: c.muted }]} numberOfLines={1}>
              {peer ? `${peer.fingerprint || '—'} · ${pathLabel(peer)}` : '离线 · 仅显示历史记录'}
            </Text>
          </View>
          <IconButton icon="more" size={34} iconSize={18} onPress={openIdentity} />
        </View>

        <LinearGradient
          colors={chatGradient}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0 }}
          style={[styles.securityStrip, { borderColor: c.jadeLine }]}
        >
          <Icon name="shield" size={12} color={c.jade} />
          <Text style={[styles.securityText, { color: theme.dark ? '#9deeda' : '#0b7b70' }]} numberOfLines={1}>
            {securityLabel}
          </Text>
          {peer ? (
            <TouchableOpacity
              onPress={openIdentity}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              <Text style={[styles.securityLink, { color: c.muted }]}>
                {verified ? '详情' : '核验'}
              </Text>
            </TouchableOpacity>
          ) : null}
        </LinearGradient>

        {!peer ? (
          <View style={[styles.offlineBanner, { backgroundColor: c.card, borderColor: c.cardBorder }]}>
            <Icon name="lock" size={12} color={c.faint} />
            <Text style={[styles.offlineBannerText, { color: c.muted }]}>
              联系人当前不在线，仍可查看历史记录。
            </Text>
          </View>
        ) : null}

        <FlatList
          ref={listRef}
          data={messages}
          keyExtractor={(item) => String(item.id)}
          renderItem={({ item, index }) => {
            const previous = index > 0 ? messages[index - 1] : null;
            const showDay = !previous || dayKey(previous.at) !== dayKey(item.at);
            return (
              <View>
                {showDay ? (
                  <View style={styles.dayDivider}>
                    <View style={[styles.dayLine, { backgroundColor: c.line }]} />
                    <Text style={[styles.dayText, { color: c.faint }]}>{dayLabel(item.at)}</Text>
                    <View style={[styles.dayLine, { backgroundColor: c.line }]} />
                  </View>
                ) : null}
                <MessageItem
                  message={item}
                  state={state}
                  controller={controller}
                  peer={peer}
                  onPreview={setPreviewUri}
                />
              </View>
            );
          }}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          onLayout={() => listRef.current && listRef.current.scrollToEnd({ animated: false })}
          onContentSizeChange={() => listRef.current && listRef.current.scrollToEnd({ animated: false })}
          ListEmptyComponent={(
            <View style={styles.emptyChat}>
              <View style={[styles.emptyShield, { backgroundColor: c.jadeSoft, borderColor: c.jadeLine }]}>
                <Icon name="shield" size={22} color={c.jade} />
              </View>
              <Text style={[styles.emptyChatText, { color: c.text }]}>还没有消息</Text>
              <Text style={[styles.emptyChatSub, { color: c.muted }]}>
                {peer && !peer.verified
                  ? '首次通信会自动建立临时加密会话；核对 6 位安全码后可持久认证身份。'
                  : '发送第一条端到端加密消息吧。'}
              </Text>
            </View>
          )}
        />

        {offline ? (
          <View style={[styles.sendDisabled, { backgroundColor: c.card, borderColor: c.cardBorder }]}>
            <Icon name="lock" size={13} color={c.faint} />
            <Text style={[styles.sendDisabledText, { color: c.muted }]}>对方离线，无法发送内容</Text>
          </View>
        ) : (
          <View style={styles.composerWrap}>
            <View
              style={[
                styles.composer,
                { backgroundColor: c.card, borderColor: c.cardBorder, shadowColor: c.shadow },
              ]}
            >
              <TouchableOpacity
                activeOpacity={0.75}
                onPress={pickImage}
                style={[styles.attachBtn, { backgroundColor: c.input, borderColor: c.line }]}
              >
                <Icon name="image" size={18} color={c.iconColor} />
              </TouchableOpacity>
              <TouchableOpacity
                activeOpacity={0.75}
                onPress={pickFile}
                style={[styles.attachBtn, { backgroundColor: c.input, borderColor: c.line }]}
              >
                <Icon name="file" size={18} color={c.iconColor} />
              </TouchableOpacity>
              <TextInput
                style={[
                  styles.composerInput,
                  { backgroundColor: c.input, borderColor: c.inputBorder, color: c.text },
                ]}
                value={text}
                onChangeText={setText}
                placeholder="写点什么…"
                placeholderTextColor={c.searchPlaceholder}
                selectionColor={c.jade}
                multiline
                maxLength={6000}
              />
              <TouchableOpacity
                activeOpacity={0.82}
                onPress={send}
                disabled={!text.trim()}
                style={[styles.sendBtnWrap, !text.trim() && { opacity: 0.45 }]}
              >
                <LinearGradient
                  colors={c.gradient}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={styles.sendBtn}
                >
                  <Icon name="send" size={18} color={c.accentText} />
                </LinearGradient>
              </TouchableOpacity>
            </View>
          </View>
        )}

        <BottomSheet
          visible={identityOpen}
          onClose={() => setIdentityOpen(false)}
          style={[
            styles.identitySheet,
            {
              backgroundColor: c.sheet,
              borderColor: c.sheetBorder,
              shadowColor: c.shadow,
            },
          ]}
        >
          <View>
            <View style={[styles.grab, { backgroundColor: c.lineStrong }]} />
            <View style={styles.identityTop}>
              <Avatar
                label={displayName}
                seed={peerKey}
                size={58}
                radius={18}
                online={!!peer?.online}
                dotBorderColor={c.cardSolid}
              />
              <View style={styles.identityNameRow}>
                <Text style={[styles.identityName, { color: c.text }]} numberOfLines={1}>
                  {displayName}
                </Text>
                <SealBadge verified={verified} style={{ marginLeft: 7 }} />
              </View>
              <Text style={[styles.identityFp, { color: c.muted }]} numberOfLines={1}>
                {peer?.fingerprint || '—'} · 身份指纹已核验
              </Text>
            </View>
            <View style={[styles.sheetDivider, { backgroundColor: c.line }]} />
            <View style={styles.aliasLabelRow}>
              <Text style={[styles.aliasLabel, { color: c.muted }]}>本地别名</Text>
              <Text style={[styles.aliasLabelHint, { color: c.faint }]}>仅保存在本机</Text>
            </View>
            <View style={[styles.aliasField, { backgroundColor: c.input, borderColor: c.inputBorder }]}>
              <TextInput
                style={[styles.aliasInput, { color: c.text }]}
                value={alias}
                onChangeText={setAlias}
                placeholder="设置本地别名，最多 32 个字"
                placeholderTextColor={c.faint}
                maxLength={32}
                selectionColor={c.jade}
              />
              <Icon name="shield" size={14} color={c.faint} />
            </View>
            <Text style={[styles.aliasHelp, { color: c.faint }]}>
              别名只保存在本机，用于区分已认证的联系人。
            </Text>
            <View style={styles.aliasActions}>
              <GhostButton
                label="取消"
                onPress={() => setIdentityOpen(false)}
                style={{ flex: 1 }}
              />
              <PrimaryButton
                label="保存别名"
                onPress={saveAlias}
                style={{ flex: 1.6, marginLeft: 9 }}
              />
            </View>
            <View style={styles.linkRow}>
              <TouchableOpacity
                activeOpacity={0.75}
                onPress={confirmRevoke}
                style={[styles.linkPill, { backgroundColor: c.terraSoft, borderColor: c.terraLine }]}
              >
                <Text style={[styles.linkPillText, { color: c.terracotta }]}>解除认证</Text>
              </TouchableOpacity>
              <TouchableOpacity
                activeOpacity={0.75}
                onPress={confirmReset}
                style={[styles.linkPill, { borderColor: c.line }]}
              >
                <Text style={[styles.linkPillText, { color: c.muted }]}>重置本机配对</Text>
              </TouchableOpacity>
            </View>
            <Text style={[styles.sheetNote, { color: c.faint }]}>
              解除认证后需要重新核对 6 位安全码
            </Text>
          </View>
        </BottomSheet>

        <Modal
          visible={!!previewUri}
          transparent
          animationType="fade"
          statusBarTranslucent
          onRequestClose={() => setPreviewUri('')}
        >
          <View style={styles.previewMask}>
            <Image source={{ uri: previewUri }} style={styles.previewImage} resizeMode="contain" />
            <TouchableOpacity
              style={styles.previewClose}
              onPress={() => setPreviewUri('')}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            >
              <Icon name="close" size={20} color="#fff" />
            </TouchableOpacity>
          </View>
        </Modal>
      </KeyboardAvoidingView>
    </Backdrop>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingTop: 6,
    paddingBottom: 6,
  },
  headerMain: { flex: 1, minWidth: 0, marginLeft: 9, marginRight: 6 },
  nameRow: { flexDirection: 'row', alignItems: 'center' },
  chatName: {
    fontFamily: fonts.serif,
    fontSize: 16.5,
    fontWeight: '600',
    letterSpacing: 0.2,
    flexShrink: 1,
  },
  chatSub: { marginTop: 2.5, fontSize: 9.5, fontFamily: fonts.mono },
  securityStrip: {
    marginHorizontal: 14,
    marginTop: 2,
    marginBottom: 2,
    minHeight: 31,
    borderRadius: 11,
    borderWidth: 1,
    paddingHorizontal: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  securityText: { flex: 1, fontSize: 10.5, fontWeight: '500' },
  securityLink: { fontSize: 10, fontWeight: '600' },
  offlineBanner: {
    marginHorizontal: 14,
    marginTop: 8,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 11,
    paddingVertical: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  offlineBannerText: { fontSize: 11 },
  listContent: { paddingHorizontal: 12, paddingTop: 5, paddingBottom: 16, flexGrow: 1 },
  dayDivider: {
    flexDirection: 'row',
    alignItems: 'center',
    marginVertical: 9,
    paddingHorizontal: 6,
  },
  dayLine: { flex: 1, height: StyleSheet.hairlineWidth },
  dayText: { marginHorizontal: 9, fontSize: 9.5, letterSpacing: 0.4 },
  msgRow: { flexDirection: 'row', marginVertical: 4 },
  rowIn: { justifyContent: 'flex-start' },
  rowOut: { justifyContent: 'flex-end' },
  msgCol: { maxWidth: '82%' },
  textCol: { maxWidth: '82%' },
  fileCol: { maxWidth: '88%' },
  bubble: {
    borderRadius: 17,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  bubbleIn: { borderTopLeftRadius: 5 },
  bubbleOut: { borderTopRightRadius: 5 },
  messageText: { fontSize: 14.5, lineHeight: 21 },
  msgTime: { marginTop: 4, fontSize: 9, letterSpacing: 0.2, marginHorizontal: 3 },
  imageCard: {
    width: 254,
    maxWidth: '100%',
    borderRadius: 18,
    borderWidth: 1,
    padding: 7,
  },
  imagePreview: {
    width: '100%',
    height: 158,
    borderRadius: 12,
    backgroundColor: 'rgba(0,0,0,0.18)',
  },
  imageCaption: { fontSize: 13.5, lineHeight: 20, marginTop: 7, paddingHorizontal: 3 },
  imageName: { fontSize: 9.5, marginTop: 3, paddingHorizontal: 3 },
  fileCard: {
    width: 292,
    maxWidth: '100%',
    borderRadius: 18,
    borderWidth: 1,
    padding: 12,
    shadowOpacity: 0.16,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
    elevation: 2,
  },
  offerHead: { flexDirection: 'row', alignItems: 'center' },
  fileTile: { alignItems: 'center', justifyContent: 'center', flex: null },
  offerMain: { flex: 1, minWidth: 0, marginLeft: 10 },
  offerName: {
    fontFamily: fonts.serif,
    fontSize: 14,
    fontWeight: '600',
  },
  offerMeta: { marginTop: 3.5, fontSize: 10 },
  offerDivider: { height: 1, marginVertical: 10 },
  offerInfo: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  offerInfoText: { flex: 1, fontSize: 10.5, marginRight: 8 },
  statusChip: {
    height: 22,
    borderRadius: 99,
    borderWidth: 1,
    paddingHorizontal: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statusChipText: { fontSize: 9.5, fontWeight: '600' },
  fileProgress: { marginTop: 9 },
  progressTrack: { height: 5, borderRadius: 99, overflow: 'hidden' },
  progressFill: { height: '100%', borderRadius: 99, minWidth: 3 },
  progressMetaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 6,
  },
  progressMeta: { fontSize: 9.5 },
  errorText: { fontSize: 10.5, marginTop: 6, lineHeight: 15 },
  offerActions: { flexDirection: 'row', marginTop: 11 },
  offerNote: { marginTop: 8, fontSize: 9, textAlign: 'center' },
  fileDoneText: { marginTop: 8, fontSize: 9.5, lineHeight: 14 },
  emptyChat: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 30,
    paddingTop: 54,
  },
  emptyShield: {
    width: 54,
    height: 54,
    borderRadius: 27,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  emptyChatText: {
    fontFamily: fonts.serif,
    fontSize: 15,
    fontWeight: '600',
    letterSpacing: 0.5,
  },
  emptyChatSub: {
    fontSize: 11.5,
    lineHeight: 18,
    textAlign: 'center',
    marginTop: 7,
    maxWidth: 280,
  },
  composerWrap: { paddingHorizontal: 10, paddingTop: 5, paddingBottom: 10 },
  composer: {
    borderRadius: 20,
    borderWidth: 1,
    padding: 6,
    flexDirection: 'row',
    alignItems: 'flex-end',
    shadowOpacity: 0.2,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
    elevation: 4,
  },
  attachBtn: {
    width: 36,
    height: 36,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 5,
  },
  composerInput: {
    flex: 1,
    minHeight: 36,
    maxHeight: 100,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingTop: 8,
    paddingBottom: 8,
    fontSize: 14,
    lineHeight: 19,
    marginHorizontal: 1,
  },
  sendBtnWrap: { marginLeft: 6 },
  sendBtn: {
    width: 38,
    height: 38,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendDisabled: {
    marginHorizontal: 12,
    marginBottom: 10,
    borderRadius: 14,
    borderWidth: 1,
    paddingVertical: 11,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
  },
  sendDisabledText: { fontSize: 11.5 },
  identitySheet: {
    borderRadius: 26,
    borderWidth: 1,
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 14,
    shadowOpacity: 0.35,
    shadowRadius: 26,
    shadowOffset: { width: 0, height: 14 },
    elevation: 12,
  },
  grab: { width: 36, height: 4, borderRadius: 99, alignSelf: 'center', marginBottom: 13 },
  identityTop: { alignItems: 'center' },
  identityNameRow: { flexDirection: 'row', alignItems: 'center', marginTop: 10 },
  identityName: {
    fontFamily: fonts.serif,
    fontSize: 19,
    fontWeight: '600',
    flexShrink: 1,
  },
  identityFp: {
    marginTop: 4,
    fontSize: 9.5,
    fontFamily: fonts.mono,
    letterSpacing: 0.4,
  },
  sheetDivider: { height: 1, marginVertical: 13 },
  aliasLabelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  aliasLabel: { fontSize: 10.5, fontWeight: '700', letterSpacing: 0.7 },
  aliasLabelHint: { fontSize: 9 },
  aliasField: {
    height: 44,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 11,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  aliasInput: { flex: 1, fontSize: 14, paddingVertical: 0 },
  aliasHelp: { marginTop: 6, fontSize: 9.5, lineHeight: 15 },
  aliasActions: { flexDirection: 'row', marginTop: 12 },
  linkRow: { flexDirection: 'row', justifyContent: 'center', gap: 8, marginTop: 13 },
  linkPill: {
    height: 30,
    paddingHorizontal: 12,
    borderRadius: 99,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  linkPillText: { fontSize: 10, fontWeight: '600' },
  sheetNote: { marginTop: 10, fontSize: 9.5, textAlign: 'center', letterSpacing: 0.2 },
  previewMask: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.92)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  previewImage: { width: '100%', height: '82%' },
  previewClose: {
    position: 'absolute',
    top: 44,
    right: 20,
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
});

// @ts-nocheck
import React, { useEffect, useRef, useState } from 'react';
import {
  Alert, AppState, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text,
  TextInput, TouchableOpacity, View,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { FeigeNative } from '../platform/native';
import { Icon } from './Icon';
import { Avatar, Backdrop, GhostButton, IconButton, Toggle } from './Ui';
import { fonts, useTheme } from './theme';

function Field({ label, hint, style, inputStyle, ...props }) {
  const theme = useTheme();
  const c = theme.colors;
  return (
    <View style={[styles.field, style]}>
      {label ? <Text style={[styles.fieldLabel, { color: c.text2 }]}>{label}</Text> : null}
      {hint ? <Text style={[styles.fieldHint, { color: c.faint }]}>{hint}</Text> : null}
      <TextInput
        style={[
          styles.input,
          { backgroundColor: c.input, borderColor: c.inputBorder, color: c.text },
          inputStyle,
        ]}
        placeholderTextColor={c.faint}
        autoCapitalize="none"
        autoCorrect={false}
        selectionColor={c.jade}
        {...props}
      />
    </View>
  );
}

function ToggleRow({ label, hint, value, onValueChange, first }) {
  const theme = useTheme();
  const c = theme.colors;
  return (
    <View
      style={[
        styles.toggleRow,
        !first ? { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.line } : null,
      ]}
    >
      <View style={styles.toggleText}>
        <Text style={[styles.rowLabel, { color: c.text2 }]}>{label}</Text>
        {hint ? <Text style={[styles.rowHint, { color: c.faint }]}>{hint}</Text> : null}
      </View>
      <Toggle value={value} onValueChange={onValueChange} />
    </View>
  );
}

function InfoRow({ label, value, mono, last }) {
  const theme = useTheme();
  const c = theme.colors;
  return (
    <View
      style={[
        styles.infoRow,
        !last ? { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: c.line } : null,
      ]}
    >
      <Text style={[styles.rowLabel, { color: c.text2 }]}>{label}</Text>
      <Text
        style={[styles.infoValue, { color: c.muted }, mono ? { fontFamily: fonts.mono } : null]}
        numberOfLines={1}
      >
        {value}
      </Text>
    </View>
  );
}

const THEME_OPTIONS = [
  { key: 'system', label: '跟随系统', icon: 'auto' },
  { key: 'light', label: '浅色', icon: 'sun' },
  { key: 'dark', label: '深色', icon: 'moon' },
];

function ThemeSegment({ value, onChange }) {
  const theme = useTheme();
  const c = theme.colors;
  return (
    <View style={[styles.segment, { backgroundColor: c.input, borderColor: c.inputBorder }]}>
      {THEME_OPTIONS.map((option) => {
        const active = value === option.key;
        const inner = (
          <>
            <Icon
              name={option.icon}
              size={14}
              color={active ? c.accentText : c.muted}
              strokeWidth={1.8}
            />
            <Text style={[
              styles.segmentText,
              { color: active ? c.accentText : c.muted },
            ]}
            >
              {option.label}
            </Text>
          </>
        );
        if (active) {
          return (
            <LinearGradient
              key={option.key}
              colors={c.gradient}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.segmentOption}
            >
              {inner}
            </LinearGradient>
          );
        }
        return (
          <TouchableOpacity
            key={option.key}
            activeOpacity={0.75}
            onPress={() => onChange(option.key)}
            style={styles.segmentOption}
          >
            {inner}
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

export function SettingsScreen({ state, controller, onBack }) {
  const theme = useTheme();
  const c = theme.colors;
  const settings = state.settings || {};
  const self = state.self || {};
  const [nickname, setNickname] = useState(settings.nickname || '');
  const [hubEnabled, setHubEnabled] = useState(!!settings.hubEnabled);
  const [hubUrl, setHubUrl] = useState(settings.hubUrl || '');
  const [hubStunUrl, setHubStunUrl] = useState(settings.hubStunUrl || '');
  const [autoAccept, setAutoAccept] = useState(!!settings.autoAccept);
  const [oldPass, setOldPass] = useState('');
  const [newPass, setNewPass] = useState('');
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState(null);
  const [notifyStatus, setNotifyStatus] = useState(null);
  const noticeTimer = useRef(null);

  useEffect(() => {
    let active = true;
    const refreshNotifyStatus = async () => {
      try {
        const status = await FeigeNative.getNotificationStatus();
        if (active) setNotifyStatus(status || null);
      } catch {
        if (active) setNotifyStatus(null);
      }
    };
    refreshNotifyStatus();
    const subscription = AppState.addEventListener('change', (next) => {
      if (next === 'active') refreshNotifyStatus();
    });
    return () => {
      active = false;
      if (subscription && subscription.remove) subscription.remove();
    };
  }, []);

  const notifyHealthy = !!(
    notifyStatus
    && notifyStatus.permissionGranted
    && notifyStatus.enabled
    && notifyStatus.soundEnabled
  );
  const notifyLabel = !notifyStatus
    ? '检查中…'
    : (!notifyStatus.permissionGranted || !notifyStatus.enabled)
      ? '未开启 · 去开启'
      : !notifyStatus.soundEnabled
        ? '已静音 · 去开启响铃'
        : '已开启';

  const showNotice = (tone, message) => {
    setNotice({ tone, message });
    if (noticeTimer.current) clearTimeout(noticeTimer.current);
    noticeTimer.current = setTimeout(() => setNotice(null), 3200);
  };

  const save = async () => {
    setSaving(true);
    try {
      await controller.updateSettings({
        nickname,
        hubEnabled,
        hubUrl,
        hubStunUrl,
        autoAccept,
      });
      showNotice('ok', '设置已保存并生效');
    } catch (error) {
      showNotice('error', (error && error.message) || String(error));
    } finally {
      setSaving(false);
    }
  };

  const changePassword = async () => {
    try {
      await controller.changePassword(oldPass, newPass);
      setOldPass('');
      setNewPass('');
      showNotice('ok', '本地密码已更新，登录资料保持不变');
    } catch (error) {
      showNotice('error', (error && error.message) || String(error));
    }
  };

  const changeTheme = (mode) => {
    controller.setThemeMode(mode);
  };

  const hubStatus = state.hubStatus && state.hubStatus.status === 'open'
    ? 'Hub 已连接'
    : (hubEnabled ? 'Hub 连接中' : 'Hub 未启用');
  const themeMode = settings.themeMode || 'system';

  return (
    <Backdrop>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.header}>
            <IconButton icon="chevron-left" size={34} iconSize={18} onPress={onBack} />
            <Text style={[styles.title, { color: c.text }]}>设置</Text>
            <TouchableOpacity
              activeOpacity={0.82}
              onPress={save}
              disabled={saving}
              style={[styles.savePillWrap, saving && { opacity: 0.55 }]}
            >
              <LinearGradient
                colors={c.gradient}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={styles.savePill}
              >
                <Text style={[styles.saveText, { color: c.accentText }]}>
                  {saving ? '保存中' : '保存'}
                </Text>
              </LinearGradient>
            </TouchableOpacity>
          </View>

          <View style={styles.body}>
            {notice ? (
              <View style={[
                styles.notice,
                {
                  backgroundColor: notice.tone === 'ok' ? c.jadeSoft : c.terraSoft,
                  borderColor: notice.tone === 'ok' ? c.jadeLine : c.terraLine,
                },
              ]}
              >
                <Icon
                  name={notice.tone === 'ok' ? 'check' : 'close'}
                  size={13}
                  color={notice.tone === 'ok' ? c.jade : c.terracotta}
                />
                <Text style={[
                  styles.noticeText,
                  { color: notice.tone === 'ok' ? c.jade : c.terracotta },
                ]}
                >
                  {notice.message}
                </Text>
              </View>
            ) : null}

            <View style={[styles.card, { backgroundColor: c.card, borderColor: c.cardBorder }]}>
              <View style={styles.profileRow}>
                <Avatar
                  label={self.nickname || '飞'}
                  seed={self.id || 'self'}
                  size={44}
                  radius={14}
                  online={self.online !== false}
                  dotBorderColor={theme.dark ? c.cardSolid : c.cardSolid}
                />
                <View style={styles.profileMain}>
                  <Text style={[styles.profileName, { color: c.text }]} numberOfLines={1}>
                    {self.nickname || '飞鸽用户'}
                  </Text>
                  <Text style={[styles.profileSub, { color: c.muted }]} numberOfLines={1}>
                    {self.fingerprint || '—'} · 本机身份
                  </Text>
                </View>
                <Icon name="arrow-right" size={16} color={c.faint} />
              </View>
            </View>

            <View style={[styles.card, { backgroundColor: c.card, borderColor: c.cardBorder }]}>
              <View style={styles.cardLabelRow}>
                <Text style={[styles.cardLabel, { color: c.muted }]}>外观主题</Text>
                <Text style={[styles.cardLabelHint, { color: c.faint }]}>跟随系统可自动切换</Text>
              </View>
              <ThemeSegment value={themeMode} onChange={changeTheme} />
              <Text style={[styles.themeHint, { color: c.faint }]}>
                深色与浅色使用同一套布局与语义色，切换后立即生效。
              </Text>
            </View>

            <View style={[styles.card, { backgroundColor: c.card, borderColor: c.cardBorder }]}>
              <Text style={[styles.cardLabel, { color: c.muted }]}>通知与提醒</Text>
              <TouchableOpacity
                activeOpacity={0.75}
                onPress={() => {
                  FeigeNative.openNotificationSettings().catch(() => {});
                }}
                style={styles.notifyRow}
              >
                <View style={styles.notifyText}>
                  <Text style={[styles.rowLabel, { color: c.text2 }]}>系统通知</Text>
                  <Text style={[styles.rowHint, { color: c.faint }]}>
                    后台收到消息时响铃提醒；若未响铃，可在这里打开系统通知设置。
                  </Text>
                </View>
                <Text style={[
                  styles.notifyStatus,
                  { color: !notifyStatus ? c.muted : notifyHealthy ? c.jade : c.terracotta },
                ]}
                >
                  {notifyLabel}
                </Text>
                <Icon name="arrow-right" size={15} color={c.faint} />
              </TouchableOpacity>
            </View>

            <View style={[styles.card, { backgroundColor: c.card, borderColor: c.cardBorder }]}>
              <Text style={[styles.cardLabel, { color: c.muted }]}>个人资料</Text>
              <Field
                label="我的昵称"
                value={nickname}
                onChangeText={setNickname}
                maxLength={32}
                placeholder="最多 32 个字"
              />
              <InfoRow
                label="接收目录"
                value={settings.downloadDir || '—'}
                mono
                last
              />
              <ToggleRow
                label="自动接收文件"
                hint="开启后文件和文件夹直接保存，不再逐个确认。"
                value={autoAccept}
                onValueChange={setAutoAccept}
              />
            </View>

            <View style={[styles.card, { backgroundColor: c.card, borderColor: c.cardBorder }]}>
              <View style={styles.cardLabelRow}>
                <Text style={[styles.cardLabel, { color: c.muted }]}>发现与连接</Text>
                <Text style={[styles.cardLabelHint, { color: c.faint }]}>{hubStatus}</Text>
              </View>
              <ToggleRow
                label="通过 Hub 发现同事"
                hint="Hub 只做发现与 WebRTC 信令，不接触聊天内容。"
                value={hubEnabled}
                onValueChange={setHubEnabled}
                first
              />
              {hubEnabled ? (
                <View style={styles.hubFields}>
                  <Field
                    label="Hub 地址"
                    hint="例如 wss://example.com:8787"
                    value={hubUrl}
                    onChangeText={setHubUrl}
                    placeholder="wss://..."
                  />
                  <Field
                    label="STUN 地址（可选）"
                    hint="留空时使用 Hub 主机的 3478 端口。"
                    value={hubStunUrl}
                    onChangeText={setHubStunUrl}
                    placeholder="stun:example.com:3478"
                  />
                </View>
              ) : null}
            </View>

            <View style={[styles.card, { backgroundColor: c.card, borderColor: c.cardBorder }]}>
              <Text style={[styles.cardLabel, { color: c.muted }]}>本地密码与资料</Text>
              <Field
                label="原密码"
                value={oldPass}
                onChangeText={setOldPass}
                secureTextEntry
                placeholder="输入原密码"
              />
              <Field
                label="新密码"
                value={newPass}
                onChangeText={setNewPass}
                secureTextEntry
                placeholder="至少 6 位"
              />
              <GhostButton
                label="修改本地密码"
                onPress={changePassword}
                style={{ marginTop: 1 }}
              />
            </View>

            <TouchableOpacity
              activeOpacity={0.78}
              onPress={() => {
                Alert.alert('清空聊天记录', '只删除本机聊天记录，不会解除身份认证。', [
                  { text: '取消', style: 'cancel' },
                  {
                    text: '清空',
                    style: 'destructive',
                    onPress: async () => {
                      await controller.clearHistory();
                      showNotice('ok', '聊天记录已清空');
                    },
                  },
                ]);
              }}
              style={[
                styles.dangerBtn,
                { backgroundColor: c.terraSoft, borderColor: c.terraLine },
              ]}
            >
              <Icon name="close" size={14} color={c.terracotta} />
              <Text style={[styles.dangerText, { color: c.terracotta }]}>清空聊天记录</Text>
            </TouchableOpacity>

            <Text style={[styles.footer, { color: c.faint }]}>
              飞鸽 Android · 协议 v6 · 聊天、图片与文件全程端到端加密
            </Text>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </Backdrop>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 16, paddingTop: 4, paddingBottom: 42 },
  header: {
    height: 50,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  title: {
    fontFamily: fonts.serif,
    fontSize: 19,
    fontWeight: '600',
    letterSpacing: 2,
    flex: 1,
    textAlign: 'center',
  },
  savePillWrap: { minWidth: 34, alignItems: 'flex-end' },
  savePill: {
    height: 30,
    paddingHorizontal: 14,
    borderRadius: 99,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveText: { fontSize: 11, fontWeight: '700', letterSpacing: 0.4 },
  body: { gap: 9 },
  notice: {
    borderWidth: 1,
    borderRadius: 13,
    paddingHorizontal: 12,
    paddingVertical: 9,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  noticeText: { flex: 1, fontSize: 11.5, lineHeight: 17 },
  card: {
    borderRadius: 18,
    borderWidth: 1,
    paddingHorizontal: 13,
    paddingVertical: 12,
  },
  profileRow: { flexDirection: 'row', alignItems: 'center' },
  profileMain: { flex: 1, minWidth: 0, marginLeft: 11, marginRight: 8 },
  profileName: {
    fontFamily: fonts.serif,
    fontSize: 16,
    fontWeight: '600',
  },
  profileSub: {
    marginTop: 3.5,
    fontSize: 9.5,
    fontFamily: fonts.mono,
  },
  cardLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  cardLabel: {
    fontSize: 10.5,
    fontWeight: '700',
    letterSpacing: 0.8,
    marginBottom: 8,
  },
  cardLabelHint: { fontSize: 9.5, marginBottom: 8 },
  notifyRow: {
    minHeight: 50,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 4,
  },
  notifyText: { flex: 1, minWidth: 0 },
  notifyStatus: { fontSize: 10.5, fontWeight: '600' },
  segment: {
    flexDirection: 'row',
    gap: 3,
    padding: 3,
    borderRadius: 14,
    borderWidth: 1,
  },
  segmentOption: {
    flex: 1,
    height: 38,
    borderRadius: 11,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingHorizontal: 4,
  },
  segmentText: { fontSize: 11, fontWeight: '600' },
  themeHint: { marginTop: 8, fontSize: 9.5, lineHeight: 15 },
  field: { marginBottom: 12 },
  fieldLabel: { fontSize: 12.5, fontWeight: '600', marginBottom: 6 },
  fieldHint: { fontSize: 10, lineHeight: 15, marginTop: -2, marginBottom: 6 },
  input: {
    height: 44,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    fontSize: 13.5,
    paddingVertical: 0,
    fontFamily: fonts.sans,
  },
  infoRow: {
    minHeight: 42,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingVertical: 4,
  },
  rowLabel: { fontSize: 12.5, fontWeight: '500' },
  rowHint: { fontSize: 10, lineHeight: 15, marginTop: 3 },
  infoValue: { flex: 1, fontSize: 10.5, textAlign: 'right' },
  toggleRow: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
  },
  toggleText: { flex: 1, marginRight: 12 },
  hubFields: { marginTop: 10 },
  dangerBtn: {
    height: 44,
    borderRadius: 14,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
  },
  dangerText: { fontSize: 12, fontWeight: '600', letterSpacing: 0.3 },
  footer: {
    marginTop: 5,
    textAlign: 'center',
    fontSize: 9.5,
    letterSpacing: 0.3,
    lineHeight: 15,
  },
});

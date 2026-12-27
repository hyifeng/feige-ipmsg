// @ts-nocheck
import React, { useRef, useState } from 'react';
import {
  ActivityIndicator, KeyboardAvoidingView, Platform, ScrollView,
  StyleSheet, Text, TextInput, TouchableOpacity, View,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { BrandMark } from './BrandMark';
import { LockHeroArt } from './Art';
import { Icon } from './Icon';
import { PrimaryButton } from './Ui';
import { fonts, useTheme } from './theme';

export function LockScreen({ state, controller }) {
  const theme = useTheme();
  const c = theme.colors;
  const [pass, setPass] = useState('');
  const [confirm, setConfirm] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(state.error || '');
  const passRef = useRef(null);
  const confirmRef = useRef(null);
  const setupMode = state.phase === 'setup' && !state.configured;

  const submit = async () => {
    setError('');
    if (setupMode) {
      if (pass !== confirm) {
        setError('两次输入的密码不一致');
        return;
      }
      setBusy(true);
      try {
        await controller.setupPassword(pass);
      } catch (err) {
        setError((err && err.message) || String(err));
      } finally {
        setBusy(false);
      }
      return;
    }
    setBusy(true);
    try {
      const ok = await controller.unlock(pass);
      if (!ok) setError('本地密码不正确');
    } catch (err) {
      setError((err && err.message) || String(err));
    } finally {
      setBusy(false);
    }
  };

  const inputShell = [styles.inputShell, { backgroundColor: c.input, borderColor: c.inputBorder }];
  const message = error || state.error;

  return (
    <LinearGradient
      colors={theme.dark ? ['#0d1b17', '#08110f', '#0b1613'] : ['#fbf8f0', '#f5f0e5', '#f1ebdf']}
      locations={[0, 0.55, 1]}
      style={{ flex: 1 }}
    >
      {c.lockGlows.map((glow, index) => (
        <View
          key={index}
          pointerEvents="none"
          style={{
            position: 'absolute',
            width: glow.size,
            height: glow.size,
            borderRadius: glow.size / 2,
            backgroundColor: glow.color,
            top: glow.top,
            left: glow.left,
            right: glow.right,
            bottom: glow.bottom,
          }}
        />
      ))}
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.flex}
      >
        <ScrollView
          contentContainerStyle={styles.scroll}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.brand}>
            <BrandMark size={56} />
            <Text style={[styles.title, { color: c.text }]}>飞鸽</Text>
            <Text style={[styles.brandSub, { color: c.faint }]}>LOCAL · PRIVATE · INSTANT</Text>
          </View>

          <View style={styles.hero}>
            <LockHeroArt theme={theme} width={302} height={238} />
          </View>

          <View style={styles.copy}>
            <Text style={[styles.tagline, { color: c.text }]}>让每一份文件，</Text>
            <Text style={[
              styles.tagline,
              { color: theme.dark ? c.jade : '#078d82' },
            ]}
            >
              飞过同一片局域网
            </Text>
            <Text style={[styles.taglineSub, { color: c.muted }]}>
              无需账号 · 不经过云端 · 端到端加密
            </Text>
          </View>

          {!state.corrupted ? (
            <View
              style={[
                styles.card,
                {
                  backgroundColor: theme.dark ? 'rgba(23,38,33,0.92)' : 'rgba(255,253,247,0.94)',
                  borderColor: c.cardBorder,
                  shadowColor: c.shadow,
                  shadowOpacity: theme.dark ? 0.4 : 0.15,
                },
              ]}
            >
              <View style={[styles.stamp, { borderColor: c.terracotta }]}>
                <Text style={[styles.stampText, { color: c.terracotta }]}>密</Text>
              </View>
              <Text style={[styles.cardTitle, { color: c.text }]}>
                {setupMode ? '创建本地密码' : '欢迎回来'}
              </Text>
              <Text style={[styles.cardHint, { color: c.muted }]}>
                {setupMode
                  ? '设置本地密码，用于加密本机身份与聊天记录。'
                  : '输入本地密码，解锁本机身份与聊天资料'}
              </Text>

              <View style={[inputShell, { marginTop: 13 }]}>
                <Icon name="lock" size={16} color={c.jade} />
                <TextInput
                  ref={passRef}
                  style={[styles.input, { color: c.text }]}
                  placeholder={setupMode ? '设置本地密码（至少 6 位）' : '输入本地密码'}
                  placeholderTextColor={c.faint}
                  value={pass}
                  onChangeText={setPass}
                  secureTextEntry={!showPass}
                  editable={!busy}
                  selectionColor={c.jade}
                  returnKeyType={setupMode ? 'next' : 'done'}
                  blurOnSubmit={!setupMode}
                  onSubmitEditing={setupMode ? () => confirmRef.current && confirmRef.current.focus() : submit}
                />
                <TouchableOpacity
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                  onPress={() => setShowPass((value) => !value)}
                >
                  <Icon name={showPass ? 'eye-off' : 'eye'} size={17} color={c.faint} />
                </TouchableOpacity>
              </View>

              {setupMode ? (
                <View style={[inputShell, { marginTop: 9 }]}>
                  <Icon name="lock" size={16} color={c.faint} />
                  <TextInput
                    ref={confirmRef}
                    style={[styles.input, { color: c.text }]}
                    placeholder="再次输入本地密码"
                    placeholderTextColor={c.faint}
                    value={confirm}
                    onChangeText={setConfirm}
                    secureTextEntry={!showPass}
                    editable={!busy}
                    selectionColor={c.jade}
                    returnKeyType="done"
                    onSubmitEditing={submit}
                  />
                </View>
              ) : null}

              {message ? (
                <Text style={[styles.error, { color: c.terracotta }]}>{message}</Text>
              ) : null}

              <PrimaryButton
                label={setupMode ? '创建并进入' : '解锁飞鸽'}
                icon="arrow-right"
                onPress={submit}
                loading={busy}
                style={{ marginTop: 12 }}
              />

              <View style={styles.secureNote}>
                <Icon name="shield" size={13} color={c.jade} />
                <Text style={[styles.secureNoteText, { color: c.faint }]}>
                  端到端加密 · 资料只保存在本机
                </Text>
              </View>
              {setupMode ? (
                <Text style={[styles.passHint, { color: c.faint }]}>
                  密码只保存在本机，忘记后无法找回。
                </Text>
              ) : null}
            </View>
          ) : (
            <View
              style={[
                styles.card,
                {
                  backgroundColor: theme.dark ? 'rgba(23,38,33,0.92)' : 'rgba(255,253,247,0.94)',
                  borderColor: c.cardBorder,
                },
              ]}
            >
              <Text style={[styles.cardTitle, { color: c.terracotta }]}>本地资料配置损坏</Text>
              <Text style={[styles.cardHint, { color: c.muted }]}>
                请清除应用数据后重新开始。原有身份、认证关系与聊天记录无法恢复。
              </Text>
              {state.error ? (
                <Text style={[styles.error, { color: c.faint }]}>{state.error}</Text>
              ) : null}
            </View>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  scroll: {
    flexGrow: 1,
    alignItems: 'center',
    paddingHorizontal: 18,
    paddingTop: 12,
    paddingBottom: 32,
  },
  brand: { alignItems: 'center', paddingTop: 4 },
  title: {
    marginTop: 12,
    fontFamily: fonts.serif,
    fontSize: 27,
    fontWeight: '600',
    letterSpacing: 9,
    paddingLeft: 9,
  },
  brandSub: {
    marginTop: 6,
    fontSize: 9,
    letterSpacing: 2.3,
    fontWeight: '700',
  },
  hero: { marginTop: 4, alignItems: 'center' },
  copy: { alignItems: 'center', marginTop: 0 },
  tagline: {
    fontFamily: fonts.serif,
    fontSize: 23,
    fontWeight: '600',
    letterSpacing: 1,
    lineHeight: 34,
    textAlign: 'center',
  },
  taglineSub: {
    marginTop: 9,
    fontSize: 11,
    letterSpacing: 0.7,
    textAlign: 'center',
  },
  card: {
    width: '100%',
    maxWidth: 390,
    marginTop: 22,
    borderRadius: 24,
    borderWidth: 1,
    paddingHorizontal: 17,
    paddingTop: 18,
    paddingBottom: 15,
    position: 'relative',
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 16 },
    elevation: 4,
  },
  stamp: {
    position: 'absolute',
    right: 17,
    top: 16,
    width: 32,
    height: 32,
    borderRadius: 9,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    transform: [{ rotate: '5deg' }],
  },
  stampText: {
    fontFamily: fonts.serif,
    fontSize: 16,
    fontWeight: '700',
  },
  cardTitle: {
    fontFamily: fonts.serif,
    fontSize: 19,
    fontWeight: '600',
    letterSpacing: 0.8,
  },
  cardHint: {
    marginTop: 6,
    fontSize: 12,
    lineHeight: 18,
  },
  inputShell: {
    height: 48,
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 13,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
  },
  input: {
    flex: 1,
    fontSize: 15,
    paddingVertical: 0,
    fontFamily: fonts.sans,
  },
  error: {
    fontSize: 12,
    marginTop: 10,
    lineHeight: 18,
  },
  secureNote: {
    marginTop: 13,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  secureNoteText: {
    fontSize: 10,
    letterSpacing: 0.3,
  },
  passHint: {
    marginTop: 7,
    fontSize: 10,
    textAlign: 'center',
  },
});

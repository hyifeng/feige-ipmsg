// @ts-nocheck
import React, { useRef } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Icon } from './Icon';
import { BottomSheet, GhostButton, PrimaryButton } from './Ui';
import { fonts, useTheme } from './theme';

export function VerifyModal({ state, controller }) {
  const theme = useTheme();
  const c = theme.colors;
  const info = state.verification;
  const lastInfo = useRef(null);
  if (info) lastInfo.current = info;
  const shown = info || lastInfo.current;
  const visible = !!info;

  return (
    <BottomSheet
      visible={visible}
      onClose={() => {
        if (shown) controller.cancelVerification(shown.sessionId);
      }}
      style={[
        styles.sheet,
        {
          backgroundColor: c.sheet,
          borderColor: c.sheetBorder,
          shadowColor: c.shadow,
        },
      ]}
    >
      {shown ? <VerifyContent info={shown} controller={controller} c={c} theme={theme} /> : null}
    </BottomSheet>
  );
}

function VerifyContent({ info, controller, c, theme }) {
  const code = String(info.code || '------').padEnd(6, '-').slice(0, 6);
  const digits = code.split('');
  const hint = info.temporary
    ? '当前为临时加密会话 · 确认后将保存长期认证密钥'
    : '确认后将在本机保存长期认证密钥';
  return (
    <>
      <View style={[styles.grab, { backgroundColor: c.lineStrong }]} />
      <View style={styles.stampWrap}>
        <View style={[styles.stampHalo, { borderColor: c.lineStrong }]}>
          <View style={[styles.stamp, { backgroundColor: c.jadeSoft, borderColor: c.jadeLine }]}>
            <Icon name="shield" size={23} color={c.jade} strokeWidth={1.8} />
          </View>
        </View>
      </View>
      <Text style={[styles.kicker, { color: c.terracotta }]}>IDENTITY CHECK · 6-DIGIT CODE</Text>
      <Text style={[styles.title, { color: c.text }]}>核对安全码</Text>
      <Text style={[styles.sub, { color: c.muted }]}>
        与 {info.peerName || '联系人'} 核对以下 6 位数字
      </Text>
      <Text style={[styles.desc, { color: c.muted }]}>
        请通过当面、电话或另一个可信渠道与对方核对。确认一致后，双方都点击“确认一致”。
      </Text>

      <View style={styles.codeRow}>
        {digits.map((digit, index) => {
          const highlight = index === 1 || index === 4;
          return (
            <View
              key={`${digit}-${index}`}
              style={[
                styles.codeBox,
                {
                  backgroundColor: c.input,
                  borderColor: highlight ? c.jadeLine : c.inputBorder,
                },
              ]}
            >
              <Text style={[styles.codeDigit, { color: highlight ? c.jade : c.text }]}>
                {digit}
              </Text>
            </View>
          );
        })}
      </View>

      {info.peerConfirmed ? (
        <View style={[styles.statusChip, { backgroundColor: c.jadeSoft, borderColor: c.jadeLine }]}>
          <Icon name="check" size={11} color={c.jade} strokeWidth={2.4} />
          <Text style={[styles.statusChipText, { color: c.jade }]}>对方已确认</Text>
        </View>
      ) : info.confirmed ? (
        <View style={[styles.statusChip, { backgroundColor: c.terraSoft, borderColor: c.terraLine }]}>
          <Text style={[styles.statusChipText, { color: c.terracotta }]}>等待对方确认…</Text>
        </View>
      ) : null}

      <View style={[styles.actions, { marginTop: info.peerConfirmed || info.confirmed ? 14 : 18 }]}>
        <GhostButton
          label="取消"
          onPress={() => controller.cancelVerification(info.sessionId)}
          style={{ flex: 1 }}
        />
        <PrimaryButton
          label={info.confirmed ? '已确认' : '确认一致'}
          icon={info.confirmed ? undefined : 'check'}
          iconSize={13}
          disabled={!!info.confirmed}
          onPress={() => controller.confirmVerification(info.sessionId)}
          style={{ flex: 1.55, marginLeft: 9 }}
        />
      </View>
      <Text style={[styles.note, { color: c.faint }]}>{hint}</Text>
    </>
  );
}

const styles = StyleSheet.create({
  sheet: {
    borderRadius: 26,
    borderWidth: 1,
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 14,
    alignItems: 'center',
    shadowOpacity: 0.35,
    shadowRadius: 26,
    shadowOffset: { width: 0, height: 14 },
    elevation: 12,
  },
  grab: {
    width: 36,
    height: 4,
    borderRadius: 99,
    marginBottom: 13,
  },
  stampWrap: { alignItems: 'center', justifyContent: 'center', marginBottom: 9 },
  stampHalo: {
    width: 64,
    height: 64,
    borderRadius: 32,
    borderWidth: 1,
    borderStyle: 'dashed',
    alignItems: 'center',
    justifyContent: 'center',
  },
  stamp: {
    width: 50,
    height: 50,
    borderRadius: 25,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  kicker: {
    fontSize: 9,
    fontWeight: '700',
    letterSpacing: 1.7,
  },
  title: {
    marginTop: 6,
    fontFamily: fonts.serif,
    fontSize: 23,
    fontWeight: '600',
    letterSpacing: 1.2,
  },
  sub: { marginTop: 5, fontSize: 12 },
  desc: {
    marginTop: 11,
    maxWidth: 310,
    fontSize: 12,
    lineHeight: 20,
    textAlign: 'center',
  },
  codeRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 6,
    marginTop: 15,
    width: '100%',
  },
  codeBox: {
    flex: 1,
    maxWidth: 46,
    height: 54,
    borderRadius: 13,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  codeDigit: {
    fontFamily: fonts.serif,
    fontSize: 26,
    fontWeight: '600',
  },
  statusChip: {
    marginTop: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    height: 28,
    paddingHorizontal: 11,
    borderRadius: 99,
    borderWidth: 1,
  },
  statusChipText: { fontSize: 10.5, fontWeight: '600' },
  actions: {
    flexDirection: 'row',
    width: '100%',
  },
  note: {
    marginTop: 11,
    fontSize: 9.5,
    letterSpacing: 0.25,
    textAlign: 'center',
  },
});

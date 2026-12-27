// @ts-nocheck
import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator, Animated, Dimensions, Easing, Keyboard, Modal, Platform, StyleSheet,
  Text, TouchableOpacity, View,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Icon } from './Icon';
import { colorIndexFor, fonts, useTheme } from './theme';

export function Backdrop({ children, variant = 'home', style }) {
  const theme = useTheme();
  const c = theme.colors;
  const glows = variant === 'lock' ? c.lockGlows : c.backdropGlows;
  const gradient = theme.dark
    ? ['#0d1b17', c.bg, '#0b1613']
    : ['#fbf8f0', c.bg, '#f1ebdf'];
  return (
    <View style={[{ flex: 1, backgroundColor: c.bg, overflow: 'hidden' }, style]}>
      <LinearGradient
        pointerEvents="none"
        colors={gradient}
        locations={[0, 0.55, 1]}
        style={StyleSheet.absoluteFill}
      />
      {glows.map((glow, index) => (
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
      {children}
    </View>
  );
}

export function PrimaryButton({
  label, onPress, icon, iconSize = 16, disabled, loading, style, textStyle, height, radius,
}) {
  const theme = useTheme();
  const c = theme.colors;
  return (
    <TouchableOpacity
      activeOpacity={0.82}
      onPress={onPress}
      disabled={disabled || loading}
      style={[{ opacity: disabled || loading ? 0.5 : 1 }, style]}
    >
      <LinearGradient
        colors={c.gradient}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={[styles.primaryBtn, height ? { height } : null, radius ? { borderRadius: radius } : null]}
      >
        {loading ? (
          <ActivityIndicator color={c.accentText} size="small" />
        ) : (
          <>
            {label ? (
              <Text style={[
                styles.primaryText,
                { color: c.accentText },
                height && height < 42 ? { fontSize: 12.5 } : null,
                textStyle,
              ]}
              >
                {label}
              </Text>
            ) : null}
            {icon ? <Icon name={icon} size={iconSize} color={c.accentText} strokeWidth={2.1} /> : null}
          </>
        )}
      </LinearGradient>
    </TouchableOpacity>
  );
}

export function GhostButton({
  label, onPress, icon, style, textStyle, disabled, danger, height, radius,
}) {
  const theme = useTheme();
  const c = theme.colors;
  const color = danger ? c.terracotta : c.text2;
  return (
    <TouchableOpacity
      activeOpacity={0.75}
      onPress={onPress}
      disabled={disabled}
      style={[
        styles.ghostBtn,
        {
          borderColor: danger ? c.terraLine : c.line,
          backgroundColor: danger ? c.terraSoft : 'transparent',
          opacity: disabled ? 0.45 : 1,
        },
        height ? { height } : null,
        radius ? { borderRadius: radius } : null,
        style,
      ]}
    >
      {label ? (
        <Text style={[
          styles.ghostText,
          { color, fontFamily: fonts.sans },
          height && height < 42 ? { fontSize: 12 } : null,
          textStyle,
        ]}
        >
          {label}
        </Text>
      ) : null}
      {icon ? <Icon name={icon} size={15} color={color} /> : null}
    </TouchableOpacity>
  );
}

export function Avatar({
  label, seed, size = 46, radius = 15, online, dotBorderColor, style, textStyle,
}) {
  const theme = useTheme();
  const c = theme.colors;
  const index = colorIndexFor(seed || label || 'feige');
  const colors = c.avatarGradients[index % c.avatarGradients.length];
  return (
    <View style={[{ width: size, height: size }, style]}>
      <LinearGradient
        colors={colors}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={{
          width: size,
          height: size,
          borderRadius: radius,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Text style={[{
          color: c.avatarText,
          fontFamily: fonts.serif,
          fontSize: Math.round(size * 0.42),
          fontWeight: '700',
        }, textStyle]}
        >
          {String(label || '?').trim().slice(0, 1).toUpperCase()}
        </Text>
      </LinearGradient>
      {online ? (
        <View
          style={{
            position: 'absolute',
            right: -2,
            bottom: -2,
            width: Math.max(10, Math.round(size * 0.24)),
            height: Math.max(10, Math.round(size * 0.24)),
            borderRadius: 99,
            backgroundColor: c.jade,
            borderWidth: 2.5,
            borderColor: dotBorderColor || c.bg,
          }}
        />
      ) : null}
    </View>
  );
}

export function SealBadge({ verified, label, onPress, style }) {
  const theme = useTheme();
  const c = theme.colors;
  const color = verified ? c.jade : c.terracotta;
  const content = (
    <View
      style={[
        styles.seal,
        {
          backgroundColor: verified ? c.jadeSoft : c.terraSoft,
          borderColor: verified ? c.jadeLine : c.terraLine,
        },
        style,
      ]}
    >
      <Icon name="shield" size={11} color={color} strokeWidth={2.1} />
      <Text style={[styles.sealText, { color }]}>{label || (verified ? '已认证' : '未认证')}</Text>
    </View>
  );
  if (!onPress) return content;
  return (
    <TouchableOpacity activeOpacity={0.75} onPress={onPress} hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}>
      {content}
    </TouchableOpacity>
  );
}

export function Toggle({ value, onValueChange, disabled }) {
  const theme = useTheme();
  const c = theme.colors;
  return (
    <TouchableOpacity
      activeOpacity={0.8}
      disabled={disabled}
      onPress={() => onValueChange && onValueChange(!value)}
      style={[{
        width: 38,
        height: 22,
        borderRadius: 99,
        padding: 2,
        justifyContent: 'center',
        alignItems: value ? 'flex-end' : 'flex-start',
        backgroundColor: value ? c.jade : c.switchOff,
        borderWidth: 1,
        borderColor: value ? 'transparent' : c.line,
        opacity: disabled ? 0.5 : 1,
      }]}
    >
      <View
        style={{
          width: 16,
          height: 16,
          borderRadius: 99,
          backgroundColor: value ? c.accentText : '#fffaf0',
          ...Platform.select({
            android: { elevation: 2 },
            ios: { shadowColor: '#000', shadowOpacity: 0.2, shadowRadius: 2, shadowOffset: { width: 0, height: 1 } },
          }),
        }}
      />
    </TouchableOpacity>
  );
}

export function IconButton({ icon, onPress, size = 36, iconSize = 18, style }) {
  const theme = useTheme();
  const c = theme.colors;
  return (
    <TouchableOpacity
      activeOpacity={0.75}
      onPress={onPress}
      style={[{
        width: size,
        height: size,
        borderRadius: size / 2,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: c.iconBg,
        borderWidth: 1,
        borderColor: c.iconBgBorder,
      }, style]}
    >
      <Icon name={icon} size={iconSize} color={c.iconColor} />
    </TouchableOpacity>
  );
}

const TABS = [
  { key: 'home', label: '消息', icon: 'message' },
  { key: 'transfers', label: '传输', icon: 'transfer' },
  { key: 'settings', label: '设置', icon: 'settings' },
];

export function TabBar({ active, onChange }) {
  const theme = useTheme();
  const c = theme.colors;
  return (
    <View
      style={[styles.tabBar, {
        backgroundColor: c.tabBar,
        borderColor: c.tabBarBorder,
        shadowColor: c.shadow,
      }]}
    >
      {TABS.map((tab) => {
        const isActive = active === tab.key;
        const inner = (
          <View style={styles.tabInner}>
            <Icon name={tab.icon} size={17} color={isActive ? c.jade : c.tabInactive} />
            <Text style={{
              marginLeft: 6,
              fontSize: 11,
              fontWeight: isActive ? '700' : '500',
              color: isActive ? (theme.dark ? c.tabActiveText : c.tabActiveText) : c.tabInactive,
              fontFamily: fonts.sans,
            }}
            >
              {tab.label}
            </Text>
          </View>
        );
        return (
          <TouchableOpacity
            key={tab.key}
            activeOpacity={0.8}
            onPress={() => onChange && onChange(tab.key)}
            style={styles.tabHit}
          >
            {isActive ? (
              <LinearGradient
                colors={c.tabActiveColors}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={[styles.tabPill, { borderColor: c.tabActiveBorder }]}
              >
                {inner}
              </LinearGradient>
            ) : (
              <View style={styles.tabPillPlain}>{inner}</View>
            )}
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

export function ScreenTransition({ children, variant = 'fade', style }) {
  const progress = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(progress, {
      toValue: 1,
      duration: variant === 'push' ? 260 : variant === 'back' ? 220 : 210,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, []);
  const translateX = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [variant === 'push' ? 30 : variant === 'back' ? -24 : 0, 0],
  });
  const translateY = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [variant === 'tab' ? 14 : variant === 'fade' ? 8 : 0, 0],
  });
  return (
    <Animated.View
      style={[{
        flex: 1,
        opacity: progress,
        transform: [{ translateX }, { translateY }],
      }, style]}
    >
      {children}
    </Animated.View>
  );
}

export function BottomSheet({ visible, onClose, style, children }) {
  const theme = useTheme();
  const c = theme.colors;
  const [mounted, setMounted] = useState(!!visible);
  const [keyboardHeight, setKeyboardHeight] = useState(0);
  const progress = useRef(new Animated.Value(visible ? 1 : 0)).current;
  const windowHeight = Dimensions.get('window').height;

  useEffect(() => {
    const showSub = Keyboard.addListener('keyboardDidShow', (event) => {
      const height = event && event.endCoordinates ? event.endCoordinates.height : 0;
      setKeyboardHeight(height || 0);
    });
    const hideSub = Keyboard.addListener('keyboardDidHide', () => setKeyboardHeight(0));
    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  useEffect(() => {
    let frame = null;
    if (visible) {
      setMounted(true);
      progress.stopAnimation();
      progress.setValue(0);
      frame = requestAnimationFrame(() => {
        Animated.timing(progress, {
          toValue: 1,
          duration: 280,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }).start();
      });
    } else if (mounted) {
      progress.stopAnimation();
      Animated.timing(progress, {
        toValue: 0,
        duration: 210,
        easing: Easing.in(Easing.cubic),
        useNativeDriver: true,
      }).start(({ finished }) => {
        if (finished) setMounted(false);
      });
    }
    return () => {
      if (frame != null) cancelAnimationFrame(frame);
    };
  }, [visible]);

  if (!mounted) return null;
  const translateY = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [Math.max(windowHeight * 0.55, 360), 0],
  });

  return (
    <Modal visible transparent animationType="none" statusBarTranslucent onRequestClose={onClose}>
      <View style={styles.bottomSheetRoot}>
        <Animated.View
          style={[
            StyleSheet.absoluteFill,
            { backgroundColor: c.overlay, opacity: progress },
          ]}
        >
          <TouchableOpacity
            activeOpacity={1}
            style={StyleSheet.absoluteFill}
            onPress={onClose}
          />
        </Animated.View>
        <Animated.View
          style={[
            styles.bottomSheetSlide,
            {
              paddingBottom: keyboardHeight > 0 ? keyboardHeight + 8 : 18,
              transform: [{ translateY }],
            },
          ]}
        >
          <View style={[styles.bottomSheetHost, style]}>
            {children}
          </View>
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  primaryBtn: {
    height: 48,
    borderRadius: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    paddingHorizontal: 16,
  },
  primaryText: {
    fontSize: 14,
    fontWeight: '700',
    letterSpacing: 0.6,
    fontFamily: fonts.sans,
  },
  ghostBtn: {
    height: 46,
    borderRadius: 14,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 14,
  },
  ghostText: {
    fontSize: 13,
    fontWeight: '600',
  },
  seal: {
    height: 20,
    paddingHorizontal: 7,
    borderRadius: 99,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  sealText: {
    fontSize: 10,
    fontWeight: '600',
    letterSpacing: 0.1,
    fontFamily: fonts.sans,
  },
  tabBar: {
    position: 'absolute',
    left: 16,
    right: 16,
    bottom: 20,
    height: 62,
    borderRadius: 22,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    paddingHorizontal: 10,
    shadowOpacity: 0.28,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 10 },
    elevation: 8,
    zIndex: 20,
  },
  tabHit: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  tabPill: {
    minWidth: 92,
    height: 40,
    borderRadius: 15,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 14,
  },
  tabPillPlain: {
    minWidth: 92,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 14,
  },
  tabInner: { flexDirection: 'row', alignItems: 'center' },
  bottomSheetRoot: { flex: 1, justifyContent: 'flex-end' },
  bottomSheetSlide: { width: '100%', paddingHorizontal: 12 },
  bottomSheetHost: { width: '100%', maxWidth: 430, alignSelf: 'center' },
});

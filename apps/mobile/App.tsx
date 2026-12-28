// @ts-nocheck
import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator, Alert, Animated, BackHandler, Easing, Keyboard, Linking,
  PermissionsAndroid, Platform, StatusBar, StyleSheet, Text, TouchableOpacity, View,
  useColorScheme, useWindowDimensions,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { controller } from './src/controller/controller';
import { FeigeNative } from './src/platform/native';
import { BrandMark } from './src/ui/BrandMark';
import { Icon } from './src/ui/Icon';
import { ThemeContext, fonts, resolveTheme } from './src/ui/theme';
import { ScreenTransition, TabBar } from './src/ui/Ui';
import { LockScreen } from './src/ui/LockScreen';
import { HomeScreen } from './src/ui/HomeScreen';
import { TransfersScreen } from './src/ui/TransfersScreen';
import { ChatScreen } from './src/ui/ChatScreen';
import { SettingsScreen } from './src/ui/SettingsScreen';
import { VerifyModal } from './src/ui/VerifyModal';

const BG_PROMPT_KEY = 'feige:bg-battery-prompted';

function promptNotificationSettings() {
  return new Promise((resolve) => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      resolve();
    };
    FeigeNative.getNotificationStatus()
      .then((status) => {
        if (!status) {
          finish();
          return;
        }
        const needsAttention = !status.permissionGranted || !status.enabled || !status.soundEnabled;
        if (!needsAttention) {
          finish();
          return;
        }
        const soundOff = status.enabled && !status.soundEnabled;
        const title = soundOff ? '开启通知响铃' : '开启消息通知';
        const message = soundOff
          ? '飞鸽的“消息通知”当前为静音或低优先级，后台收到消息时不会响铃。请在系统通知设置中开启响铃。'
          : '飞鸽的通知当前未开启，后台收到消息时不会提醒。请在系统设置中允许通知。';
        Alert.alert(
          title,
          message,
          [
            { text: '暂不', style: 'cancel', onPress: finish },
            {
              text: '去设置',
              onPress: () => {
                FeigeNative.openNotificationSettings().catch(() => {});
                finish();
              },
            },
          ],
          { cancelable: true, onDismiss: finish }
        );
      })
      .catch(finish);
  });
}

function LoadingScreen({ theme }) {
  const c = theme.colors;
  return (
    <View style={[styles.loading, { backgroundColor: c.bg }]}>
      <BrandMark size={64} />
      <Text style={[styles.loadingTitle, { color: c.text }]}>飞鸽</Text>
      <Text style={[styles.loadingText, { color: c.muted }]}>正在启动…</Text>
      <ActivityIndicator color={c.jade} style={{ marginTop: 18 }} />
    </View>
  );
}

export default function App() {
  const [snapshot, setSnapshot] = useState(controller.getSnapshot());
  const [screen, setScreen] = useState('home');
  const [settingsFrom, setSettingsFrom] = useState('home');
  const [themeHint, setThemeHint] = useState(null);
  const [keyboardVisible, setKeyboardVisible] = useState(false);
  const [chatPeer, setChatPeer] = useState(null);
  const [chatMounted, setChatMounted] = useState(false);
  const chatProgress = useRef(new Animated.Value(0)).current;
  const transfersAnim = useRef(new Animated.Value(0)).current;
  const settingsAnim = useRef(new Animated.Value(0)).current;
  const backActionRef = useRef(() => false);
  const phaseRef = useRef(snapshot.phase);
  const pendingChatRef = useRef(null);
  const bgSetupRef = useRef(false);
  const systemScheme = useColorScheme();
  const { width: windowWidth } = useWindowDimensions();
  const activePeer = snapshot.activePeer;
  phaseRef.current = snapshot.phase;

  useEffect(() => {
    const unsubscribe = controller.subscribe(setSnapshot);
    controller.boot().catch(() => {});
    AsyncStorage.getItem('feige:theme-mode')
      .then((value) => {
        if (['system', 'light', 'dark'].includes(value)) setThemeHint(value);
      })
      .catch(() => {});
    return unsubscribe;
  }, []);

  useEffect(() => {
    if (snapshot.phase !== 'ready' || bgSetupRef.current) return;
    bgSetupRef.current = true;
    let cancelled = false;
    (async () => {
      if (Platform.OS === 'android' && Number(Platform.Version) >= 33) {
        try {
          const permission = PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS;
          if (permission) {
            const granted = await PermissionsAndroid.check(permission);
            if (!granted && !cancelled) {
              const result = await PermissionsAndroid.request(permission, {
                title: '开启消息通知',
                message: '允许飞鸽在后台收到新消息和文件时提醒你。',
                buttonPositive: '允许',
                buttonNegative: '暂不',
              });
              if (result === PermissionsAndroid.RESULTS.GRANTED) {
                FeigeNative.startBackgroundService().catch(() => {});
              }
            }
          }
        } catch {
          /* ignore */
        }
      }
      if (cancelled) return;
      if (Platform.OS === 'android') {
        await promptNotificationSettings().catch(() => {});
        if (cancelled) return;
      }
      try {
        const ignoring = await FeigeNative.isIgnoringBatteryOptimizations();
        if (cancelled || ignoring) return;
        const prompted = await AsyncStorage.getItem(BG_PROMPT_KEY);
        if (prompted === '1') return;
        await AsyncStorage.setItem(BG_PROMPT_KEY, '1').catch(() => {});
        Alert.alert(
          '保持后台收发',
          '允许飞鸽忽略电池优化后，锁屏和长时间待机时也能尽量保持消息接收与文件传输。',
          [
            { text: '暂不', style: 'cancel' },
            {
              text: '去设置',
              onPress: () => {
                FeigeNative.requestIgnoreBatteryOptimizations().catch(() => {});
              },
            },
          ]
        );
      } catch {
        /* ignore */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [snapshot.phase]);

  useEffect(() => {
    const openFromUrl = (url) => {
      if (!url) return;
      const prefix = 'feige://chat/';
      if (!url.startsWith(prefix)) return;
      let peerKey = '';
      try {
        peerKey = decodeURIComponent(url.slice(prefix.length).split('?')[0]);
      } catch {
        return;
      }
      if (!peerKey) return;
      if (phaseRef.current === 'ready') {
        controller.openChat(peerKey).catch(() => {});
      } else {
        pendingChatRef.current = peerKey;
      }
    };
    Linking.getInitialURL().then(openFromUrl).catch(() => {});
    const subscription = Linking.addEventListener('url', (event) => openFromUrl(event.url));
    return () => subscription.remove();
  }, []);

  useEffect(() => {
    if (snapshot.phase !== 'ready' || !pendingChatRef.current) return;
    const peerKey = pendingChatRef.current;
    pendingChatRef.current = null;
    controller.openChat(peerKey).catch(() => {});
  }, [snapshot.phase]);

  useEffect(() => {
    const value = snapshot.settings && snapshot.settings.themeMode;
    if (['system', 'light', 'dark'].includes(value)) {
      setThemeHint(value);
      AsyncStorage.setItem('feige:theme-mode', value).catch(() => {});
    }
  }, [snapshot.settings && snapshot.settings.themeMode]);

  useEffect(() => {
    const showSub = Keyboard.addListener('keyboardDidShow', () => setKeyboardVisible(true));
    const hideSub = Keyboard.addListener('keyboardDidHide', () => setKeyboardVisible(false));
    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (backActionRef.current) return backActionRef.current();
      return false;
    });
    return () => subscription.remove();
  }, []);

  useEffect(() => {
    let frame = null;
    if (activePeer) {
      chatProgress.stopAnimation();
      chatProgress.setValue(0);
      setChatPeer(activePeer);
      setChatMounted(true);
      frame = requestAnimationFrame(() => {
        Animated.timing(chatProgress, {
          toValue: 1,
          duration: 280,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }).start();
      });
    } else if (chatMounted) {
      chatProgress.stopAnimation();
      Animated.timing(chatProgress, {
        toValue: 0,
        duration: 220,
        easing: Easing.in(Easing.cubic),
        useNativeDriver: true,
      }).start(({ finished }) => {
        if (finished) {
          setChatMounted(false);
          setChatPeer(null);
        }
      });
    }
    return () => {
      if (frame != null) cancelAnimationFrame(frame);
    };
  }, [activePeer]);

  useEffect(() => {
    if (snapshot.phase === 'boot' || snapshot.phase === 'setup' || snapshot.phase === 'locked') {
      setScreen('home');
      setSettingsFrom('home');
      transfersAnim.stopAnimation();
      settingsAnim.stopAnimation();
      transfersAnim.setValue(0);
      settingsAnim.setValue(0);
      chatProgress.stopAnimation();
      chatProgress.setValue(0);
      setChatMounted(false);
      setChatPeer(null);
    }
  }, [snapshot.phase]);

  const mode = (snapshot.settings && snapshot.settings.themeMode) || themeHint || 'system';
  const theme = resolveTheme(mode, systemScheme);
  const c = theme.colors;
  const barStyle = theme.dark ? 'light-content' : 'dark-content';

  const goTab = (next) => {
    if (next !== 'home' && next !== 'transfers') return;
    if (screen === next || screen === 'settings') return;
    if (next === 'transfers') controller.refreshTransfers();
    setScreen(next);
    transfersAnim.stopAnimation();
    Animated.timing(transfersAnim, {
      toValue: next === 'transfers' ? 1 : 0,
      duration: next === 'transfers' ? 280 : 240,
      easing: next === 'transfers' ? Easing.out(Easing.cubic) : Easing.inOut(Easing.cubic),
      useNativeDriver: true,
    }).start();
  };

  const openSettings = () => {
    if (screen === 'settings') return;
    const from = screen === 'transfers' ? 'transfers' : 'home';
    setSettingsFrom(from);
    transfersAnim.stopAnimation();
    transfersAnim.setValue(from === 'transfers' ? 1 : 0);
    settingsAnim.stopAnimation();
    setScreen('settings');
    Animated.timing(settingsAnim, {
      toValue: 1,
      duration: 300,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  };

  const closeSettings = () => {
    if (screen !== 'settings') return;
    const target = settingsFrom === 'transfers' ? 'transfers' : 'home';
    setScreen(target);
    settingsAnim.stopAnimation();
    Animated.timing(settingsAnim, {
      toValue: 0,
      duration: 240,
      easing: Easing.inOut(Easing.cubic),
      useNativeDriver: true,
    }).start();
  };

  backActionRef.current = () => {
    if (snapshot.phase !== 'ready') return false;
    if (activePeer) {
      controller.closeChat();
      return true;
    }
    if (chatMounted) return true;
    if (screen === 'settings') {
      closeSettings();
      return true;
    }
    if (screen === 'transfers') {
      goTab('home');
      return true;
    }
    return false;
  };

  const slideWidth = Math.max(windowWidth, 320);
  const transfersTranslateX = transfersAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [slideWidth, 0],
  });
  const settingsTranslateX = settingsAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [slideWidth, 0],
  });
  const chatTranslateX = chatProgress.interpolate({
    inputRange: [0, 1],
    outputRange: [Math.max(windowWidth, 320), 0],
  });
  const activeTab = screen === 'settings'
    ? (settingsFrom === 'transfers' ? 'transfers' : 'home')
    : screen;
  const homeActive = screen === 'home' && !chatMounted;
  const transfersActive = screen === 'transfers' && !chatMounted;
  const settingsActive = screen === 'settings' && !chatMounted;

  let content;
  if (snapshot.phase === 'boot') {
    content = <LoadingScreen theme={theme} />;
  } else if (snapshot.phase === 'setup' || snapshot.phase === 'locked') {
    content = (
      <ScreenTransition key="lock" variant="fade">
        <LockScreen state={snapshot} controller={controller} />
      </ScreenTransition>
    );
  } else {
    content = (
      <ScreenTransition key="ready" variant="fade">
        {snapshot.warning ? (
          <TouchableOpacity
            activeOpacity={0.85}
            onPress={() => controller.dismissWarning()}
            style={[
              styles.banner,
              { backgroundColor: c.warnBannerBg, borderBottomColor: c.warnBannerBorder },
            ]}
          >
            <Icon name="shield" size={13} color={c.yellow} />
            <Text style={[styles.bannerText, { color: c.yellow }]} numberOfLines={2}>
              {snapshot.warning.message}（点击关闭）
            </Text>
          </TouchableOpacity>
        ) : null}
        {snapshot.lastError ? (
          <TouchableOpacity
            activeOpacity={0.85}
            onPress={() => controller.clearError()}
            style={[
              styles.banner,
              { backgroundColor: c.errorBannerBg, borderBottomColor: c.errorBannerBorder },
            ]}
          >
            <Icon name="close" size={13} color={c.terracotta} />
            <Text style={[styles.bannerText, { color: c.terracotta }]} numberOfLines={2}>
              {snapshot.lastError}（点击关闭）
            </Text>
          </TouchableOpacity>
        ) : null}
        <View style={styles.main}>
          <View
            style={styles.pageStack}
            pointerEvents={chatMounted ? 'none' : 'box-none'}
          >
            <View
              pointerEvents={homeActive ? 'auto' : 'none'}
              accessibilityElementsHidden={!homeActive}
              importantForAccessibility={homeActive ? 'auto' : 'no-hide-descendants'}
              style={[styles.page, { zIndex: 1 }]}
            >
              <HomeScreen
                state={snapshot}
                controller={controller}
                onOpenSettings={openSettings}
              />
            </View>
            <Animated.View
              pointerEvents={transfersActive ? 'auto' : 'none'}
              accessibilityElementsHidden={!transfersActive}
              importantForAccessibility={transfersActive ? 'auto' : 'no-hide-descendants'}
              style={[
                styles.page,
                {
                  zIndex: 2,
                  transform: [{ translateX: transfersTranslateX }],
                },
              ]}
            >
              <TransfersScreen
                state={snapshot}
                controller={controller}
                onOpenHome={() => goTab('home')}
              />
            </Animated.View>
            {!keyboardVisible ? (
              <View
                pointerEvents={screen === 'settings' ? 'none' : 'box-none'}
                accessibilityElementsHidden={screen === 'settings' || chatMounted}
                importantForAccessibility={
                  screen === 'settings' || chatMounted ? 'no-hide-descendants' : 'auto'
                }
                style={[styles.page, styles.tabBarLayer]}
              >
                <TabBar
                  active={activeTab === 'transfers' ? 'transfers' : 'home'}
                  onChange={(key) => {
                    if (key === 'settings') openSettings();
                    else if (key === 'home' || key === 'transfers') goTab(key);
                  }}
                />
              </View>
            ) : null}
            <Animated.View
              pointerEvents={settingsActive ? 'auto' : 'none'}
              accessibilityElementsHidden={!settingsActive}
              importantForAccessibility={settingsActive ? 'auto' : 'no-hide-descendants'}
              style={[
                styles.page,
                styles.settingsPage,
                {
                  transform: [{ translateX: settingsTranslateX }],
                },
              ]}
            >
              <SettingsScreen
                state={snapshot}
                controller={controller}
                onBack={closeSettings}
              />
            </Animated.View>
          </View>
          {chatMounted && chatPeer ? (
            <Animated.View
              style={[
                styles.page,
                styles.chatOverlay,
                {
                  backgroundColor: c.bg,
                  transform: [{ translateX: chatTranslateX }],
                },
              ]}
            >
              <ChatScreen state={snapshot} controller={controller} peerKey={chatPeer} />
            </Animated.View>
          ) : null}
          <VerifyModal state={snapshot} controller={controller} />
        </View>
      </ScreenTransition>
    );
  }

  return (
    <ThemeContext.Provider value={theme}>
      <View style={[styles.root, { backgroundColor: c.bg }]}>
        <StatusBar barStyle={barStyle} backgroundColor={c.bg} />
        {content}
      </View>
    </ThemeContext.Provider>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  main: { flex: 1, overflow: 'hidden' },
  pageStack: { flex: 1, overflow: 'hidden' },
  page: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  tabBarLayer: { zIndex: 5 },
  settingsPage: { zIndex: 10, elevation: 10 },
  chatOverlay: { zIndex: 20, elevation: 20 },
  loading: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  loadingTitle: {
    marginTop: 14,
    fontFamily: fonts.serif,
    fontSize: 30,
    fontWeight: '600',
    letterSpacing: 8,
    paddingLeft: 8,
  },
  loadingText: { marginTop: 10, fontSize: 12, letterSpacing: 0.6 },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderBottomWidth: 1,
  },
  bannerText: { flex: 1, fontSize: 11.5, lineHeight: 17 },
});

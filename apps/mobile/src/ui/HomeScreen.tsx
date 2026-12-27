// @ts-nocheck
import React, { useMemo, useState } from 'react';
import {
  FlatList, RefreshControl, ScrollView, StyleSheet, Text, TextInput,
  TouchableOpacity, View,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { EmptyRadarArt } from './Art';
import { Icon } from './Icon';
import { Avatar, Backdrop, GhostButton, IconButton, PrimaryButton, SealBadge } from './Ui';
import { fonts, formatTime, greetingForNow, useTheme } from './theme';

const FILTERS = [
  { key: 'all', label: '全部' },
  { key: 'online', label: '在线' },
  { key: 'unverified', label: '未认证' },
  { key: 'offline', label: '离线' },
];

function sourceLabel(state) {
  const settings = state.settings || {};
  const lan = settings.lanEnabled !== false;
  const hubEnabled = !!settings.hubEnabled;
  const hubOpen = state.hubStatus && state.hubStatus.status === 'open';
  const bits = [];
  if (lan) bits.push('局域网');
  if (hubEnabled) bits.push(hubOpen ? 'Hub' : 'Hub 连接中');
  else if (hubOpen) bits.push('Hub');
  if (!bits.length) return '正在发现';
  return `${bits.join(' + ')} · ${bits.length} 个来源`;
}

function peerMeta(peer) {
  if (!peer.online) return `离线${peer.fingerprint ? ` · ${peer.fingerprint}` : ''}`;
  const path = peer.path === 'lan' ? '局域网' : peer.path === 'direct' ? '直连' : '在线';
  if (peer.ip && peer.port) return `${path} · ${peer.ip} : ${peer.port}`;
  if (peer.fingerprint) return `${path} · ${peer.fingerprint}`;
  return path;
}

function PeerCard({ peer, index, onPress }) {
  const theme = useTheme();
  const c = theme.colors;
  const unread = Number(peer.unread) || 0;
  const verified = !!peer.verified;
  const borderColor = !verified
    ? c.terraLine
    : (peer.online && index === 0 ? c.jadeLine : c.cardBorder);
  const displayName = peer.label || peer.claimedName || '未认证设备';
  const preview = peer.lastMessage
    || (verified && peer.alias ? `本地别名：${peer.alias}` : verified ? '已认证 · 点击开始加密会话' : '未认证 · 点击开始加密会话');
  return (
    <TouchableOpacity
      activeOpacity={0.78}
      onPress={onPress}
      style={[
        styles.peerCard,
        {
          backgroundColor: c.card,
          borderColor,
          shadowColor: c.shadow,
          opacity: peer.online ? 1 : 0.66,
        },
      ]}
    >
      <Avatar
        label={displayName}
        seed={peer.key}
        size={50}
        radius={16}
        online={!!peer.online}
        dotBorderColor={theme.dark ? '#12211c' : c.cardSolid}
        style={{ marginRight: 11 }}
      />
      <View style={styles.peerBody}>
        <View style={styles.peerTop}>
          <Text style={[styles.peerName, { color: c.text }]} numberOfLines={1}>
            {displayName}
          </Text>
          <SealBadge verified={verified} style={{ marginLeft: 7 }} />
        </View>
        <Text style={[styles.peerPreview, { color: c.muted }]} numberOfLines={1}>
          {preview}
        </Text>
        <Text style={[styles.peerMeta, { color: c.faint }]} numberOfLines={1}>
          {peerMeta(peer)}
        </Text>
      </View>
      <View style={styles.peerSide}>
        <Text style={[styles.peerTime, { color: c.faint }]}>
          {peer.lastAt ? formatTime(peer.lastAt) : ''}
        </Text>
        {unread > 0 ? (
          <LinearGradient
            colors={[c.terracotta, '#c94e30']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.unreadBadge}
          >
            <Text style={styles.unreadText}>{unread > 99 ? '99+' : unread}</Text>
          </LinearGradient>
        ) : <View style={{ height: 20 }} />}
      </View>
    </TouchableOpacity>
  );
}

export function HomeScreen({ state, controller, onOpenSettings }) {
  const theme = useTheme();
  const c = theme.colors;
  const self = state.self || {};
  const peers = state.peers || [];
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('all');
  const [refreshing, setRefreshing] = useState(false);

  const counts = useMemo(() => ({
    all: peers.length,
    online: peers.filter((p) => p.online).length,
    unverified: peers.filter((p) => !p.verified).length,
    offline: peers.filter((p) => !p.online).length,
  }), [peers]);

  const filtered = useMemo(() => {
    const text = query.trim().toLowerCase();
    return peers.filter((peer) => {
      if (filter === 'online' && !peer.online) return false;
      if (filter === 'unverified' && peer.verified) return false;
      if (filter === 'offline' && peer.online) return false;
      if (!text) return true;
      const haystack = [
        peer.label, peer.claimedName, peer.alias, peer.fingerprint,
        peer.lastMessage, peer.ip, peer.key,
      ].filter(Boolean).join(' ').toLowerCase();
      return haystack.includes(text);
    });
  }, [peers, filter, query]);

  const cycleFilter = () => {
    const index = FILTERS.findIndex((item) => item.key === filter);
    setFilter(FILTERS[(index + 1) % FILTERS.length].key);
  };

  const refresh = async () => {
    setRefreshing(true);
    try {
      controller.refreshDiscovery();
    } finally {
      setTimeout(() => setRefreshing(false), 600);
    }
  };

  const header = (
    <View style={styles.top}>
      <View style={styles.headRow}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={[styles.greeting, { color: c.muted }]}>{greetingForNow()}</Text>
          <Text style={[styles.myName, { color: c.text }]} numberOfLines={1}>
            {self.nickname || '飞鸽用户'}
          </Text>
        </View>
        <View style={styles.headRight}>
          <View style={[styles.selfChip, { backgroundColor: c.iconBg, borderColor: c.iconBgBorder }]}>
            <Avatar
              label={self.nickname || '飞'}
              seed={self.id || 'self'}
              size={36}
              radius={99}
              online={self.online !== false}
              dotBorderColor={theme.dark ? '#12211c' : c.cardSolid}
            />
            <View style={{ marginLeft: 8, marginRight: 7, maxWidth: 96 }}>
              <Text style={[styles.selfChipTitle, { color: c.text2 }]}>
                {self.online === false ? '本机离线' : '本机在线'}
              </Text>
              <Text style={[styles.selfChipSub, { color: c.faint }]} numberOfLines={1}>
                {(self.addresses && self.addresses[0]) || (self.port ? `:${self.port}` : '飞鸽')}
              </Text>
            </View>
          </View>
          <IconButton icon="settings" onPress={onOpenSettings} style={{ marginLeft: 8 }} />
        </View>
      </View>

      {peers.length > 0 ? (
        <>
          <View style={styles.searchRow}>
            <View style={[styles.searchBox, { backgroundColor: c.searchBg, borderColor: c.cardBorder }]}>
              <Icon name="search" size={16} color={c.muted} />
              <TextInput
                style={[styles.searchInput, { color: c.text }]}
                value={query}
                onChangeText={setQuery}
                placeholder="搜索联系人、指纹或 IP"
                placeholderTextColor={c.searchPlaceholder}
                selectionColor={c.jade}
                autoCapitalize="none"
                autoCorrect={false}
              />
            </View>
            <TouchableOpacity
              activeOpacity={0.8}
              onPress={cycleFilter}
              style={[styles.filterBtn, { backgroundColor: c.searchBg, borderColor: c.cardBorder }]}
            >
              <Icon name="sliders" size={17} color={c.text2} />
            </TouchableOpacity>
          </View>

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.chipsRow}
          >
            {FILTERS.map((item) => {
              const active = filter === item.key;
              const dotColor = item.key === 'online' ? c.jade
                : item.key === 'unverified' ? c.terracotta
                  : item.key === 'offline' ? c.faint : null;
              const chipContent = (
                <>
                  {dotColor ? <View style={[styles.chipDot, { backgroundColor: dotColor }]} /> : null}
                  <Text style={{
                    fontSize: 11,
                    fontWeight: active ? '700' : '500',
                    color: active ? c.chipActiveText : c.chipText,
                    fontFamily: fonts.sans,
                  }}
                  >
                    {item.label} {counts[item.key]}
                  </Text>
                </>
              );
              if (active) {
                return (
                  <LinearGradient
                    key={item.key}
                    colors={c.chipActiveColors}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                    style={[styles.chip, { borderColor: c.jadeLine }]}
                  >
                    {chipContent}
                  </LinearGradient>
                );
              }
              return (
                <TouchableOpacity
                  key={item.key}
                  activeOpacity={0.8}
                  onPress={() => setFilter(item.key)}
                  style={[styles.chip, { backgroundColor: c.chipBg, borderColor: c.chipBorder }]}
                >
                  {chipContent}
                </TouchableOpacity>
              );
            })}
          </ScrollView>

          <View style={styles.sectionRow}>
            <View style={styles.sectionTitleWrap}>
              <View style={[styles.radarDot, { borderColor: c.jadeLine }]}>
                <View style={[styles.radarDotCore, { backgroundColor: c.jade }]} />
              </View>
              <Text style={[styles.sectionTitle, { color: c.text }]}>正在附近</Text>
            </View>
            <Text style={[styles.sectionSide, { color: c.faint }]} numberOfLines={1}>
              {sourceLabel(state)}
            </Text>
          </View>
        </>
      ) : null}
    </View>
  );

  const empty = peers.length === 0 ? (
    <View style={styles.emptyWrap}>
      <EmptyRadarArt theme={theme} width={250} height={214} />
      <Text style={[styles.emptyTitle, { color: c.text }]}>正在寻找同一网络的同事</Text>
      <Text style={[styles.emptyDesc, { color: c.muted }]}>
        确保双方连接同一 Wi-Fi，并在设置中启用局域网发现；也可以配置 Hub 进行跨网段发现。
      </Text>
      <View style={styles.sourceRow}>
        <View style={[styles.sourceChip, { backgroundColor: c.card, borderColor: c.cardBorder }]}>
          <View style={[styles.sourceDot, { backgroundColor: c.jade }]} />
          <Text style={[styles.sourceChipText, { color: c.muted }]}>
            {(state.settings && state.settings.lanEnabled === false) ? '局域网已关闭' : '局域网发现中'}
          </Text>
        </View>
        <View style={[styles.sourceChip, { backgroundColor: c.card, borderColor: c.cardBorder }]}>
          <View style={[styles.sourceDot, { backgroundColor: c.teal }]} />
          <Text style={[styles.sourceChipText, { color: c.muted }]}>
            {state.hubStatus && state.hubStatus.status === 'open'
              ? 'Hub 已连接'
              : (state.settings && state.settings.hubEnabled ? 'Hub 连接中' : 'Hub 未配置')}
          </Text>
        </View>
      </View>
      <View style={styles.emptyActions}>
        <PrimaryButton
          label="刷新发现"
          icon="refresh"
          onPress={refresh}
          style={{ flex: 1.3 }}
        />
        <GhostButton
          label="配置 Hub"
          icon="sliders"
          onPress={onOpenSettings}
          style={{ flex: 1, marginLeft: 9 }}
        />
      </View>
      <View style={[styles.emptyTip, { backgroundColor: c.card, borderColor: c.cardBorder }]}>
        <Icon name="shield" size={13} color={c.jade} />
        <Text style={[styles.emptyTipText, { color: c.muted }]}>
          同一局域网会自动出现在这里，无需输入 IP
        </Text>
      </View>
      <Text style={[styles.emptyNote, { color: c.faint }]}>
        无需账号 · 不经过云端 · 端到端加密
      </Text>
    </View>
  ) : (
    <View style={styles.noMatch}>
      <Icon name="search" size={22} color={c.faint} />
      <Text style={[styles.noMatchTitle, { color: c.text }]}>没有找到匹配的联系人</Text>
      <Text style={[styles.noMatchText, { color: c.muted }]}>试试更换关键词，或清除当前筛选。</Text>
      <GhostButton
        label="清除筛选"
        onPress={() => { setQuery(''); setFilter('all'); }}
        style={{ marginTop: 12, minWidth: 120 }}
      />
    </View>
  );

  return (
    <Backdrop>
      <FlatList
        data={filtered}
        keyExtractor={(item) => item.key}
        renderItem={({ item, index }) => (
          <PeerCard peer={item} index={index} onPress={() => controller.openChat(item.key)} />
        )}
        ListHeaderComponent={header}
        ListEmptyComponent={empty}
        contentContainerStyle={[
          styles.listContent,
          filtered.length === 0 ? { flexGrow: 1 } : null,
        ]}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        refreshControl={(
          <RefreshControl
            refreshing={refreshing}
            onRefresh={refresh}
            tintColor={c.jade}
            colors={[c.jade]}
          />
        )}
      />
    </Backdrop>
  );
}

const styles = StyleSheet.create({
  listContent: { paddingBottom: 110, paddingHorizontal: 16 },
  top: { paddingTop: 6 },
  headRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 58,
  },
  greeting: { fontSize: 11, letterSpacing: 0.5, marginBottom: 2 },
  myName: {
    fontFamily: fonts.serif,
    fontSize: 24,
    fontWeight: '600',
    letterSpacing: 0.3,
  },
  headRight: { flexDirection: 'row', alignItems: 'center' },
  selfChip: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 99,
    paddingLeft: 4,
    paddingRight: 4,
    paddingVertical: 4,
  },
  selfChipTitle: { fontSize: 11, fontWeight: '600' },
  selfChipSub: { fontSize: 8.5, marginTop: 1, fontFamily: fonts.mono },
  searchRow: { flexDirection: 'row', gap: 8, marginTop: 13 },
  searchBox: {
    flex: 1,
    height: 46,
    borderRadius: 15,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    gap: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 13,
    paddingVertical: 0,
    fontFamily: fonts.sans,
  },
  filterBtn: {
    width: 46,
    height: 46,
    borderRadius: 15,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipsRow: { gap: 7, paddingTop: 12, paddingBottom: 2 },
  chip: {
    height: 30,
    borderRadius: 99,
    borderWidth: 1,
    paddingHorizontal: 11,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
  },
  chipDot: { width: 5, height: 5, borderRadius: 99 },
  sectionRow: {
    marginTop: 17,
    marginBottom: 9,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sectionTitleWrap: { flexDirection: 'row', alignItems: 'center' },
  radarDot: {
    width: 20,
    height: 20,
    borderRadius: 99,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 7,
  },
  radarDotCore: { width: 6, height: 6, borderRadius: 99 },
  sectionTitle: {
    fontFamily: fonts.serif,
    fontSize: 14,
    fontWeight: '600',
    letterSpacing: 0.8,
  },
  sectionSide: { fontSize: 10, marginLeft: 8, flexShrink: 1 },
  peerCard: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 19,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 12,
    marginBottom: 9,
    shadowOpacity: 0.18,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
    elevation: 2,
  },
  peerBody: { flex: 1, minWidth: 0 },
  peerTop: { flexDirection: 'row', alignItems: 'center' },
  peerName: {
    fontFamily: fonts.serif,
    fontSize: 15,
    fontWeight: '600',
    letterSpacing: 0.2,
    flexShrink: 1,
  },
  peerPreview: { marginTop: 5, fontSize: 12, lineHeight: 17 },
  peerMeta: { marginTop: 4, fontSize: 9.5, letterSpacing: 0.2 },
  peerSide: { alignItems: 'flex-end', marginLeft: 8, justifyContent: 'space-between', minHeight: 58 },
  peerTime: { fontSize: 9.5, fontFamily: fonts.mono },
  unreadBadge: {
    minWidth: 22,
    height: 22,
    borderRadius: 99,
    paddingHorizontal: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  unreadText: { color: '#fff7ec', fontSize: 10, fontWeight: '700' },
  emptyWrap: {
    flex: 1,
    alignItems: 'center',
    paddingTop: 8,
    paddingHorizontal: 10,
    paddingBottom: 20,
  },
  emptyTitle: {
    fontFamily: fonts.serif,
    fontSize: 21,
    fontWeight: '600',
    letterSpacing: 1,
    textAlign: 'center',
    marginTop: 2,
  },
  emptyDesc: {
    marginTop: 10,
    fontSize: 12,
    lineHeight: 20,
    textAlign: 'center',
    maxWidth: 310,
  },
  sourceRow: { flexDirection: 'row', gap: 8, marginTop: 14 },
  sourceChip: {
    height: 28,
    borderRadius: 99,
    borderWidth: 1,
    paddingHorizontal: 11,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  sourceDot: { width: 5, height: 5, borderRadius: 99 },
  sourceChipText: { fontSize: 10 },
  emptyActions: { flexDirection: 'row', width: '100%', marginTop: 18 },
  emptyTip: {
    marginTop: 13,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 9,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  emptyTipText: { fontSize: 10 },
  emptyNote: { marginTop: 13, fontSize: 9.5, letterSpacing: 0.4 },
  noMatch: { alignItems: 'center', paddingTop: 46, paddingBottom: 30 },
  noMatchTitle: {
    marginTop: 12,
    fontFamily: fonts.serif,
    fontSize: 17,
    fontWeight: '600',
  },
  noMatchText: { marginTop: 6, fontSize: 12 },
});

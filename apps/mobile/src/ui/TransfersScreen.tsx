// @ts-nocheck
import React, { useEffect, useMemo, useState } from 'react';
import {
  RefreshControl, ScrollView, StyleSheet, Text, TouchableOpacity, View,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Icon } from './Icon';
import { Backdrop, GhostButton, IconButton } from './Ui';
import { fonts, formatBytes, formatSpeed, formatTime, statusText, useTheme } from './theme';

function isActiveStatus(status) {
  return status === 'waiting' || status === 'active' || status === 'pending';
}

function directionLabel(transfer) {
  return transfer.direction === 'in' ? '来自' : '发送给';
}

function transferKindLabel(transfer) {
  if (transfer.image) return '图片';
  const count = Number(transfer.totalFiles) || 0;
  if (transfer.isFolder) return `${count || 1} 个文件`;
  return count > 1 ? `${count} 个文件` : '文件';
}

function ActiveCard({ transfer, onOpenChat, onCancel, onDecline, isOffer }) {
  const theme = useTheme();
  const c = theme.colors;
  const total = Number(transfer.totalBytes) || 0;
  const done = Math.max(0, Number(transfer.doneBytes) || 0);
  const ratio = total > 0 ? Math.max(0, Math.min(1, done / total)) : 0;
  const percent = Math.round(ratio * 100);
  const active = transfer.status === 'active';
  const waiting = transfer.status === 'waiting' || transfer.status === 'pending';
  const jade = !!transfer.image;
  const speed = Number(transfer.speed) || 0;
  const remaining = active && speed > 0 && total > done ? Math.ceil((total - done) / speed) : null;
  const statusLabel = waiting
    ? '等待接收'
    : (transfer.direction === 'in' ? '接收中' : statusText(transfer.status));
  const meta = [
    `${directionLabel(transfer)} ${transfer.peerName || '联系人'}`,
    transferKindLabel(transfer),
    formatBytes(total),
  ].join(' · ');

  return (
    <View
      style={[
        styles.activeCard,
        {
          backgroundColor: c.card,
          borderColor: c.cardBorder,
          shadowColor: c.shadow,
        },
      ]}
    >
      <TouchableOpacity activeOpacity={0.78} onPress={onOpenChat} style={styles.activeHead}>
        <LinearGradient
          colors={jade ? c.gradient : c.progressWarm}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.fileTile}
        >
          <Icon name={jade ? 'image' : 'file'} size={19} color={jade ? c.accentText : '#fff7ec'} />
        </LinearGradient>
        <View style={styles.activeMain}>
          <Text style={[styles.activeName, { color: c.text }]} numberOfLines={1}>
            {transfer.rootName || '未命名文件'}
          </Text>
          <Text style={[styles.activeMeta, { color: c.muted }]} numberOfLines={1}>
            {meta}
          </Text>
        </View>
        <Text style={[styles.activePct, { color: c.jade }]}>{percent}%</Text>
      </TouchableOpacity>

      <View style={[styles.progressTrack, { backgroundColor: c.track }]}>
        <LinearGradient
          colors={c.progressJade}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0 }}
          style={[styles.progressFill, { width: `${Math.max(percent, active ? 2 : 0)}%` }]}
        />
      </View>

      <View style={styles.activeFoot}>
        <Text style={[styles.footText, { color: c.faint }]} numberOfLines={1}>
          {statusLabel} · <Text style={{ color: c.text2, fontWeight: '600' }}>
            {formatBytes(done)} / {formatBytes(total)}
          </Text>
        </Text>
        {waiting && isOffer ? (
          <TouchableOpacity onPress={onDecline} hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}>
            <Text style={[styles.footAction, { color: c.terracotta }]}>拒绝</Text>
          </TouchableOpacity>
        ) : waiting ? (
          <TouchableOpacity onPress={onCancel} hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}>
            <Text style={[styles.footAction, { color: c.terracotta }]}>取消</Text>
          </TouchableOpacity>
        ) : (
          <View style={styles.footRight}>
            <Text style={[styles.footText, { color: c.faint }]} numberOfLines={1}>
              {speed > 0
                ? `${formatSpeed(speed)}${remaining != null ? ` · 剩余 ${remaining} 秒` : ''}`
                : '正在计算速度'}
            </Text>
            <TouchableOpacity onPress={onCancel} hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}>
              <Text style={[styles.footAction, { color: c.terracotta }]}>取消</Text>
            </TouchableOpacity>
          </View>
        )}
      </View>
      {transfer.error ? (
        <Text style={[styles.errorLine, { color: c.terracotta }]} numberOfLines={2}>
          {transfer.error}
        </Text>
      ) : null}
    </View>
  );
}

function RecentRow({ transfer, onPress }) {
  const theme = useTheme();
  const c = theme.colors;
  const done = transfer.status === 'done';
  const meta = [
    `${directionLabel(transfer)} ${transfer.peerName || '联系人'}`,
    transferKindLabel(transfer),
    formatBytes(transfer.totalBytes || 0),
  ].join(' · ');
  return (
    <TouchableOpacity
      activeOpacity={0.75}
      onPress={onPress}
      style={[styles.recentRow, { backgroundColor: c.card, borderColor: c.cardBorder }]}
    >
      <View style={[
        styles.recentIcon,
        {
          backgroundColor: done ? c.jadeSoft : c.terraSoft,
          borderColor: done ? c.jadeLine : c.terraLine,
        },
      ]}
      >
        <Icon
          name={transfer.image ? 'image' : 'file'}
          size={15}
          color={done ? c.jade : c.terracotta}
        />
      </View>
      <View style={styles.recentMain}>
        <Text style={[styles.recentName, { color: c.text }]} numberOfLines={1}>
          {transfer.rootName || '未命名文件'}
        </Text>
        <Text style={[styles.recentMeta, { color: c.muted }]} numberOfLines={1}>
          {meta}{!done ? ` · ${statusText(transfer.status)}` : ''}
        </Text>
      </View>
      <Text style={[styles.recentTime, { color: c.faint }]}>
        {formatTime(transfer.updatedAt || transfer.createdAt)}
      </Text>
      <View style={[
        styles.checkDot,
        {
          backgroundColor: done ? c.jadeSoft : c.terraSoft,
          borderColor: done ? c.jadeLine : c.terraLine,
        },
      ]}
      >
        <Icon name={done ? 'check' : 'close'} size={11} color={done ? c.jade : c.terracotta} strokeWidth={2.2} />
      </View>
    </TouchableOpacity>
  );
}

export function TransfersScreen({ state, controller, onOpenHome }) {
  const theme = useTheme();
  const c = theme.colors;
  const [refreshing, setRefreshing] = useState(false);
  const transfers = state.transfers || [];
  const offers = state.offers || [];

  useEffect(() => {
    controller.refreshTransfers();
  }, [controller]);

  const { active, recent } = useMemo(() => {
    const activeList = [];
    const seen = new Set();
    for (const offer of offers) {
      if (!offer || !offer.id || seen.has(offer.id)) continue;
      const existing = transfers.find((item) => item.id === offer.id);
      if (existing && isActiveStatus(existing.status)) continue;
      if (existing && !isActiveStatus(existing.status)) continue;
      seen.add(offer.id);
      activeList.push({
        ...offer,
        direction: 'in',
        status: 'pending',
        doneBytes: 0,
        totalBytes: offer.totalBytes || 0,
        createdAt: offer.at || offer.createdAt || Date.now(),
        updatedAt: offer.at || offer.createdAt || Date.now(),
        _offer: true,
      });
    }
    for (const transfer of transfers) {
      if (isActiveStatus(transfer.status)) {
        if (!seen.has(transfer.id)) {
          seen.add(transfer.id);
          activeList.push(transfer);
        }
      }
    }
    activeList.sort((a, b) => (b.updatedAt || b.createdAt || 0) - (a.updatedAt || a.createdAt || 0));
    const recentList = transfers
      .filter((item) => !isActiveStatus(item.status))
      .sort((a, b) => (b.updatedAt || b.createdAt || 0) - (a.updatedAt || a.createdAt || 0));
    return { active: activeList, recent: recentList };
  }, [transfers, offers]);

  const refresh = () => {
    setRefreshing(true);
    controller.refreshTransfers();
    setTimeout(() => setRefreshing(false), 450);
  };

  const openChat = (peerKey) => {
    if (peerKey) controller.openChat(peerKey);
  };

  const empty = active.length === 0 && recent.length === 0;

  return (
    <Backdrop>
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        refreshControl={(
          <RefreshControl
            refreshing={refreshing}
            onRefresh={refresh}
            tintColor={c.jade}
            colors={[c.jade]}
          />
        )}
      >
        <View style={styles.pageHead}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={[styles.kicker, { color: c.terracotta }]}>TRANSFER CENTER</Text>
            <Text style={[styles.pageTitle, { color: c.text }]}>传输中心</Text>
            <Text style={[styles.pageSub, { color: c.muted }]}>
              {active.length} 个进行中 · {recent.length} 个最近记录
            </Text>
          </View>
          <IconButton icon="sliders" onPress={refresh} />
        </View>

        {empty ? (
          <View style={styles.emptyWrap}>
            <View style={[
              styles.emptyIconBox,
              { backgroundColor: c.card, borderColor: c.cardBorder },
            ]}
            >
              <Icon name="transfer" size={32} color={c.jade} />
            </View>
            <Text style={[styles.emptyTitle, { color: c.text }]}>还没有传输记录</Text>
            <Text style={[styles.emptyDesc, { color: c.muted }]}>
              在聊天中发送图片或文件，传输进度与最近记录会显示在这里。
            </Text>
            <GhostButton
              label="回到消息"
              icon="message"
              onPress={onOpenHome}
              style={{ marginTop: 16, minWidth: 150 }}
            />
          </View>
        ) : (
          <>
            <View style={styles.sectionHead}>
              <View style={styles.sectionTitleWrap}>
                <View style={[styles.sectionDot, { backgroundColor: c.terracotta }]} />
                <Text style={[styles.sectionTitle, { color: c.text }]}>进行中</Text>
              </View>
              <TouchableOpacity onPress={refresh} hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}>
                <Text style={[styles.sectionLink, { color: c.muted }]}>刷新</Text>
              </TouchableOpacity>
            </View>
            {active.length === 0 ? (
              <View style={[styles.idleCard, { backgroundColor: c.card, borderColor: c.cardBorder }]}>
                <Icon name="check" size={14} color={c.jade} />
                <Text style={[styles.idleText, { color: c.muted }]}>当前没有进行中的传输</Text>
              </View>
            ) : (
              <View style={styles.list}>
                {active.map((item) => (
                  <ActiveCard
                    key={item.id}
                    transfer={item}
                    isOffer={!!item._offer}
                    onOpenChat={() => openChat(item.peerKey)}
                    onCancel={() => controller.cancelTransfer(item.id)}
                    onDecline={() => controller.declineOffer(item.id)}
                  />
                ))}
              </View>
            )}

            <View style={styles.sectionHead}>
              <View style={styles.sectionTitleWrap}>
                <View style={[styles.sectionDot, { backgroundColor: c.jade }]} />
                <Text style={[styles.sectionTitle, { color: c.text }]}>最近完成</Text>
              </View>
              <Text style={[styles.sectionLink, { color: c.faint }]}>
                {recent.length ? `${recent.length} 项` : '暂无'}
              </Text>
            </View>
            {recent.length === 0 ? (
              <View style={[styles.idleCard, { backgroundColor: c.card, borderColor: c.cardBorder }]}>
                <Icon name="file" size={14} color={c.faint} />
                <Text style={[styles.idleText, { color: c.muted }]}>完成的传输会出现在这里</Text>
              </View>
            ) : (
              <View style={styles.recentList}>
                {recent.map((item) => (
                  <RecentRow
                    key={item.id}
                    transfer={item}
                    onPress={() => openChat(item.peerKey)}
                  />
                ))}
              </View>
            )}
          </>
        )}
      </ScrollView>
    </Backdrop>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 16, paddingTop: 6, paddingBottom: 112, flexGrow: 1 },
  pageHead: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    paddingHorizontal: 2,
    paddingTop: 2,
  },
  kicker: {
    fontSize: 9,
    fontWeight: '700',
    letterSpacing: 1.8,
  },
  pageTitle: {
    marginTop: 5,
    fontFamily: fonts.serif,
    fontSize: 25,
    fontWeight: '600',
    letterSpacing: 1.4,
  },
  pageSub: { marginTop: 5, fontSize: 11 },
  sectionHead: {
    marginTop: 17,
    marginBottom: 9,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 2,
  },
  sectionTitleWrap: { flexDirection: 'row', alignItems: 'center' },
  sectionDot: { width: 5, height: 5, borderRadius: 99, marginRight: 7 },
  sectionTitle: {
    fontFamily: fonts.serif,
    fontSize: 15,
    fontWeight: '600',
    letterSpacing: 0.7,
  },
  sectionLink: { fontSize: 10.5 },
  list: { gap: 9 },
  activeCard: {
    borderRadius: 19,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 12,
    shadowOpacity: 0.18,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
    elevation: 2,
  },
  activeHead: { flexDirection: 'row', alignItems: 'center' },
  fileTile: {
    width: 40,
    height: 40,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  activeMain: { flex: 1, minWidth: 0 },
  activeName: {
    fontFamily: fonts.serif,
    fontSize: 14.5,
    fontWeight: '600',
  },
  activeMeta: { marginTop: 4, fontSize: 10 },
  activePct: {
    marginLeft: 8,
    fontFamily: fonts.mono,
    fontSize: 11.5,
    fontWeight: '700',
  },
  progressTrack: {
    marginTop: 11,
    height: 5,
    borderRadius: 99,
    overflow: 'hidden',
  },
  progressFill: { height: '100%', borderRadius: 99, minWidth: 3 },
  activeFoot: {
    marginTop: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  footRight: { flexDirection: 'row', alignItems: 'center', gap: 9, flexShrink: 1, marginLeft: 8 },
  footText: { fontSize: 9.5, flexShrink: 1 },
  footAction: { fontSize: 10, fontWeight: '600' },
  errorLine: { fontSize: 10, marginTop: 6 },
  idleCard: {
    borderRadius: 15,
    borderWidth: 1,
    borderStyle: 'dashed',
    paddingVertical: 16,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
  },
  idleText: { fontSize: 11.5 },
  recentList: { gap: 7 },
  recentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 15,
    paddingHorizontal: 10,
    paddingVertical: 9,
  },
  recentIcon: {
    width: 32,
    height: 32,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  recentMain: { flex: 1, minWidth: 0 },
  recentName: {
    fontFamily: fonts.serif,
    fontSize: 12.5,
    fontWeight: '600',
  },
  recentMeta: { marginTop: 2.5, fontSize: 9.5 },
  recentTime: { fontSize: 9, fontFamily: fonts.mono, marginLeft: 8 },
  checkDot: {
    width: 20,
    height: 20,
    borderRadius: 99,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 8,
  },
  emptyWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 26,
    paddingTop: 40,
    paddingBottom: 60,
  },
  emptyIconBox: {
    width: 82,
    height: 82,
    borderRadius: 26,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyTitle: {
    marginTop: 18,
    fontFamily: fonts.serif,
    fontSize: 21,
    fontWeight: '600',
    letterSpacing: 1,
  },
  emptyDesc: {
    marginTop: 9,
    fontSize: 12,
    lineHeight: 20,
    textAlign: 'center',
    maxWidth: 300,
  },
});

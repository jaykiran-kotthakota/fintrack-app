import React, { useEffect, useState, useMemo } from 'react';
import { View, Text, StyleSheet, ScrollView, RefreshControl, Pressable } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../theme/ThemeContext';
import { fonts } from '../theme/fonts';
import { auth, flushPendingWrites } from '../services/firebase';
import { useDialog } from '../components/Dialog';
import { describeError } from '../utils/errors';
import { useNetworkStatus } from '../services/networkMonitor';
import { useTransactions } from '../services/useTransactions';
import { SmsRefreshButton } from '../components/SmsRefresh';
import { spendingTotals } from '../utils/money';
import { Card, Chip, TxRow } from '../components/ui';
import { DashboardSkeleton } from '../components/Skeleton';
import {
  monthKey, monthName, formatINR, splitINR, dayLabel, initials, categoryBreakdown, categoryPhrase,
} from '../utils/format';

export default function DashboardScreen({ navigation }) {
  const { colors } = useTheme();
  const { isOnline } = useNetworkStatus();
  const { transactions, pendingCount, syncStatus, refreshing, loaded, reload, pullRefresh } = useTransactions(navigation);
  const { confirm } = useDialog();
  const [selectedMonth, setSelectedMonth] = useState(null);
  const user = auth.currentUser;

  // All months that actually have data, newest first
  const availableMonths = useMemo(() => {
    const keys = new Set(transactions.map((t) => monthKey(t.date)));
    return Array.from(keys).sort().reverse();
  }, [transactions]);

  // Default to the most recent month with data once transactions load
  useEffect(() => {
    if (!selectedMonth && availableMonths.length > 0) {
      setSelectedMonth(availableMonths[0]);
    }
  }, [availableMonths]);

  const monthTx = useMemo(
    () => transactions.filter((t) => monthKey(t.date) === selectedMonth).sort((a, b) => b.date - a.date),
    [transactions, selectedMonth]
  );

  const { income: received } = useMemo(() => spendingTotals(monthTx), [monthTx]);
  const { total: spent, items: breakdown } = useMemo(() => categoryBreakdown(monthTx), [monthTx]);
  const [whole, frac] = splitINR(spent);

  // Top two categories get their own colour, the rest collapse into "Other"
  const segments = useMemo(() => {
    const top = breakdown.slice(0, 2).map((c, i) => ({ ...c, color: i === 0 ? colors.primary : colors.accent }));
    const restPct = breakdown.slice(2).reduce((s, c) => s + c.pct, 0);
    if (restPct > 0) top.push({ name: 'Other', pct: restPct, color: colors.barOther });
    return top;
  }, [breakdown, colors]);

  const isCurrentMonth = selectedMonth === monthKey(Date.now());
  const top = breakdown[0];

  return (
    <SafeAreaView edges={['top']} style={[styles.container, { backgroundColor: colors.bg }]}>
      <ScrollView
        contentContainerStyle={styles.scroll}
        refreshControl={<RefreshControl refreshing={refreshing && loaded} onRefresh={pullRefresh || reload} tintColor={colors.primary} />}
      >
        <View style={styles.header}>
          <Pressable style={[styles.avatar, { backgroundColor: colors.ink }]} onPress={() => navigation.navigate('Profile')}>
            <Text style={[styles.avatarText, { color: colors.onInk }]}>{initials(user?.displayName || user?.email || 'U')}</Text>
          </Pressable>
          <View style={styles.headerRight}>
            {!isOnline && <StatusPill icon="cloud-offline-outline" label="Cached" />}
            {pendingCount > 0 && (syncStatus?.lastError ? (
              <StatusPill
                icon="alert-circle-outline"
                danger
                label={`${pendingCount} not synced — tap for details`}
                onPress={async () => {
                  const retry = await confirm({
                    title: 'Transactions not synced',
                    message: describeError(syncStatus.lastError, 'Syncing transactions'),
                    confirmLabel: 'Retry now',
                    cancelLabel: 'Close',
                  });
                  if (retry) { await flushPendingWrites(); reload(); }
                }}
              />
            ) : <StatusPill icon="time-outline" label={`${pendingCount} waiting to sync`} />)}
            <SmsRefreshButton onDone={reload} auto />
            <Pressable
              style={[styles.bell, { borderColor: colors.border, backgroundColor: colors.surface }]}
              onPress={() => navigation.navigate('Notifications')}
            >
              <Ionicons name="notifications-outline" size={22} color={colors.text} />
            </Pressable>
          </View>
        </View>

        {!loaded ? (
          <View style={styles.gutter}>
            <DashboardSkeleton />
          </View>
        ) : (
          <>
            {availableMonths.length > 0 && (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.monthRow} contentContainerStyle={styles.gutter}>
                {availableMonths.map((key) => (
                  <Chip key={key} label={monthName(key)} active={key === selectedMonth} onPress={() => setSelectedMonth(key)} />
                ))}
              </ScrollView>
            )}

            <View style={styles.gutter}>
              <Text style={[styles.heroLabel, { color: colors.textMuted }]}>
                {isCurrentMonth || !selectedMonth ? 'Spent this month' : `Spent in ${monthName(selectedMonth)}`}
              </Text>
              <Text style={[styles.heroAmount, { color: colors.text }]} numberOfLines={1} adjustsFontSizeToFit>
                {whole}<Text style={[styles.heroFrac, { color: colors.textMuted }]}>{frac}</Text>
              </Text>

              {top && (
                <Text style={[styles.summary, { color: colors.text }]}>
                  {received > 0 ? (
                    <>
                      You received <Text style={[styles.received, { color: colors.primary, textDecorationColor: colors.primary }]}>{formatINR(received)}</Text>
                      {spent > received ? ' and spent most of it' : ' and spent the most'} on {categoryPhrase(top.name)}.
                    </>
                  ) : (
                    <>Most of it went on {categoryPhrase(top.name)}.</>
                  )}
                </Text>
              )}

              {segments.length > 0 && (
                <Card style={styles.whereCard}>
                  <View style={styles.rowBetween}>
                    <Text style={[styles.cardTitle, { color: colors.text }]}>Where it went</Text>
                    <Pressable onPress={() => navigation.navigate('Money', { segment: 'insights', month: selectedMonth })}>
                      <Text style={[styles.link, { color: colors.primary }]}>Insights</Text>
                    </Pressable>
                  </View>
                  <View style={styles.stackBar}>
                    {segments.map((s) => (
                      <View key={s.name} style={{ flex: s.pct, backgroundColor: s.color, borderRadius: 6 }} />
                    ))}
                  </View>
                  <View style={styles.legend}>
                    {segments.map((s) => (
                      <View key={s.name} style={styles.legendItem}>
                        <View style={[styles.dot, { backgroundColor: s.color }]} />
                        <Text style={[styles.legendText, { color: colors.text }]}>
                          {s.name === 'Other' ? 'Other' : `${s.name} ${Math.round(s.pct * 100)}%`}
                        </Text>
                      </View>
                    ))}
                  </View>
                </Card>
              )}

              <View style={[styles.rowBetween, { marginTop: 32 }]}>
                <Text style={[styles.sectionTitle, { color: colors.text }]}>Recent</Text>
                <Pressable onPress={() => navigation.navigate('Transactions')}>
                  <Text style={[styles.link, { color: colors.primary }]}>See all</Text>
                </Pressable>
              </View>
              {monthTx.slice(0, 5).map((t, i, arr) => (
                <TxRow
                  key={t.id}
                  tx={t}
                  meta={`${t.category} · ${dayLabel(t.date)}${t.notes ? ` · ${t.notes}` : ''}`}
                  last={i === arr.length - 1}
                  onPress={() => navigation.navigate('TransactionDetails', { transaction: t })}
                />
              ))}
              {monthTx.length === 0 && (
                <Text style={[styles.empty, { color: colors.textMuted }]}>
                  Nothing here yet. Tap + to add a transaction, or scan your SMS from Profile.
                </Text>
              )}
            </View>
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

function StatusPill({ icon, label, danger, onPress }) {
  const { colors } = useTheme();
  const tint = danger ? colors.danger : colors.textMuted;
  return (
    <Pressable onPress={onPress} disabled={!onPress} accessibilityRole={onPress ? 'button' : undefined} style={[styles.pill, { borderColor: danger ? colors.danger : colors.border }]}>
      <Ionicons name={icon} size={12} color={tint} />
      <Text style={[styles.pillText, { color: tint }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scroll: { paddingTop: 16, paddingBottom: 32, maxWidth: 720, width: '100%', alignSelf: 'center' },
  gutter: { paddingHorizontal: 24 },
  header: { paddingHorizontal: 24, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 },
  avatar: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  avatarText: { fontFamily: fonts.serif, fontSize: 18 },
  headerRight: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  bell: { width: 44, height: 44, borderRadius: 22, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 4, borderWidth: 1, borderRadius: 20, paddingVertical: 4, paddingHorizontal: 10 },
  pillText: { fontFamily: fonts.sansMedium, fontSize: 11 },
  monthRow: { marginBottom: 24, flexGrow: 0 },
  heroLabel: { fontFamily: fonts.sans, fontSize: 15, marginBottom: 2 },
  heroAmount: { fontFamily: fonts.serif, fontSize: 60, letterSpacing: -1.5 },
  heroFrac: { fontFamily: fonts.serif, fontSize: 30, letterSpacing: 0 },
  summary: { fontFamily: fonts.serif, fontSize: 20, lineHeight: 28, marginTop: 12 },
  received: { textDecorationLine: 'underline' },
  whereCard: { marginTop: 24 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  cardTitle: { fontFamily: fonts.sansSemi, fontSize: 16 },
  link: { fontFamily: fonts.sansMedium, fontSize: 14 },
  stackBar: { flexDirection: 'row', height: 12, gap: 2, marginTop: 18, marginBottom: 16 },
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: 16 },
  legendItem: { flexDirection: 'row', alignItems: 'center' },
  dot: { width: 8, height: 8, borderRadius: 4, marginRight: 6 },
  legendText: { fontFamily: fonts.sans, fontSize: 13 },
  sectionTitle: { fontFamily: fonts.serif, fontSize: 26 },
  empty: { fontFamily: fonts.sans, fontSize: 14, lineHeight: 20, marginTop: 16 },
});

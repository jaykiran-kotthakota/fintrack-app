import React, { useEffect, useState, useMemo } from 'react';
import { View, Text, StyleSheet, ScrollView, Pressable } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../theme/ThemeContext';
import { fonts } from '../theme/fonts';
import { useTransactions } from '../services/useTransactions';
import { formatINR, categoryBreakdown, dayLabel } from '../utils/format';

export default function NotificationsScreen({ navigation }) {
  const { colors } = useTheme();
  const { transactions } = useTransactions(navigation);

  // Build notification-like items from recent transaction data
  const notifications = useMemo(() => {
    const items = [];
    const now = Date.now();
    const dayMs = 86400000;

    // Recent large transactions (above average)
    const debits = transactions.filter((t) => t.type === 'debit');
    const avg = debits.length ? debits.reduce((s, t) => s + t.amount, 0) / debits.length : 0;
    const recentBig = debits
      .filter((t) => t.amount > avg * 2 && now - t.date < 7 * dayMs)
      .slice(0, 3);

    recentBig.forEach((t) => {
      items.push({
        id: `big_${t.id}`,
        icon: 'alert-circle-outline',
        iconColor: colors.danger,
        title: 'Large payment detected',
        body: `${formatINR(t.amount)} to ${t.merchant || t.category} — ${dayLabel(t.date).toLowerCase()}.`,
        time: t.date,
      });
    });

    // Weekly spending summary
    const weekAgo = now - 7 * dayMs;
    const weekTx = debits.filter((t) => t.date >= weekAgo);
    if (weekTx.length > 0) {
      const weekTotal = weekTx.reduce((s, t) => s + t.amount, 0);
      const { items: bd } = categoryBreakdown(weekTx);
      const top = bd[0];
      items.push({
        id: 'weekly_summary',
        icon: 'bar-chart-outline',
        iconColor: colors.primary,
        title: 'Weekly spending',
        body: `You spent ${formatINR(weekTotal)} across ${weekTx.length} payments this week.${top ? ` Most went to ${top.name}.` : ''}`,
        time: now - dayMs,
      });
    }

    // Streak — if there were transactions every day for 3+ days
    const daySet = new Set(debits.map((t) => new Date(t.date).toDateString()));
    let streak = 0;
    for (let i = 0; i < 30; i++) {
      const d = new Date(now - i * dayMs).toDateString();
      if (daySet.has(d)) {
        streak++;
      } else if (streak > 0) {
        break;
      }
    }
    if (streak >= 3) {
      items.push({
        id: 'streak',
        icon: 'flame-outline',
        iconColor: '#F59E0B',
        title: `${streak}-day spending streak`,
        body: `You've had transactions ${streak} days in a row. Keep an eye on daily spending.`,
        time: now - 2 * dayMs,
      });
    }

    // Credit reminder
    const credits = transactions.filter((t) => t.type === 'credit' && now - t.date < 7 * dayMs);
    if (credits.length > 0) {
      const creditTotal = credits.reduce((s, t) => s + t.amount, 0);
      items.push({
        id: 'credits',
        icon: 'arrow-down-circle-outline',
        iconColor: colors.success,
        title: 'Money received',
        body: `You received ${formatINR(creditTotal)} from ${credits.length} source${credits.length === 1 ? '' : 's'} this week.`,
        time: credits[0].date,
      });
    }

    return items.sort((a, b) => b.time - a.time);
  }, [transactions, colors]);

  return (
    <SafeAreaView edges={['top']} style={[styles.container, { backgroundColor: colors.bg }]}>
      <View style={styles.header}>
        <Pressable onPress={() => navigation.goBack()} style={[styles.backBtn, { borderColor: colors.border, backgroundColor: colors.surface }]}>
          <Ionicons name="arrow-back" size={22} color={colors.text} />
        </Pressable>
        <Text style={[styles.title, { color: colors.text }]}>Notifications</Text>
        <View style={styles.backBtn} />
      </View>

      <ScrollView contentContainerStyle={styles.scroll}>
        {notifications.length === 0 ? (
          <View style={styles.emptyWrap}>
            <Ionicons name="notifications-off-outline" size={48} color={colors.textFaint} />
            <Text style={[styles.emptyText, { color: colors.textMuted }]}>No notifications yet</Text>
            <Text style={[styles.emptyHint, { color: colors.textFaint }]}>
              Alerts about large payments, weekly summaries, and spending streaks will show up here.
            </Text>
          </View>
        ) : (
          notifications.map((n, i) => (
            <View key={n.id} style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }, i === 0 && styles.cardFirst]}>
              <View style={[styles.iconWrap, { backgroundColor: n.iconColor + '18' }]}>
                <Ionicons name={n.icon} size={22} color={n.iconColor} />
              </View>
              <View style={styles.cardBody}>
                <Text style={[styles.cardTitle, { color: colors.text }]}>{n.title}</Text>
                <Text style={[styles.cardText, { color: colors.textMuted }]}>{n.body}</Text>
                <Text style={[styles.cardTime, { color: colors.textFaint }]}>{dayLabel(n.time)}</Text>
              </View>
            </View>
          ))
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 24,
    paddingVertical: 12,
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { fontFamily: fonts.serif, fontSize: 26 },
  scroll: {
    paddingHorizontal: 24,
    paddingTop: 8,
    paddingBottom: 40,
    maxWidth: 720,
    width: '100%',
    alignSelf: 'center',
  },
  emptyWrap: { alignItems: 'center', marginTop: 80 },
  emptyText: { fontFamily: fonts.sansSemi, fontSize: 18, marginTop: 16 },
  emptyHint: { fontFamily: fonts.sans, fontSize: 14, textAlign: 'center', marginTop: 8, lineHeight: 20, maxWidth: 280 },
  card: {
    flexDirection: 'row',
    borderRadius: 18,
    borderWidth: 1,
    padding: 16,
    marginBottom: 12,
  },
  cardFirst: { marginTop: 4 },
  iconWrap: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 14,
  },
  cardBody: { flex: 1 },
  cardTitle: { fontFamily: fonts.sansSemi, fontSize: 15, marginBottom: 4 },
  cardText: { fontFamily: fonts.sans, fontSize: 14, lineHeight: 20 },
  cardTime: { fontFamily: fonts.sans, fontSize: 12, marginTop: 6 },
});

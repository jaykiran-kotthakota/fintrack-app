import React, { useMemo, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, RefreshControl, Pressable } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTheme } from '../theme/ThemeContext';
import { fonts } from '../theme/fonts';
import { useTransactions } from '../services/useTransactions';
import { Card, ProgressBar, ScreenTitle, Segmented } from '../components/ui';
import { spendingTotals } from '../utils/money';
import { monthKey, monthName, formatINR, categoryBreakdown, categoryPhrase } from '../utils/format';

const VIEW_OPTIONS = [
  { value: 'categories', label: 'Categories' },
  { value: 'trends', label: 'Trends' },
];

function shareSentence(pct) {
  if (pct >= 0.95) return 'Almost every rupee';
  if (pct >= 0.7) return 'Three of every four rupees';
  if (pct >= 0.45) return 'About half your money';
  return `${Math.round(pct * 100)}% of your spending`;
}

// Standalone screen (kept for deep links); the Money tab renders InsightsContent directly.
export default function InsightsScreen({ navigation }) {
  const { colors } = useTheme();
  const { transactions, refreshing, loaded, reload, pullRefresh } = useTransactions(navigation);
  return (
    <SafeAreaView edges={['top']} style={[styles.container, { backgroundColor: colors.bg }]}>
      <ScrollView
        contentContainerStyle={styles.scroll}
        refreshControl={<RefreshControl refreshing={refreshing && loaded} onRefresh={pullRefresh || reload} tintColor={colors.primary} />}
      >
        <ScreenTitle style={{ marginBottom: 8 }}>Insights</ScreenTitle>
        <InsightsContent navigation={navigation} transactions={transactions} loaded={loaded} />
      </ScrollView>
    </SafeAreaView>
  );
}

/** Categories / Trends charts; tapping a category or month opens Activity filtered. */
// month: 'YYYY-MM' to show (e.g. the month picked on Home); defaults to the latest month with data
export function InsightsContent({ navigation, transactions, loaded, month }) {
  const { colors, isDarkMode } = useTheme();
  const [view, setView] = useState('categories');

  const newestMonth = useMemo(
    () => transactions.reduce((max, t) => (monthKey(t.date) > max ? monthKey(t.date) : max), ''),
    [transactions]
  );
  const latestMonth = month || newestMonth;
  const monthTx = useMemo(() => transactions.filter((t) => monthKey(t.date) === latestMonth), [transactions, latestMonth]);
  const { total, items } = useMemo(() => categoryBreakdown(monthTx), [monthTx]);

  // Last six months of spending, oldest first
  const trend = useMemo(() => {
    const now = new Date();
    const months = [];
    for (let i = 5; i >= 0; i--) {
      months.push(monthKey(new Date(now.getFullYear(), now.getMonth() - i, 1)));
    }
    const totals = Object.fromEntries(months.map((m) => [m, 0]));
    months.forEach((m) => {
      totals[m] = spendingTotals(transactions.filter((t) => monthKey(t.date) === m)).spent;
    });
    const max = Math.max(...Object.values(totals), 1);
    return months.map((m) => ({ key: m, amount: totals[m], pct: totals[m] / max }));
  }, [transactions]);

  const top = items[0];
  const openFilter = (filter) => navigation.navigate('Transactions', { filter });
  const isCurrent = latestMonth === monthKey(Date.now());
  const barColor = (i) => (i === 0 ? colors.primary : i === 1 ? colors.accent : colors.barMinor);

  return (
    <View>
        {top ? (
          <Text style={[styles.lede, { color: colors.textMuted }]}>
            {latestMonth && monthName(latestMonth)}{isCurrent ? ' so far' : ''}. {shareSentence(top.pct)} went out as {categoryPhrase(top.name)}.
          </Text>
        ) : loaded && (
          <Text style={[styles.lede, { color: colors.textMuted }]}>Add or scan a few transactions to see where your money goes.</Text>
        )}

        <Segmented options={VIEW_OPTIONS} value={view} onChange={setView} />

        {view === 'categories' ? (
          <Card style={styles.card}>
            <View style={styles.totalRow}>
              <Text style={[styles.totalLabel, { color: colors.textMuted }]}>Total spent</Text>
              <Text style={[styles.totalValue, { color: colors.text }]}>{formatINR(total)}</Text>
            </View>
            {items.map((c, i) => (
              <Pressable
                key={c.name}
                accessibilityRole="button"
                accessibilityLabel={`See ${c.name} transactions in ${monthName(latestMonth)}`}
                onPress={() => openFilter({ category: c.name, month: latestMonth })}
                style={({ pressed }) => [styles.catRow, pressed && { opacity: 0.6 }]}
              >
                <View style={styles.catLabelRow}>
                  <Text style={[styles.catName, { color: colors.text }]}>{c.name}</Text>
                  <Text style={[styles.catPct, { color: colors.text }]}>{Math.max(Math.round(c.pct * 100), 1)}%  ›</Text>
                </View>
                <ProgressBar pct={c.pct} color={barColor(i)} />
              </Pressable>
            ))}
          </Card>
        ) : (
          <Card style={styles.card}>
            <Text style={[styles.totalLabel, { color: colors.textMuted, marginBottom: 20 }]}>Spent per month</Text>
            <View style={styles.trendChart}>
              {trend.map((m, i) => (
                <Pressable
                  key={m.key}
                  accessibilityRole="button"
                  accessibilityLabel={`See transactions in ${monthName(m.key)}`}
                  onPress={() => openFilter({ month: m.key })}
                  style={({ pressed }) => [styles.trendCol, pressed && { opacity: 0.6 }]}
                >
                  <Text style={[styles.trendAmount, { color: colors.textMuted }]} numberOfLines={1}>
                    {m.amount >= 1000 ? `${Math.round(m.amount / 1000)}k` : Math.round(m.amount)}
                  </Text>
                  <View style={styles.trendBarWrap}>
                    <View style={{ height: `${Math.max(m.pct * 100, 2)}%`, borderRadius: 6, backgroundColor: i === trend.length - 1 ? colors.primary : colors.barOther }} />
                  </View>
                  <Text style={[styles.trendLabel, { color: colors.textMuted }]}>{monthName(m.key, true).split(' ')[0]}</Text>
                </Pressable>
              ))}
            </View>
          </Card>
        )}

        {top && (
          <View style={[styles.tip, { backgroundColor: colors.ink }]}>
            <Text style={[styles.tipEyebrow, { color: colors.textFaint }]}>WORTH A LOOK</Text>
            <Text style={[styles.tipBody, { color: colors.onInk }]}>
              {top.name === 'Transfer' || top.name === 'Others'
                ? `${top.name === 'Transfer' ? 'Transfers' : 'Others'} are mostly uncategorised. Tag the big ones to see where that money really went.`
                : `${top.name} was your biggest category this month. Check whether each payment was worth it.`}
            </Text>
            <Pressable onPress={() => openFilter({ category: top.name, month: latestMonth })}>
              <Text style={[styles.tipLink, { color: isDarkMode ? colors.primary : '#8FCFB0' }]}>Review {categoryPhrase(top.name)} →</Text>
            </Pressable>
          </View>
        )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scroll: { paddingHorizontal: 24, paddingTop: 16, paddingBottom: 32, maxWidth: 720, width: '100%', alignSelf: 'center' },
  lede: { fontFamily: fonts.sans, fontSize: 16, lineHeight: 23, marginBottom: 20 },
  card: { marginTop: 20 },
  totalRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 8 },
  totalLabel: { fontFamily: fonts.sans, fontSize: 15 },
  totalValue: { fontFamily: fonts.serif, fontSize: 32 },
  catRow: { marginTop: 10, paddingVertical: 8, minHeight: 44 },
  catLabelRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 8 },
  catName: { fontFamily: fonts.sansMedium, fontSize: 15 },
  catPct: { fontFamily: fonts.sans, fontSize: 15 },
  trendChart: { flexDirection: 'row', height: 180, gap: 10 },
  trendCol: { flex: 1, alignItems: 'center' },
  trendAmount: { fontFamily: fonts.sans, fontSize: 13, marginBottom: 6 },
  trendBarWrap: { flex: 1, width: '70%', justifyContent: 'flex-end' },
  trendLabel: { fontFamily: fonts.sansMedium, fontSize: 13, marginTop: 8 },
  tip: { borderRadius: 24, padding: 24, marginTop: 24 },
  tipEyebrow: { fontFamily: fonts.sansSemi, fontSize: 13, letterSpacing: 1.5, marginBottom: 10 },
  tipBody: { fontFamily: fonts.serif, fontSize: 22, lineHeight: 29 },
  tipLink: { fontFamily: fonts.sansSemi, fontSize: 15, marginTop: 14 },
});

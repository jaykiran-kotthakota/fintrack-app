import React, { useEffect, useState, useMemo } from 'react';
import { View, Text, StyleSheet, ScrollView, Dimensions, RefreshControl, Pressable } from 'react-native';
import { PieChart } from 'react-native-chart-kit';
import { colors, categoryColors } from '../theme/colors';
import { categoryIcons } from '../theme/categoryIcons';
import { fetchTransactions } from '../services/firebase';
import FAB from '../components/FAB';

const screenWidth = Dimensions.get('window').width;

function monthKey(date) {
  const d = new Date(date);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function monthLabel(key) {
  const [year, month] = key.split('-').map(Number);
  return new Date(year, month - 1, 1).toLocaleDateString('en-IN', { month: 'short', year: 'numeric' });
}

export default function DashboardScreen({ navigation }) {
  const [transactions, setTransactions] = useState([]);
  const [refreshing, setRefreshing] = useState(false);
  const [selectedMonth, setSelectedMonth] = useState(null);

  const load = async () => {
    setRefreshing(true);
    try {
      const data = await fetchTransactions();
      setTransactions(data);
    } finally {
      setRefreshing(false);
    }
  };

  useEffect(() => {
    const unsub = navigation.addListener('focus', load);
    return unsub;
  }, [navigation]);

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
    () => transactions.filter((t) => monthKey(t.date) === selectedMonth),
    [transactions, selectedMonth]
  );

  const spent = monthTx.filter((t) => t.type === 'debit').reduce((s, t) => s + t.amount, 0);
  const received = monthTx.filter((t) => t.type === 'credit').reduce((s, t) => s + t.amount, 0);

  const byCategory = useMemo(() => {
    const map = {};
    monthTx
      .filter((t) => t.type === 'debit')
      .forEach((t) => {
        map[t.category] = (map[t.category] || 0) + t.amount;
      });
    return Object.entries(map).map(([name, amount]) => ({
      name,
      amount,
      color: categoryColors[name] || colors.textMuted,
      legendFontColor: colors.text,
      legendFontSize: 12,
    }));
  }, [monthTx]);

  return (
    <ScrollView
      style={styles.container}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={load} tintColor={colors.primary} />}
    >
      <View style={styles.header}>
        <View>
          <Text style={styles.greeting}>Dashboard</Text>
          <Text style={styles.subtitle}>Your expense overview</Text>
        </View>
      </View>

      {availableMonths.length > 0 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.monthRow}>
          {availableMonths.map((key) => {
            const active = key === selectedMonth;
            return (
              <Pressable
                key={key}
                onPress={() => setSelectedMonth(key)}
                style={[styles.monthChip, active && styles.monthChipActive]}
              >
                <Text style={[styles.monthChipText, active && styles.monthChipTextActive]}>
                  {monthLabel(key)}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      )}

      <View style={styles.summaryRow}>
        <View style={[styles.card, { flex: 1, marginRight: 8 }]}>
          <Text style={styles.cardLabel}>Spent</Text>
          <Text style={[styles.cardValue, { color: colors.danger }]}>₹{spent.toLocaleString('en-IN')}</Text>
        </View>
        <View style={[styles.card, { flex: 1 }]}>
          <Text style={styles.cardLabel}>Received</Text>
          <Text style={[styles.cardValue, { color: colors.success }]}>₹{received.toLocaleString('en-IN')}</Text>
        </View>
      </View>

      <Text style={styles.sectionTitle}>Where it's going</Text>
      {byCategory.length > 0 ? (
        <PieChart
          data={byCategory}
          width={screenWidth - 32}
          height={200}
          accessor="amount"
          backgroundColor="transparent"
          paddingLeft="8"
          chartConfig={{ color: () => colors.text }}
        />
      ) : (
        <Text style={styles.empty}>No transactions detected for this month.</Text>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  header: {
    paddingHorizontal: 20, paddingTop: 60, paddingBottom: 20,
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center'
  },
  greeting: { color: colors.text, fontSize: 28, fontWeight: '800' },
  subtitle: { color: colors.textMuted, fontSize: 14 },
  monthRow: { marginBottom: 16, paddingHorizontal: 16 },
  monthChip: {
    paddingHorizontal: 16, paddingVertical: 8, borderRadius: 20, backgroundColor: colors.surface,
    borderWidth: 1, borderColor: colors.border, marginRight: 8,
  },
  monthChipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  monthChipText: { color: colors.textMuted, fontSize: 13, fontWeight: '600' },
  monthChipTextActive: { color: colors.bg },
  summaryRow: { flexDirection: 'row', marginBottom: 24 },
  card: { backgroundColor: colors.surface, borderRadius: 16, padding: 16, borderWidth: 1, borderColor: colors.border },
  cardLabel: { color: colors.textMuted, fontSize: 13, marginBottom: 6 },
  cardValue: { fontSize: 22, fontWeight: '700' },
  sectionTitle: { color: colors.text, fontSize: 16, fontWeight: '600', marginBottom: 8 },
  empty: { color: colors.textMuted, textAlign: 'center', marginTop: 20 },
});
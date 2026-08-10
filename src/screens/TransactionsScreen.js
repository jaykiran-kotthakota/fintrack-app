import React, { useEffect, useState, useMemo } from 'react';
import { View, Text, StyleSheet, SectionList, RefreshControl, Pressable, ScrollView } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, categoryColors } from '../theme/colors';
import { categoryIcons } from '../theme/categoryIcons';
import { fetchTransactions } from '../services/firebase';
import FAB from '../components/FAB';

function monthKey(date) {
  const d = new Date(date);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function monthLabel(key) {
  const [year, month] = key.split('-').map(Number);
  return new Date(year, month - 1, 1).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
}

function Row({ item, navigation }) {
  const isDebit = item.type === 'debit';
  const dateStr = new Date(item.date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
  const iconColor = categoryColors[item.category] || colors.textMuted;
  return (
    <Pressable style={styles.row} onPress={() => navigation.navigate('TransactionDetails', { transaction: item })}>
      <View style={[styles.iconBadge, { backgroundColor: iconColor + '22' }]}>
        <Ionicons name={categoryIcons[item.category] || 'ellipsis-horizontal-outline'} size={18} color={iconColor} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={styles.merchant}>{item.merchant}</Text>
        <Text style={styles.category}>{item.category} · {item.bank || 'Manual'} · {dateStr}</Text>
      </View>
      <Text style={[styles.amount, { color: isDebit ? colors.danger : colors.success }]}>
        {isDebit ? '-' : '+'}₹{item.amount.toLocaleString('en-IN')}
      </Text>
    </Pressable>
  );
}

function SectionHeader({ section }) {
  const spent = section.data.filter((t) => t.type === 'debit').reduce((s, t) => s + t.amount, 0);
  return (
    <View style={styles.sectionHeader}>
      <Text style={styles.sectionTitle}>{section.title}</Text>
      <Text style={styles.sectionTotal}>₹{spent.toLocaleString('en-IN')} spent</Text>
    </View>
  );
}

export default function TransactionsScreen({ navigation }) {
  const [transactions, setTransactions] = useState([]);
  const [refreshing, setRefreshing] = useState(false);
  const [typeFilter, setTypeFilter] = useState('all'); // all | debit | credit
  const [categoryFilter, setCategoryFilter] = useState(null);
  const [monthFilter, setMonthFilter] = useState('all');

  const load = async () => {
    setRefreshing(true);
    try {
      setTransactions(await fetchTransactions());
    } finally {
      setRefreshing(false);
    }
  };

  useEffect(() => {
    const unsub = navigation.addListener('focus', load);
    return unsub;
  }, [navigation]);

  const categoriesInUse = useMemo(
    () => Array.from(new Set(transactions.map((t) => t.category))).sort(),
    [transactions]
  );

  const availableMonths = useMemo(() => {
    const keys = new Set(transactions.map((t) => monthKey(t.date)));
    return Array.from(keys).sort().reverse();
  }, [transactions]);

  const filtered = useMemo(() => {
    return transactions.filter((t) => {
      if (typeFilter !== 'all' && t.type !== typeFilter) return false;
      if (categoryFilter && t.category !== categoryFilter) return false;
      if (monthFilter !== 'all' && monthKey(t.date) !== monthFilter) return false;
      return true;
    });
  }, [transactions, typeFilter, categoryFilter, monthFilter]);

  const sections = useMemo(() => {
    const groups = {};
    filtered.forEach((t) => {
      const key = monthKey(t.date);
      if (!groups[key]) groups[key] = [];
      groups[key].push(t);
    });
    return Object.keys(groups)
      .sort()
      .reverse()
      .map((key) => ({ title: monthLabel(key), data: groups[key].sort((a, b) => b.date - a.date) }));
  }, [filtered]);

  return (
    <View style={styles.container}>
      <View style={styles.filterBar}>
        <Pressable
          style={[styles.typeChip, typeFilter === 'all' && styles.typeChipActive]}
          onPress={() => setTypeFilter('all')}
        >
          <Text style={[styles.typeChipText, typeFilter === 'all' && styles.typeChipTextActive]}>All</Text>
        </Pressable>
        <Pressable
          style={[styles.typeChip, typeFilter === 'debit' && styles.typeChipActiveSpend]}
          onPress={() => setTypeFilter('debit')}
        >
          <Text style={[styles.typeChipText, typeFilter === 'debit' && styles.typeChipTextActive]}>Spent</Text>
        </Pressable>
        <Pressable
          style={[styles.typeChip, typeFilter === 'credit' && styles.typeChipActiveReceive]}
          onPress={() => setTypeFilter('credit')}
        >
          <Text style={[styles.typeChipText, typeFilter === 'credit' && styles.typeChipTextActive]}>Received</Text>
        </Pressable>
      </View>

      {categoriesInUse.length > 0 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.categoryFilterRow}>
          <Pressable
            style={[styles.catChip, !categoryFilter && styles.catChipActive]}
            onPress={() => setCategoryFilter(null)}
          >
            <Text style={[styles.catChipText, !categoryFilter && styles.catChipTextActive]}>All categories</Text>
          </Pressable>
          {categoriesInUse.map((cat) => {
            const active = cat === categoryFilter;
            return (
              <Pressable
                key={cat}
                style={[styles.catChip, active && styles.catChipActive]}
                onPress={() => setCategoryFilter(active ? null : cat)}
              >
                <Ionicons
                  name={categoryIcons[cat] || 'ellipsis-horizontal-outline'}
                  size={14}
                  color={active ? colors.bg : colors.textMuted}
                  style={{ marginRight: 4 }}
                />
                <Text style={[styles.catChipText, active && styles.catChipTextActive]}>{cat}</Text>
              </Pressable>
            );
          })}
        </ScrollView>
      )}

      {availableMonths.length > 0 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.monthFilterRow}>
          <Pressable
            style={[styles.monthChip, monthFilter === 'all' && styles.monthChipActive]}
            onPress={() => setMonthFilter('all')}
          >
            <Text style={[styles.monthChipText, monthFilter === 'all' && styles.monthChipTextActive]}>All Time</Text>
          </Pressable>
          {availableMonths.map((key) => {
            const active = key === monthFilter;
            return (
              <Pressable
                key={key}
                style={[styles.monthChip, active && styles.monthChipActive]}
                onPress={() => setMonthFilter(key)}
              >
                <Text style={[styles.monthChipText, active && styles.monthChipTextActive]}>{monthLabel(key)}</Text>
              </Pressable>
            );
          })}
        </ScrollView>
      )}

      <SectionList
        sections={sections}
        keyExtractor={(item, i) => `${item.id || item.date}-${i}`}
        renderItem={({ item }) => <Row item={item} navigation={navigation} />}
        renderSectionHeader={({ section }) => <SectionHeader section={section} />}
        stickySectionHeadersEnabled
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={load} tintColor={colors.primary} />}
        ListEmptyComponent={<Text style={styles.empty}>No transactions match this filter.</Text>}
        contentContainerStyle={{ padding: 16, paddingBottom: 160 }}
      />

      <FAB onPress={() => navigation.navigate('AddTransaction')} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  filterBar: { flexDirection: 'row', paddingHorizontal: 16, paddingTop: 12, gap: 10 },
  typeChip: { paddingVertical: 10, paddingHorizontal: 20, borderRadius: 24, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  typeChipActive: { backgroundColor: colors.textMuted, borderColor: colors.textMuted },
  typeChipActiveSpend: { backgroundColor: colors.danger, borderColor: colors.danger },
  typeChipActiveReceive: { backgroundColor: colors.success, borderColor: colors.success },
  typeChipText: { color: colors.textMuted, fontSize: 13, fontWeight: '600' },
  typeChipTextActive: { color: colors.bg },
  categoryFilterRow: { paddingHorizontal: 16, marginTop: 14, maxHeight: 44 },
  catChip: {
    flexDirection: 'row', alignItems: 'center', paddingVertical: 8, paddingHorizontal: 16, borderRadius: 20,
    backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, marginRight: 10,
  },
  catChipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  catChipText: { color: colors.textMuted, fontSize: 12, fontWeight: '600' },
  catChipTextActive: { color: colors.bg },
  monthFilterRow: { paddingHorizontal: 16, marginTop: 14, maxHeight: 40, marginBottom: 8 },
  monthChip: {
    paddingHorizontal: 16, paddingVertical: 8, borderRadius: 20, backgroundColor: colors.surface,
    borderWidth: 1, borderColor: colors.border, marginRight: 10, justifyContent: 'center'
  },
  monthChipActive: { backgroundColor: colors.text, borderColor: colors.text },
  monthChipText: { color: colors.textMuted, fontSize: 12, fontWeight: '600' },
  monthChipTextActive: { color: colors.bg },
  sectionHeader: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    backgroundColor: colors.bg, paddingVertical: 10,
  },
  sectionTitle: { color: colors.text, fontSize: 16, fontWeight: '700' },
  sectionTotal: { color: colors.textMuted, fontSize: 13 },
  row: {
    flexDirection: 'row', alignItems: 'center', backgroundColor: colors.surface,
    borderRadius: 16, padding: 14, marginBottom: 10, borderWidth: 1, borderColor: colors.border,
    shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.15, shadowRadius: 4, elevation: 2,
  },
  iconBadge: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', marginRight: 12 },
  merchant: { color: colors.text, fontSize: 15, fontWeight: '600' },
  category: { color: colors.textMuted, fontSize: 12, marginTop: 2 },
  amount: { fontSize: 15, fontWeight: '700' },
  empty: { color: colors.textMuted, textAlign: 'center', marginTop: 40 },
});
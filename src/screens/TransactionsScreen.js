import React, { useEffect, useState, useMemo } from 'react';
import { View, Text, StyleSheet, SectionList, RefreshControl, TextInput, ScrollView } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../theme/ThemeContext';
import { fonts } from '../theme/fonts';
import { useTransactions } from '../services/useTransactions';
import { getAllCategories, subscribeCategoryChanges } from '../services/categories';
import { Chip, Segmented, ScreenTitle, TxRow } from '../components/ui';
import { dayHeader, dayKey, formatINR, monthKey, monthName } from '../utils/format';

const TYPE_OPTIONS = [
  { value: 'all', label: 'All' },
  { value: 'debit', label: 'Spent' },
  { value: 'credit', label: 'Received' },
];

export default function TransactionsScreen({ navigation, route }) {
  const { colors } = useTheme();
  const { transactions, refreshing, loaded, reload } = useTransactions(navigation);
  const [typeFilter, setTypeFilter] = useState('all');
  const [categoryFilter, setCategoryFilter] = useState(null);
  const [monthFilter, setMonthFilter] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [syncedCategories, setSyncedCategories] = useState([]);

  // Other screens can deep-link into a category (e.g. Insights → "Review transfers")
  useEffect(() => {
    if (route.params?.category) {
      setCategoryFilter(route.params.category);
      setTypeFilter('debit');
      navigation.setParams({ category: undefined });
    }
  }, [route.params?.category]);

  // Keep categories in sync with Profile edits
  useEffect(() => {
    getAllCategories().then(setSyncedCategories);
    const unsubscribe = subscribeCategoryChanges(setSyncedCategories);
    return unsubscribe;
  }, []);

  // Merge synced categories with any categories found in transactions
  const categoriesInUse = useMemo(() => {
    const fromTx = transactions.map((t) => t.category);
    return Array.from(new Set([...syncedCategories, ...fromTx])).sort();
  }, [transactions, syncedCategories]);

  const monthsInUse = useMemo(
    () => Array.from(new Set(transactions.map((t) => monthKey(t.date)))).sort().reverse(),
    [transactions]
  );

  const filtered = useMemo(() => {
    let list = transactions;
    if (monthFilter) list = list.filter((t) => monthKey(t.date) === monthFilter);
    if (typeFilter !== 'all') list = list.filter((t) => t.type === typeFilter);
    if (categoryFilter) list = list.filter((t) => t.category === categoryFilter);
    const q = searchQuery.trim().toLowerCase();
    if (q) {
      list = list.filter((t) =>
        (t.merchant || '').toLowerCase().includes(q) ||
        (t.category || '').toLowerCase().includes(q) ||
        (t.bank || '').toLowerCase().includes(q) ||
        (t.notes || '').toLowerCase().includes(q)
      );
    }
    return list;
  }, [transactions, monthFilter, typeFilter, categoryFilter, searchQuery]);

  // Group by day, newest first, with a net total per day
  const sections = useMemo(() => {
    const groups = {};
    filtered.forEach((t) => {
      const key = dayKey(t.date);
      (groups[key] = groups[key] || []).push(t);
    });
    return Object.keys(groups)
      .sort((a, b) => b - a)
      .map((key) => {
        const data = groups[key].sort((a, b) => b.date - a.date);
        const net = data.reduce((s, t) => s + (t.type === 'credit' ? t.amount : -t.amount), 0);
        return { title: dayHeader(data[0].date), net, data };
      });
  }, [filtered]);

  const header = (
    <View>
      <ScreenTitle>Activity</ScreenTitle>
      <View style={[styles.search, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <Ionicons name="search" size={20} color={colors.textMuted} />
        <TextInput
          style={[styles.searchInput, { color: colors.text }]}
          placeholder="Search people, shops, banks"
          placeholderTextColor={colors.textMuted}
          value={searchQuery}
          onChangeText={setSearchQuery}
        />
      </View>
      <Segmented options={TYPE_OPTIONS} value={typeFilter} onChange={setTypeFilter} />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={[styles.chips, { marginBottom: 0 }]}>
        <Chip label="All months" active={!monthFilter} onPress={() => setMonthFilter(null)} />
        {monthsInUse.map((m) => (
          <Chip key={m} label={monthName(m)} active={m === monthFilter} onPress={() => setMonthFilter(m)} />
        ))}
      </ScrollView>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={[styles.chips, { marginTop: 10 }]}>
        <Chip label="All categories" active={!categoryFilter} onPress={() => setCategoryFilter(null)} />
        {categoriesInUse.map((cat) => (
          <Chip key={cat} label={cat} active={cat === categoryFilter} onPress={() => setCategoryFilter(cat)} />
        ))}
      </ScrollView>
    </View>
  );

  return (
    <SafeAreaView edges={['top']} style={[styles.container, { backgroundColor: colors.bg }]}>
      <SectionList
        sections={sections}
        keyExtractor={(item) => item.id}
        ListHeaderComponent={header}
        stickySectionHeadersEnabled={false}
        renderSectionHeader={({ section }) => (
          <View style={styles.sectionHeader}>
            <Text style={[styles.sectionTitle, { color: colors.textMuted }]}>{section.title}</Text>
            <Text style={[styles.sectionTitle, { color: colors.textMuted }]}>
              {section.net < 0 ? '−' : '+'}{formatINR(section.net)}
            </Text>
          </View>
        )}
        renderItem={({ item, index, section }) => (
          <TxRow
            tx={item}
            decimals={2}
            meta={`${item.category} · ${item.bank || 'Manual'}${item.notes ? ` · ${item.notes}` : ''}`}
            last={index === section.data.length - 1}
            onPress={() => navigation.navigate('TransactionDetails', { transaction: item })}
          />
        )}
        contentContainerStyle={styles.list}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={reload} tintColor={colors.primary} />}
        ListEmptyComponent={loaded && <Text style={[styles.empty, { color: colors.textMuted }]}>No transactions match.</Text>}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  list: { paddingHorizontal: 24, paddingTop: 16, paddingBottom: 32, maxWidth: 720, width: '100%', alignSelf: 'center' },
  search: { flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderRadius: 18, paddingHorizontal: 16, paddingVertical: 14, marginBottom: 16 },
  searchInput: { flex: 1, marginLeft: 10, fontFamily: fonts.sans, fontSize: 16, padding: 0, outlineStyle: 'none' },
  chips: { marginTop: 16, marginBottom: 8, flexGrow: 0 },
  sectionHeader: { flexDirection: 'row', justifyContent: 'space-between', paddingTop: 20, paddingBottom: 4 },
  sectionTitle: { fontFamily: fonts.sansSemi, fontSize: 13, letterSpacing: 1 },
  empty: { fontFamily: fonts.sans, textAlign: 'center', marginTop: 40 },
});

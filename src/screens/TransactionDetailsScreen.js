import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, Pressable, ScrollView } from 'react-native';
import { useDialog } from '../components/Dialog';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../theme/ThemeContext';
import { fonts } from '../theme/fonts';
import { Avatar, Card } from '../components/ui';
import { signedINR } from '../utils/format';
import { deleteTransaction, getTransaction } from '../services/firebase';
import { describeError } from '../utils/errors';

export default function TransactionDetailsScreen({ route, navigation }) {
  // route.params is a snapshot from the list; re-read on focus so a saved edit shows up here (Task 6)
  const [transaction, setTransaction] = useState(route.params.transaction);
  const { colors } = useTheme();
  const { confirm, notify } = useDialog();

  useEffect(() => navigation.addListener('focus', async () => {
    const fresh = await getTransaction(route.params.transaction.id).catch(() => null);
    if (fresh) setTransaction(fresh);
  }), [navigation, route.params.transaction.id]);
  const [deleting, setDeleting] = useState(false);

  const isDebit = transaction.type === 'debit';
  const dateStr = new Date(transaction.date).toLocaleString('en-IN', {
    weekday: 'short', day: 'numeric', month: 'long', year: 'numeric',
    hour: '2-digit', minute: '2-digit', hour12: true
  });

  const handleDelete = async () => {
    const ok = await confirm({
      title: 'Delete this transaction?',
      message: `${transaction.merchant || transaction.category} will be removed and won't come back on the next SMS scan.`,
      confirmLabel: 'Delete',
      destructive: true,
    });
    if (!ok) return;
    setDeleting(true);
    try {
      await deleteTransaction(transaction.id);
      navigation.goBack();
    } catch (err) {
      setDeleting(false);
      await notify({ title: 'Couldn\'t delete', message: describeError(err, 'Deleting this transaction') });
    }
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.bg }]}>
      <View style={styles.header}>
        <Pressable onPress={() => navigation.goBack()} style={[styles.iconBtn, { borderColor: colors.border, backgroundColor: colors.surface }]}>
          <Ionicons name="chevron-down" size={22} color={colors.text} />
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={styles.scroll}>
        <Avatar name={transaction.merchant || transaction.category} category={transaction.category} size={56} />
        <Text style={[styles.merchant, { color: colors.text }]}>{transaction.merchant || transaction.category}</Text>
        <Text style={[styles.amount, { color: isDebit ? colors.text : colors.success }]}>{signedINR(transaction, 2)}</Text>
        <Text style={[styles.date, { color: colors.textMuted }]}>{dateStr}</Text>

        <Card style={styles.group}>
          <DetailRow label="Category" value={transaction.category} />
          <DetailRow label="Type" value={isDebit ? 'Spent' : 'Received'} />
          <DetailRow label="Account" value={transaction.bank || 'Manual'} last={!transaction.notes} />
          {transaction.notes ? (
            <DetailRow label="Notes" value={transaction.notes} last />
          ) : null}
        </Card>

        {transaction.raw ? (
          <>
            <Text style={[styles.sectionLabel, { color: colors.text }]}>Original SMS</Text>
            <Card>
              <Text style={[styles.raw, { color: colors.textMuted }]}>{transaction.raw}</Text>
            </Card>
          </>
        ) : null}

        <View style={styles.actions}>
          <Pressable
            style={[styles.btn, { backgroundColor: colors.primary }]}
            onPress={() => navigation.navigate('AddTransaction', { transaction })}
          >
            <Text style={[styles.btnText, { color: colors.onPrimary }]}>Edit</Text>
          </Pressable>
          <Pressable
            style={[styles.btn, { borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface }]}
            onPress={handleDelete}
            disabled={deleting}
          >
            <Text style={[styles.btnText, { color: colors.danger }]}>{deleting ? 'Deleting…' : 'Delete'}</Text>
          </Pressable>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

function DetailRow({ label, value, last }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.detailRow, !last && { borderBottomWidth: 1, borderBottomColor: colors.border }]}>
      <Text style={[styles.detailLabel, { color: colors.textMuted }]}>{label}</Text>
      <Text style={[styles.detailValue, { color: colors.text }]}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: { paddingHorizontal: 24, paddingTop: 12, flexDirection: 'row' },
  iconBtn: { width: 40, height: 40, borderRadius: 20, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  scroll: { paddingHorizontal: 24, paddingTop: 24, paddingBottom: 40, maxWidth: 600, width: '100%', alignSelf: 'center' },
  merchant: { fontFamily: fonts.sansMedium, fontSize: 18, marginTop: 16 },
  amount: { fontFamily: fonts.serif, fontSize: 52, letterSpacing: -1, marginTop: 4 },
  date: { fontFamily: fonts.sans, fontSize: 14, marginTop: 4, marginBottom: 28 },
  group: { paddingVertical: 0, paddingHorizontal: 18 },
  detailRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', minHeight: 54 },
  detailLabel: { fontFamily: fonts.sans, fontSize: 15 },
  detailValue: { fontFamily: fonts.sansMedium, fontSize: 15 },
  sectionLabel: { fontFamily: fonts.sansSemi, fontSize: 15, marginTop: 24, marginBottom: 10 },
  raw: { fontFamily: fonts.sans, fontSize: 14, lineHeight: 21 },
  actions: { flexDirection: 'row', gap: 12, marginTop: 28 },
  btn: { flex: 1, alignItems: 'center', paddingVertical: 16, borderRadius: 18 },
  btnText: { fontFamily: fonts.sansSemi, fontSize: 16 },
});

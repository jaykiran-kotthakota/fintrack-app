import React, { useMemo } from 'react';
import { View, Text, StyleSheet, ScrollView, Pressable } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../theme/ThemeContext';
import { fonts } from '../theme/fonts';
import { useTransactions } from '../services/useTransactions';
import { useAccounts, updatedLabel } from '../services/useAccounts';
import { saveAccount, deleteAccount } from '../services/accounts';
import { useDialog } from '../components/Dialog';
import { Card, TxRow } from '../components/ui';
import { formatINR, dayLabel } from '../utils/format';
import { describeError } from '../utils/errors';
import { accountBalance, isLinked, isLiability, loanSummary, savingsProgress } from '../utils/money';

export default function AccountDetailsScreen({ route, navigation }) {
  const { colors } = useTheme();
  const { confirm, notify } = useDialog();
  const { transactions } = useTransactions(navigation);
  const { accounts, loaded } = useAccounts(navigation);
  const account = accounts.find((a) => a.id === route.params?.accountId);

  const linked = useMemo(
    () => (account ? transactions.filter((t) => isLinked(account, t)).sort((a, b) => b.date - a.date) : []),
    [account, transactions],
  );

  const close = (
    <Pressable accessibilityLabel="Close" onPress={() => navigation.goBack()} hitSlop={4} style={[styles.close, { borderColor: colors.border, backgroundColor: colors.surface }]}>
      <Ionicons name="close" size={22} color={colors.text} />
    </Pressable>
  );

  if (!account) {
    return (
      <SafeAreaView edges={['top']} style={[styles.container, { backgroundColor: colors.bg }]}>
        <View style={[styles.scroll, styles.header]}>
          <Text style={[styles.title, { color: colors.text }]}>{loaded ? 'Account not found' : ''}</Text>
          {close}
        </View>
      </SafeAreaView>
    );
  }

  const balance = accountBalance(account, transactions);
  const isIou = account.kind === 'lent' || account.kind === 'borrowed';
  const loan = account.kind === 'loan' ? loanSummary(account, transactions) : null;
  const savings = account.kind === 'savings' ? savingsProgress(account, transactions) : null;

  const markSettled = async () => {
    const ok = await confirm({
      title: `Mark ${account.person || account.name} as settled?`,
      message: `${formatINR(balance)} ${account.kind === 'lent' ? 'owed to you' : 'you owe'} will be cleared and the entry closed.`,
      confirmLabel: 'Settle',
    });
    if (!ok) return;
    try {
      await saveAccount({ ...account, closed: true, settledAt: new Date().toISOString() });
      navigation.goBack();
    } catch (err) {
      await notify({ title: "Couldn't settle", message: describeError(err, 'Settling this entry') });
    }
  };

  const handleDelete = async () => {
    const ok = await confirm({
      title: 'Delete account?',
      message: `Delete ${account.name}? Transactions linked to this account won't be deleted, but they'll no longer be linked.`,
      confirmLabel: 'Delete',
      destructive: true,
    });
    if (!ok) return;
    try {
      await deleteAccount(account.id);
      navigation.goBack();
    } catch (err) {
      await notify({ title: "Couldn't delete", message: describeError(err, 'Deleting this account') });
    }
  };

  return (
    <SafeAreaView edges={['top']} style={[styles.container, { backgroundColor: colors.bg }]}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={styles.header}>
          <Text style={[styles.title, { color: colors.text }]} numberOfLines={1}>{account.name}</Text>
          {close}
        </View>
        <Card>
          <Text style={[styles.label, { color: colors.textMuted }]}>{isLiability(account) ? 'Owed' : 'Balance'}</Text>
          <Text style={[styles.balance, { color: colors.text }]}>{balance < 0 ? '−' : ''}{formatINR(balance, 2)}</Text>
          <Text style={[styles.meta, { color: colors.textMuted }]}>
            {account.last4 ? `••${account.last4} · ` : ''}{updatedLabel(account)}
          </Text>
          {loan && (
            <Text style={[styles.meta, { color: colors.textMuted }]}>
              Paid {formatINR(loan.paidSoFar)}{loan.monthsLeft != null ? ` · ${loan.monthsLeft} months left` : ''}
              {loan.nextDueDate ? ` · next EMI ${dayLabel(loan.nextDueDate)}` : ''}
            </Text>
          )}
          {savings?.target ? (
            <Text style={[styles.meta, { color: colors.textMuted }]}>{savings.percent}% of {formatINR(savings.target)}</Text>
          ) : null}
        </Card>

        <View style={styles.actions}>
          <Pressable accessibilityRole="button" onPress={() => navigation.navigate('AccountForm', { account })}
            style={[styles.secondaryBtn, { borderColor: colors.border, backgroundColor: colors.surface }]}>
            <Text style={[styles.secondaryText, { color: colors.text }]}>Edit</Text>
          </Pressable>
          {isIou && (
            <Pressable accessibilityRole="button" onPress={markSettled}
              style={[styles.secondaryBtn, { borderColor: colors.border, backgroundColor: colors.surface }]}>
              <Text style={[styles.secondaryText, { color: colors.text }]}>Mark settled</Text>
            </Pressable>
          )}
          <Pressable accessibilityRole="button" onPress={handleDelete}
            style={[styles.secondaryBtn, { borderColor: colors.border, backgroundColor: colors.surface }]}>
            <Text style={[styles.secondaryText, { color: colors.danger }]}>Delete</Text>
          </Pressable>
        </View>

        <Text style={[styles.section, { color: colors.textMuted }]}>Transactions</Text>
        <Card style={{ paddingVertical: 4 }}>
          {linked.length === 0 ? (
            <Text style={[styles.meta, { color: colors.textMuted, paddingVertical: 14 }]}>
              {account.last4 ? `No transactions from ••${account.last4} since you added it.` : 'No linked transactions yet.'}
            </Text>
          ) : linked.map((t, i) => (
            <TxRow key={t.id} tx={t} meta={dayLabel(t.date)} last={i === linked.length - 1}
              onPress={() => navigation.navigate('TransactionDetails', { transaction: t })} />
          ))}
        </Card>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scroll: { paddingHorizontal: 24, paddingTop: 16, paddingBottom: 32, maxWidth: 600, width: '100%', alignSelf: 'center' },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20, gap: 12 },
  title: { fontFamily: fonts.serif, fontSize: 30, flex: 1 },
  close: { width: 44, height: 44, borderRadius: 20, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  label: { fontFamily: fonts.sans, fontSize: 15 },
  balance: { fontFamily: fonts.serif, fontSize: 36, marginTop: 4 },
  meta: { fontFamily: fonts.sans, fontSize: 14, marginTop: 6 },
  actions: { flexDirection: 'row', gap: 12, marginTop: 16 },
  secondaryBtn: { flex: 1, borderRadius: 16, borderWidth: 1, paddingVertical: 14, alignItems: 'center', minHeight: 48 },
  secondaryText: { fontFamily: fonts.sansSemi, fontSize: 15 },
  section: { fontFamily: fonts.sansSemi, fontSize: 13, marginTop: 24, marginBottom: 8 },
});

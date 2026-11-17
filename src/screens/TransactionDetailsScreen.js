import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, Pressable, ScrollView, Modal, TextInput } from 'react-native';
import { useDialog } from '../components/Dialog';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../theme/ThemeContext';
import { fonts } from '../theme/fonts';
import { Avatar, Card } from '../components/ui';
import { signedINR, formatINR } from '../utils/format';
import { deleteTransaction, getTransaction, updateTransaction, splitTransaction } from '../services/firebase';
import { useAccounts } from '../services/useAccounts';
import { describeError } from '../utils/errors';

export default function TransactionDetailsScreen({ route, navigation }) {
  // A widget deep link (fintrack://tx/<id>) passes only the id; the full record loads below.
  const txId = route.params.transaction?.id ?? route.params.id;
  const [transaction, setTransaction] = useState(route.params.transaction || null);
  const { colors } = useTheme();
  const { confirm, notify } = useDialog();
  const { accounts } = useAccounts(navigation);

  useEffect(() => {
    const load = async () => {
      const fresh = await getTransaction(txId).catch(() => null);
      if (fresh) setTransaction(fresh);
    };
    if (!route.params.transaction) load();
    return navigation.addListener('focus', load);
  }, [navigation, txId]);

  const [deleting, setDeleting] = useState(false);
  const [showAccountPicker, setShowAccountPicker] = useState(false);

  // Split payment state
  const [showSplitModal, setShowSplitModal] = useState(false);
  const [splits, setSplits] = useState([
    { amount: '', accountId: null, notes: '' },
    { amount: '', accountId: null, notes: '' },
  ]);
  const [splitting, setSplitting] = useState(false);

  if (!transaction) return <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} />;

  const isDebit = transaction.type === 'debit';
  const dateStr = new Date(transaction.date).toLocaleString('en-IN', {
    weekday: 'short', day: 'numeric', month: 'long', year: 'numeric',
    hour: '2-digit', minute: '2-digit', hour12: true,
  });

  const linkedAccount = accounts.find((a) => a.id === transaction.accountId);

  const handleLinkAccount = async (accId) => {
    setShowAccountPicker(false);
    try {
      await updateTransaction(transaction.id, { accountId: accId });
      setTransaction((prev) => ({ ...prev, accountId: accId }));
    } catch (err) {
      await notify({ title: "Couldn't link account", message: describeError(err, 'Linking account') });
    }
  };

  const openSplitModal = () => {
    const half = Math.round((transaction.amount / 2) * 100) / 100;
    const remainder = Math.round((transaction.amount - half) * 100) / 100;
    setSplits([
      { amount: String(half), accountId: transaction.accountId || (accounts[0]?.id || null), notes: 'EMI / Part 1' },
      { amount: String(remainder), accountId: accounts[1]?.id || accounts[0]?.id || null, notes: 'EMI / Part 2' },
    ]);
    setShowSplitModal(true);
  };

  const handleAddSplitRow = () => {
    setSplits((prev) => [...prev, { amount: '', accountId: accounts[0]?.id || null, notes: `Part ${prev.length + 1}` }]);
  };

  const handleRemoveSplitRow = (index) => {
    if (splits.length <= 2) return;
    setSplits((prev) => prev.filter((_, i) => i !== index));
  };

  const updateSplit = (index, field, value) => {
    setSplits((prev) => prev.map((s, i) => (i === index ? { ...s, [field]: value } : s)));
  };

  const handleSaveSplits = async () => {
    const parsedSplits = splits.map((s) => ({
      amount: parseFloat(s.amount) || 0,
      accountId: s.accountId,
      notes: s.notes.trim(),
    }));

    const sum = Math.round(parsedSplits.reduce((acc, s) => acc + s.amount, 0) * 100) / 100;
    const target = Math.round(transaction.amount * 100) / 100;

    if (Math.abs(sum - target) > 0.05) {
      notify({
        title: 'Amounts do not match',
        message: `Total split sum is ${formatINR(sum)}, but payment amount is ${formatINR(target)}. Please adjust amounts to match.`,
      });
      return;
    }

    setSplitting(true);
    try {
      await splitTransaction(transaction, parsedSplits);
      setShowSplitModal(false);
      navigation.goBack();
    } catch (err) {
      setSplitting(false);
      notify({ title: "Couldn't split payment", message: describeError(err, 'Splitting payment') });
    }
  };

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
      await notify({ title: "Couldn't delete", message: describeError(err, 'Deleting this transaction') });
    }
  };

  const currentSplitSum = Math.round(splits.reduce((acc, s) => acc + (parseFloat(s.amount) || 0), 0) * 100) / 100;
  const remaining = Math.round((transaction.amount - currentSplitSum) * 100) / 100;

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

        {transaction.isSplitParent && (
          <View style={[styles.splitNotice, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Ionicons name="git-branch-outline" size={18} color={colors.primary} />
            <Text style={[styles.splitNoticeText, { color: colors.text }]}>
              This payment was divided into {transaction.splitInto?.length || 2} separate entries.
            </Text>
          </View>
        )}

        <Card style={styles.group}>
          <DetailRow label="Category" value={transaction.category} />
          <DetailRow label="Type" value={isDebit ? 'Spent' : 'Received'} />
          <DetailRow label="Source" value={transaction.bank || 'Manual'} />
          <Pressable onPress={() => setShowAccountPicker(true)} style={[styles.detailRow, !transaction.notes && styles.noBorder]}>
            <Text style={[styles.detailLabel, { color: colors.textMuted }]}>Linked Account</Text>
            <View style={styles.rowRight}>
              <Text style={[styles.detailValue, { color: linkedAccount ? colors.text : colors.primary }]}>
                {linkedAccount ? linkedAccount.name : 'Tap to link'}
              </Text>
              <Ionicons name="chevron-forward" size={16} color={colors.textMuted} style={styles.ml4} />
            </View>
          </Pressable>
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
          {!transaction.isSplitParent && (
            <Pressable
              style={[styles.btn, { borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface }]}
              onPress={openSplitModal}
            >
              <Text style={[styles.btnText, { color: colors.text }]}>Split / EMI</Text>
            </Pressable>
          )}
          <Pressable
            style={[styles.btn, { borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface }]}
            onPress={handleDelete}
            disabled={deleting}
          >
            <Text style={[styles.btnText, { color: colors.danger }]}>{deleting ? 'Deleting…' : 'Delete'}</Text>
          </Pressable>
        </View>
      </ScrollView>

      {/* Account Picker Modal */}
      <Modal visible={showAccountPicker} transparent animationType="fade" onRequestClose={() => setShowAccountPicker(false)}>
        <Pressable style={styles.modalOverlay} onPress={() => setShowAccountPicker(false)}>
          <Pressable style={[styles.modalContent, { backgroundColor: colors.surface }]} onPress={() => {}}>
            <Text style={[styles.modalTitle, { color: colors.text }]}>Link to Account</Text>
            <Text style={[styles.modalNote, { color: colors.textMuted }]}>
              Link this transaction to track it against a specific bank account, card, loan, or EMI.
            </Text>
            <Pressable style={[styles.pickerRow, { borderBottomColor: colors.border }]} onPress={() => handleLinkAccount(null)}>
              <Text style={[styles.pickerText, { color: colors.danger }]}>None (Unlink)</Text>
              {!transaction.accountId && <Ionicons name="checkmark" size={20} color={colors.primary} />}
            </Pressable>
            <ScrollView style={styles.modalScroll}>
              {accounts.map((acc, i) => (
                <Pressable
                  key={acc.id}
                  style={[styles.pickerRow, i === accounts.length - 1 ? styles.noBorder : { borderBottomColor: colors.border }]}
                  onPress={() => handleLinkAccount(acc.id)}
                >
                  <View style={styles.flex}>
                    <Text style={[styles.pickerText, { color: colors.text }]}>{acc.name}</Text>
                    <Text style={[styles.pickerKind, { color: colors.textMuted }]}>{acc.kind.toUpperCase()}</Text>
                  </View>
                  {transaction.accountId === acc.id && <Ionicons name="checkmark" size={20} color={colors.primary} />}
                </Pressable>
              ))}
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>

      {/* Split / Multiple EMI Modal */}
      <Modal visible={showSplitModal} transparent animationType="slide" onRequestClose={() => setShowSplitModal(false)}>
        <View style={styles.modalOverlay}>
          <View style={[styles.splitModalContent, { backgroundColor: colors.surface }]}>
            <View style={styles.splitHeaderRow}>
              <Text style={[styles.modalTitle, { color: colors.text, marginBottom: 0 }]}>Divide Payment</Text>
              <Pressable onPress={() => setShowSplitModal(false)}>
                <Ionicons name="close" size={24} color={colors.textMuted} />
              </Pressable>
            </View>
            <Text style={[styles.modalNote, { color: colors.textMuted }]}>
              Divide this payment into separate entries for different loans, cards, or EMIs.
            </Text>

            <View style={[styles.splitSummaryCard, { backgroundColor: colors.bg, borderColor: colors.border }]}>
              <View style={styles.splitSummaryItem}>
                <Text style={[styles.summaryLabel, { color: colors.textMuted }]}>Total</Text>
                <Text style={[styles.summaryValue, { color: colors.text }]}>{formatINR(transaction.amount)}</Text>
              </View>
              <View style={styles.splitSummaryItem}>
                <Text style={[styles.summaryLabel, { color: colors.textMuted }]}>Allocated</Text>
                <Text style={[styles.summaryValue, { color: colors.text }]}>{formatINR(currentSplitSum)}</Text>
              </View>
              <View style={styles.splitSummaryItem}>
                <Text style={[styles.summaryLabel, { color: colors.textMuted }]}>Remaining</Text>
                <Text style={[styles.summaryValue, { color: Math.abs(remaining) < 0.01 ? colors.success : colors.danger }]}>
                  {formatINR(remaining)}
                </Text>
              </View>
            </View>

            <ScrollView style={styles.splitScroll}>
              {splits.map((s, idx) => (
                <View key={idx} style={[styles.splitCard, { borderColor: colors.border, backgroundColor: colors.bg }]}>
                  <View style={styles.splitRowHeader}>
                    <Text style={[styles.splitNumber, { color: colors.textMuted }]}>Part {idx + 1}</Text>
                    {splits.length > 2 && (
                      <Pressable onPress={() => handleRemoveSplitRow(idx)}>
                        <Ionicons name="trash-outline" size={18} color={colors.danger} />
                      </Pressable>
                    )}
                  </View>
                  <View style={styles.splitFields}>
                    <View style={styles.splitFieldWrap}>
                      <Text style={[styles.splitFieldLabel, { color: colors.textMuted }]}>Amount (₹)</Text>
                      <TextInput
                        style={[styles.splitInput, { color: colors.text, borderColor: colors.border, backgroundColor: colors.surface }]}
                        value={s.amount}
                        onChangeText={(v) => updateSplit(idx, 'amount', v)}
                        keyboardType="decimal-pad"
                        placeholder="0"
                        placeholderTextColor={colors.textFaint}
                      />
                    </View>
                    <View style={styles.splitFieldWrap}>
                      <Text style={[styles.splitFieldLabel, { color: colors.textMuted }]}>Note / EMI Label</Text>
                      <TextInput
                        style={[styles.splitInput, { color: colors.text, borderColor: colors.border, backgroundColor: colors.surface }]}
                        value={s.notes}
                        onChangeText={(v) => updateSplit(idx, 'notes', v)}
                        placeholder="e.g. Car EMI"
                        placeholderTextColor={colors.textFaint}
                      />
                    </View>
                  </View>

                  <Text style={[styles.splitFieldLabel, { color: colors.textMuted, marginTop: 8 }]}>Account / Loan</Text>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.accountChipsRow}>
                    {accounts.map((acc) => {
                      const selected = s.accountId === acc.id;
                      return (
                        <Pressable
                          key={acc.id}
                          style={[
                            styles.accChip,
                            { borderColor: selected ? colors.primary : colors.border, backgroundColor: selected ? colors.primaryMuted : colors.surface },
                          ]}
                          onPress={() => updateSplit(idx, 'accountId', acc.id)}
                        >
                          <Text style={[styles.accChipText, { color: selected ? colors.primary : colors.text }]}>{acc.name}</Text>
                        </Pressable>
                      );
                    })}
                  </ScrollView>
                </View>
              ))}

              <Pressable style={[styles.addPartBtn, { borderColor: colors.border }]} onPress={handleAddSplitRow}>
                <Ionicons name="add" size={18} color={colors.primary} />
                <Text style={[styles.addPartText, { color: colors.primary }]}>Add another part</Text>
              </Pressable>
            </ScrollView>

            <Pressable
              style={[styles.saveSplitBtn, { backgroundColor: colors.primary }]}
              onPress={handleSaveSplits}
              disabled={splitting}
            >
              <Text style={[styles.btnText, { color: colors.onPrimary }]}>{splitting ? 'Saving…' : 'Divide & Link'}</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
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
  detailRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', minHeight: 54, borderBottomWidth: 1 },
  noBorder: { borderBottomWidth: 0 },
  detailLabel: { fontFamily: fonts.sans, fontSize: 15 },
  detailValue: { fontFamily: fonts.sansMedium, fontSize: 15 },
  rowRight: { flexDirection: 'row', alignItems: 'center' },
  ml4: { marginLeft: 4 },
  flex: { flex: 1 },
  sectionLabel: { fontFamily: fonts.sansSemi, fontSize: 15, marginTop: 24, marginBottom: 10 },
  raw: { fontFamily: fonts.sans, fontSize: 14, lineHeight: 21 },
  actions: { flexDirection: 'row', gap: 10, marginTop: 28 },
  btn: { flex: 1, alignItems: 'center', paddingVertical: 16, borderRadius: 18 },
  btnText: { fontFamily: fonts.sansSemi, fontSize: 16 },
  splitNotice: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 14, borderRadius: 16, borderWidth: 1, marginBottom: 16 },
  splitNoticeText: { fontFamily: fonts.sans, fontSize: 14, flex: 1 },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', alignItems: 'center', padding: 20 },
  modalContent: { width: '100%', maxWidth: 420, borderRadius: 24, padding: 22 },
  modalTitle: { fontFamily: fonts.serif, fontSize: 24, marginBottom: 8 },
  modalNote: { fontFamily: fonts.sans, fontSize: 13, lineHeight: 18, marginBottom: 16 },
  modalScroll: { maxHeight: 260 },
  pickerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 14, borderBottomWidth: 1 },
  pickerText: { fontFamily: fonts.sansMedium, fontSize: 16 },
  pickerKind: { fontFamily: fonts.sans, fontSize: 12, marginTop: 2 },
  splitModalContent: { width: '100%', maxWidth: 500, maxHeight: '90%', borderRadius: 24, padding: 20 },
  splitHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 },
  splitSummaryCard: { flexDirection: 'row', justifyContent: 'space-around', padding: 12, borderRadius: 14, borderWidth: 1, marginBottom: 14 },
  splitSummaryItem: { alignItems: 'center' },
  summaryLabel: { fontFamily: fonts.sans, fontSize: 12 },
  summaryValue: { fontFamily: fonts.sansSemi, fontSize: 16, marginTop: 2 },
  splitScroll: { maxHeight: 340 },
  splitCard: { padding: 12, borderRadius: 14, borderWidth: 1, marginBottom: 12 },
  splitRowHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  splitNumber: { fontFamily: fonts.sansSemi, fontSize: 13 },
  splitFields: { flexDirection: 'row', gap: 10 },
  splitFieldWrap: { flex: 1 },
  splitFieldLabel: { fontFamily: fonts.sans, fontSize: 12, marginBottom: 4 },
  splitInput: { borderWidth: 1, borderRadius: 10, padding: 10, fontFamily: fonts.sans, fontSize: 15 },
  accountChipsRow: { flexDirection: 'row', marginTop: 4 },
  accChip: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 12, borderWidth: 1, marginRight: 8 },
  accChipText: { fontFamily: fonts.sansMedium, fontSize: 13 },
  addPartBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 12, borderRadius: 14, borderWidth: 1, borderStyle: 'dashed', marginBottom: 14 },
  addPartText: { fontFamily: fonts.sansMedium, fontSize: 14 },
  saveSplitBtn: { paddingVertical: 16, borderRadius: 18, alignItems: 'center', marginTop: 8 },
});

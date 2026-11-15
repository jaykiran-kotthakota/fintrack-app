import React, { useState, useEffect } from 'react';
import { useDialog } from '../components/Dialog';
import { View, Text, StyleSheet, TextInput, Pressable, ScrollView, KeyboardAvoidingView, Platform, Modal } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import DateTimePicker from '@react-native-community/datetimepicker';
import { useTheme } from '../theme/ThemeContext';
import { fonts } from '../theme/fonts';
import { CATEGORY_LIST } from '../theme/categoryIcons';
import { Card, Chip, Segmented } from '../components/ui';
import { CURRENCIES } from '../utils/format';
import { addManualTransaction, updateTransaction } from '../services/firebase';
import { getAllCategories, addCustomCategory, subscribeCategoryChanges } from '../services/categories';
import { useAccounts } from '../services/useAccounts';
import { describeError } from '../utils/errors';

const TYPE_OPTIONS = [
  { value: 'debit', label: 'Spent' },
  { value: 'credit', label: 'Received' },
];

export default function AddTransactionScreen({ route, navigation }) {
  const { colors, currency: entryCurrency } = useTheme();
  const { notify } = useDialog();
  const { accounts } = useAccounts(navigation);
  const editTransaction = route.params?.transaction;
  // An edited payment keeps the currency it was recorded in; new ones use the picked currency (I13)
  const currency = editTransaction ? editTransaction.currency || 'INR' : entryCurrency;

  const [type, setType] = useState(editTransaction?.type || 'debit');
  const [amount, setAmount] = useState(editTransaction ? editTransaction.amount.toString() : '');
  const [merchant, setMerchant] = useState(editTransaction?.merchant || '');
  const [category, setCategory] = useState(editTransaction?.category || CATEGORY_LIST[0]);
  const [selectedAccountId, setSelectedAccountId] = useState(editTransaction?.accountId || null);
  const [date, setDate] = useState(editTransaction ? new Date(editTransaction.date) : new Date());
  const [notes, setNotes] = useState(editTransaction?.notes || '');
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [saving, setSaving] = useState(false);

  const [allCategories, setAllCategories] = useState(CATEGORY_LIST);
  const [showAddCategoryModal, setShowAddCategoryModal] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState('');

  // Apply updated categories, keeping edited transaction's category visible
  const applyCategories = (all) => {
    const list = editTransaction && !all.includes(editTransaction.category)
      ? [...all, editTransaction.category]
      : all;
    setAllCategories(list);
  };

  useEffect(() => {
    getAllCategories().then((all) => {
      applyCategories(all);
      if (!editTransaction && all.length) setCategory(all[0]);
    });

    // Stay in sync when categories are changed elsewhere (e.g. Profile)
    const unsubscribe = subscribeCategoryChanges(applyCategories);
    return unsubscribe;
  }, []);

  const handleAddCategory = async () => {
    const success = await addCustomCategory(newCategoryName);
    if (success) {
      setAllCategories(prev => [...prev, newCategoryName.trim()]);
      setCategory(newCategoryName.trim());
      setNewCategoryName('');
      setShowAddCategoryModal(false);
    } else {
      notify({ title: 'Can\'t add that category', message: 'It\'s empty or already in your list.' });
    }
  };

  const [fieldErrors, setFieldErrors] = useState({});

  const handleSave = async () => {
    const parsed = parseFloat(amount);
    const errs = {
      amount: !parsed || parsed <= 0 ? 'Enter an amount above 0.' : null,
      merchant: !merchant.trim() ? `Enter who this was ${type === 'credit' ? 'from' : 'paid to'}.` : null,
    };
    setFieldErrors(errs);
    if (errs.amount || errs.merchant) return;
    setSaving(true);
    try {
      const data = {
        amount: parsed,
        type,
        merchant: merchant.trim(),
        category,
        currency,
        notes: notes.trim(),
        accountId: selectedAccountId || null,
        bank: editTransaction?.bank || 'Manual',
        raw: editTransaction?.raw || 'Manually added/edited',
        date: date.getTime(),
      };

      if (editTransaction?.id) {
        await updateTransaction(editTransaction.id, data);
      } else {
        await addManualTransaction(data);
      }
      navigation.goBack();
    } catch (err) {
      notify({ title: 'Couldn\'t save', message: describeError(err, 'Saving this transaction') });
    } finally {
      setSaving(false);
    }
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.bg }]}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          <View style={styles.header}>
            <Text style={[styles.title, { color: colors.text }]}>{editTransaction ? 'Edit payment' : 'New payment'}</Text>
            <Pressable accessibilityLabel="Close" onPress={() => navigation.goBack()} hitSlop={4} style={[styles.close, { borderColor: colors.border, backgroundColor: colors.surface }]}>
              <Ionicons name="close" size={22} color={colors.text} />
            </Pressable>
          </View>

          <Text style={[styles.groupLabel, { color: colors.textMuted }]}>Amount & type</Text>
          <Card style={styles.amountCard}>
          <Segmented options={TYPE_OPTIONS} value={type} onChange={setType} />

          <View style={styles.amountRow}>
            <Text style={[styles.currency, { color: colors.textMuted }]}>{CURRENCIES.find((c) => c.code === currency)?.symbol.trim()}</Text>
            <TextInput
              style={[styles.amountInput, { color: colors.text }]}
              value={amount}
              onChangeText={setAmount}
              keyboardType="decimal-pad"
              placeholder="0"
              placeholderTextColor={colors.textFaint}
              autoFocus={!editTransaction}
            />
          </View>
          {fieldErrors.amount ? <Text style={[styles.fieldError, { color: colors.danger, textAlign: 'center' }]}>{fieldErrors.amount}</Text> : null}
          </Card>

          <Text style={[styles.groupLabel, { color: colors.textMuted }]}>Details</Text>
          <Card style={styles.fields}>
            <View style={[styles.field, { borderBottomWidth: 1, borderBottomColor: colors.border }]}>
              <Text style={[styles.fieldLabel, { color: colors.textMuted }]}>{type === 'credit' ? 'From' : 'Paid to'}</Text>
              <TextInput
                style={[styles.fieldInput, { color: colors.text }]}
                value={merchant}
                onChangeText={setMerchant}
                placeholder="Person, shop or bank"
                placeholderTextColor={colors.textFaint}
                onBlur={() => setFieldErrors((e) => ({ ...e, merchant: merchant.trim() ? null : e.merchant }))}
              />
            </View>
            {fieldErrors.merchant ? <Text style={[styles.fieldError, { color: colors.danger }]}>{fieldErrors.merchant}</Text> : null}
            <Pressable style={[styles.field, { borderBottomWidth: 1, borderBottomColor: colors.border }]} onPress={() => setShowDatePicker(true)}>
              <Text style={[styles.fieldLabel, { color: colors.textMuted }]}>Date</Text>
              <Text style={[styles.fieldInput, { color: colors.text }]}>
                {date.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}
              </Text>
              <Ionicons name="chevron-forward" size={16} color={colors.textMuted} />
            </Pressable>
            <View style={styles.field}>
              <Text style={[styles.fieldLabel, { color: colors.textMuted }]}>Notes</Text>
              <TextInput
                style={[styles.fieldInput, { color: colors.text }]}
                value={notes}
                onChangeText={setNotes}
                placeholder="What was this for?"
                placeholderTextColor={colors.textFaint}
              />
            </View>
          </Card>

          {showDatePicker && (
            <DateTimePicker
              value={date}
              mode="date"
              display="default"
              onChange={(event, selectedDate) => {
                setShowDatePicker(false);
                if (selectedDate) setDate(selectedDate);
              }}
            />
          )}

          <Text style={[styles.groupLabel, { color: colors.textMuted }]}>Category</Text>
          <Card style={styles.categoryCard}>
          <View style={styles.chipWrap}>
            {allCategories.map((cat) => (
              <View key={cat} style={styles.chipCell}>
                <Chip label={cat} active={cat === category} onPress={() => setCategory(cat)} />
              </View>
            ))}
            <View style={styles.chipCell}>
              <Chip label="+ New" onPress={() => setShowAddCategoryModal(true)} />
            </View>
          </View>
          </Card>

          {accounts.length > 0 && (
            <>
              <Text style={[styles.groupLabel, { color: colors.textMuted }]}>Link to Account / Loan / EMI</Text>
              <Card style={styles.categoryCard}>
                <View style={styles.chipWrap}>
                  <View style={styles.chipCell}>
                    <Chip label="None" active={!selectedAccountId} onPress={() => setSelectedAccountId(null)} />
                  </View>
                  {accounts.map((acc) => (
                    <View key={acc.id} style={styles.chipCell}>
                      <Chip label={acc.name} active={selectedAccountId === acc.id} onPress={() => setSelectedAccountId(acc.id)} />
                    </View>
                  ))}
                </View>
              </Card>
            </>
          )}
        </ScrollView>

        <View style={styles.footer}>
          <Pressable
            style={({ pressed }) => [styles.saveBtn, { backgroundColor: colors.primary }, (pressed || saving) && { opacity: 0.85 }]}
            onPress={handleSave}
            disabled={saving}
          >
            <Text style={[styles.saveText, { color: colors.onPrimary }]}>{saving ? 'Saving…' : 'Save'}</Text>
          </Pressable>
        </View>
      </KeyboardAvoidingView>

      <Modal visible={showAddCategoryModal} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { backgroundColor: colors.surface }]}>
            <Text style={[styles.modalTitle, { color: colors.text }]}>New category</Text>
            <TextInput
              style={[styles.modalInput, { color: colors.text, backgroundColor: colors.bg, borderColor: colors.border }]}
              value={newCategoryName}
              onChangeText={setNewCategoryName}
              placeholder="Category name"
              placeholderTextColor={colors.textFaint}
              autoFocus
            />
            <View style={styles.modalActions}>
              <Pressable style={styles.modalBtn} onPress={() => { setShowAddCategoryModal(false); setNewCategoryName(''); }}>
                <Text style={[styles.modalBtnText, { color: colors.textMuted }]}>Cancel</Text>
              </Pressable>
              <Pressable style={[styles.modalBtn, { backgroundColor: colors.primary }]} onPress={handleAddCategory}>
                <Text style={[styles.modalBtnText, { color: colors.onPrimary }]}>Add</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scroll: { paddingHorizontal: 24, paddingTop: 16, paddingBottom: 24, maxWidth: 600, width: '100%', alignSelf: 'center' },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20 },
  title: { fontFamily: fonts.serif, fontSize: 32 },
  close: { width: 44, height: 44, borderRadius: 20, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  amountRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', marginVertical: 20 },
  currency: { fontFamily: fonts.serif, fontSize: 44, marginRight: 4 },
  amountInput: { fontFamily: fonts.serif, fontSize: 64, minWidth: 80, textAlign: 'center', padding: 0, outlineStyle: 'none' },
  fields: { paddingVertical: 0, paddingHorizontal: 18 },
  groupLabel: { fontFamily: fonts.sansSemi, fontSize: 13, marginTop: 20, marginBottom: 8 },
  amountCard: { padding: 12 },
  categoryCard: { padding: 12, paddingBottom: 4 },
  fieldError: { fontFamily: fonts.sans, fontSize: 13, marginTop: -4, marginBottom: 10 },
  field: { flexDirection: 'row', alignItems: 'center', minHeight: 56 },
  fieldLabel: { fontFamily: fonts.sans, fontSize: 15, width: 72 },
  fieldInput: { flex: 1, fontFamily: fonts.sans, fontSize: 16, paddingVertical: 14, outlineStyle: 'none' },
  sectionLabel: { fontFamily: fonts.sansSemi, fontSize: 15, marginTop: 28, marginBottom: 12 },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap' },
  chipCell: { marginBottom: 8 },
  footer: { paddingHorizontal: 24, paddingBottom: 16, paddingTop: 8, maxWidth: 600, width: '100%', alignSelf: 'center' },
  saveBtn: { borderRadius: 18, paddingVertical: 18, alignItems: 'center' },
  saveText: { fontFamily: fonts.sansBold, fontSize: 16 },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'center', alignItems: 'center', padding: 24 },
  modalContent: { width: '100%', maxWidth: 400, borderRadius: 24, padding: 24 },
  modalTitle: { fontFamily: fonts.serif, fontSize: 26, marginBottom: 16 },
  modalInput: { borderWidth: 1, borderRadius: 14, padding: 14, fontFamily: fonts.sans, fontSize: 16, marginBottom: 20 },
  modalActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 8 },
  modalBtn: { paddingVertical: 12, paddingHorizontal: 20, borderRadius: 14 },
  modalBtnText: { fontFamily: fonts.sansSemi, fontSize: 15 },
});

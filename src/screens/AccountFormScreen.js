import React, { useState } from 'react';
import { View, Text, StyleSheet, TextInput, Pressable, ScrollView, KeyboardAvoidingView, Platform } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../theme/ThemeContext';
import { fonts } from '../theme/fonts';
import { Card, Chip } from '../components/ui';
import { saveAccount, deleteAccount } from '../services/accounts';
import { useDialog } from '../components/Dialog';
import { describeError } from '../utils/errors';

export const KIND_OPTIONS = [
  { value: 'bank', label: 'Bank account' },
  { value: 'savings', label: 'Savings' },
  { value: 'card', label: 'Credit card' },
  { value: 'loan', label: 'Loan' },
  { value: 'lent', label: 'Money lent' },
  { value: 'borrowed', label: 'Money borrowed' },
];

const num = (s) => {
  const n = parseFloat(String(s ?? '').replace(/,/g, ''));
  return Number.isFinite(n) ? n : undefined;
};
const str = (v) => (v == null ? '' : String(v));

export default function AccountFormScreen({ route, navigation }) {
  const { colors } = useTheme();
  const initial = route.params?.account || route.params?.prefill || {};
  const editing = !!route.params?.account;
  const [kind, setKind] = useState(initial.kind || 'bank');
  const [f, setF] = useState({
    name: str(initial.name), last4: str(initial.last4), person: str(initial.person),
    balance: str(initial.openingBalance), target: str(initial.target), principal: str(initial.principal),
    interestRate: str(initial.interestRate), emi: str(initial.emi), dueDay: str(initial.dueDay), dueDate: str(initial.dueDate),
  });
  const { confirm, notify } = useDialog();
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const set = (k) => (v) => setF((o) => ({ ...o, [k]: v }));

  const isPerson = kind === 'lent' || kind === 'borrowed';
  const owed = kind === 'loan' || kind === 'card' || kind === 'borrowed';

  const handleDelete = async () => {
    const ok = await confirm({
      title: 'Delete account?',
      message: `Delete ${initial.name}? Transactions linked to this account won't be deleted, but they'll no longer be linked.`,
      confirmLabel: 'Delete',
      destructive: true,
    });
    if (!ok) return;
    setDeleting(true);
    try {
      await deleteAccount(initial.id);
      navigation.goBack();
    } catch (err) {
      setDeleting(false);
      notify({ title: "Couldn't delete account", message: describeError(err, 'Deleting this account') });
    }
  };

  const handleSave = async () => {
    const name = (isPerson ? f.person || f.name : f.name).trim();
    if (!name) { setError(isPerson ? 'Enter a name for the person.' : 'Enter a name for this account.'); return; }
    setError(null);
    setSaving(true);
    try {
      const openingBalance = num(f.balance) ?? (kind === 'loan' ? num(f.principal) : undefined) ?? 0;
      await saveAccount({
        ...(editing ? initial : {}),
        kind,
        name,
        last4: f.last4.trim() || undefined,
        person: isPerson ? name : undefined,
        openingBalance,
        ...(editing && num(f.balance) !== initial.openingBalance ? { openingAt: new Date().toISOString() } : {}),
        target: kind === 'savings' ? num(f.target) : undefined,
        principal: kind === 'loan' ? num(f.principal) : undefined,
        interestRate: kind === 'loan' ? num(f.interestRate) : undefined,
        emi: kind === 'loan' ? num(f.emi) : undefined,
        dueDay: kind === 'loan' || kind === 'card' ? num(f.dueDay) : undefined,
        dueDate: isPerson ? f.dueDate.trim() || undefined : undefined,
      });
      navigation.goBack();
    } catch (err) {
      setError(describeError(err, 'Saving this account'));
    } finally {
      setSaving(false);
    }
  };

  const field = (label, key, placeholder, opts = {}) => (
    <View key={key} style={[styles.field, !opts.last && { borderBottomWidth: 1, borderBottomColor: colors.border }]}>
      <Text style={[styles.fieldLabel, { color: colors.textMuted }]}>{label}</Text>
      <TextInput
        style={[styles.fieldInput, { color: colors.text }]}
        value={f[key]}
        onChangeText={set(key)}
        placeholder={placeholder}
        placeholderTextColor={colors.textFaint}
        keyboardType={opts.numeric ? 'decimal-pad' : 'default'}
        maxLength={opts.maxLength}
      />
    </View>
  );

  const details = [
    !isPerson && field('Name', 'name', kind === 'loan' ? 'e.g. Car loan' : 'e.g. HDFC Savings'),
    isPerson && field('Person', 'person', 'Who'),
    (kind === 'bank' || kind === 'card' || kind === 'savings') && field('Last 4', 'last4', 'Last 4 digits', { numeric: true, maxLength: 4 }),
    kind === 'savings' && field('Goal', 'target', 'Target amount (optional)', { numeric: true }),
    kind === 'loan' && field('Principal', 'principal', 'Amount borrowed', { numeric: true }),
    kind === 'loan' && field('Interest', 'interestRate', '% per year', { numeric: true }),
    kind === 'loan' && field('EMI', 'emi', 'Monthly payment', { numeric: true }),
    (kind === 'loan' || kind === 'card') && field('Due day', 'dueDay', 'Day of month, e.g. 5', { numeric: true, maxLength: 2 }),
    isPerson && field('Due', 'dueDate', 'YYYY-MM-DD (optional)'),
  ].filter(Boolean);

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.bg }]}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          <View style={styles.header}>
            <Text style={[styles.title, { color: colors.text }]}>{editing ? 'Edit account' : 'New account'}</Text>
            <Pressable accessibilityLabel="Close" onPress={() => navigation.goBack()} hitSlop={4} style={[styles.close, { borderColor: colors.border, backgroundColor: colors.surface }]}>
              <Ionicons name="close" size={22} color={colors.text} />
            </Pressable>
          </View>

          <Text style={[styles.groupLabel, { color: colors.textMuted }]}>Type</Text>
          <Card style={styles.chipCard}>
            <View style={styles.chipWrap}>
              {KIND_OPTIONS.map((o) => (
                <View key={o.value} style={styles.chipCell}>
                  <Chip label={o.label} active={o.value === kind} onPress={() => setKind(o.value)} />
                </View>
              ))}
            </View>
          </Card>

          <Text style={[styles.groupLabel, { color: colors.textMuted }]}>Details</Text>
          <Card style={styles.fields}>{details}</Card>

          <Text style={[styles.groupLabel, { color: colors.textMuted }]}>Balance</Text>
          <Card style={styles.fields}>
            {field(owed ? 'Owed now' : kind === 'lent' ? 'Lent' : 'Today', 'balance', '0', { numeric: true, last: true })}
          </Card>
          <Text style={[styles.hint, { color: colors.textMuted }]}>
            {owed ? 'What you owe today. Payments you link to it bring it down.' : 'The balance today. Bank SMS with "Avl Bal" keep it up to date.'}
          </Text>
          {error ? <Text style={[styles.fieldError, { color: colors.danger }]}>{error}</Text> : null}
        </ScrollView>
        <View style={styles.footer}>
          <Pressable
            style={({ pressed }) => [styles.saveBtn, { backgroundColor: colors.primary }, (pressed || saving) && { opacity: 0.85 }]}
            onPress={handleSave}
            disabled={saving || deleting}
          >
            <Text style={[styles.saveText, { color: colors.onPrimary }]}>{saving ? 'Saving…' : 'Save'}</Text>
          </Pressable>
          {editing && (
            <Pressable
              style={({ pressed }) => [styles.deleteBtn, { borderColor: colors.border, backgroundColor: colors.surface }, (pressed || deleting) && { opacity: 0.85 }]}
              onPress={handleDelete}
              disabled={saving || deleting}
            >
              <Text style={[styles.deleteText, { color: colors.danger }]}>{deleting ? 'Deleting…' : 'Delete account'}</Text>
            </Pressable>
          )}
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scroll: { paddingHorizontal: 24, paddingTop: 16, paddingBottom: 24, maxWidth: 600, width: '100%', alignSelf: 'center' },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20 },
  title: { fontFamily: fonts.serif, fontSize: 32 },
  close: { width: 44, height: 44, borderRadius: 20, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  groupLabel: { fontFamily: fonts.sansSemi, fontSize: 13, marginTop: 20, marginBottom: 8 },
  chipCard: { padding: 12 },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap' },
  chipCell: { margin: 4 },
  fields: { paddingVertical: 0, paddingHorizontal: 18 },
  field: { flexDirection: 'row', alignItems: 'center', minHeight: 56 },
  fieldLabel: { fontFamily: fonts.sans, fontSize: 15, width: 88 },
  fieldInput: { flex: 1, fontFamily: fonts.sans, fontSize: 16, paddingVertical: 14, outlineStyle: 'none' },
  hint: { fontFamily: fonts.sans, fontSize: 13, marginTop: 8 },
  fieldError: { fontFamily: fonts.sans, fontSize: 14, marginTop: 12 },
  footer: { paddingHorizontal: 24, paddingBottom: 16, paddingTop: 8, maxWidth: 600, width: '100%', alignSelf: 'center' },
  saveBtn: { borderRadius: 18, paddingVertical: 18, alignItems: 'center' },
  saveText: { fontFamily: fonts.sansBold, fontSize: 16 },
  deleteBtn: { borderRadius: 18, borderWidth: 1, paddingVertical: 14, alignItems: 'center', marginTop: 10 },
  deleteText: { fontFamily: fonts.sansSemi, fontSize: 15 },
});

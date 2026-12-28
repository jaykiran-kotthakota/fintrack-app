import React, { useMemo, useState } from 'react';
import { View, Text, StyleSheet, TextInput, Pressable, ScrollView, KeyboardAvoidingView, Platform } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import DateTimePicker from '@react-native-community/datetimepicker';
import { useTheme } from '../theme/ThemeContext';
import { fonts } from '../theme/fonts';
import { Card, Chip } from '../components/ui';
import { saveInvestment, deleteInvestment } from '../services/investments';
import { useDialog } from '../components/Dialog';
import { describeError } from '../utils/errors';
import { formatINR } from '../utils/format';
import { INVESTMENT_TYPES, INVESTMENT_COLORS, todayStr, typeInfo, valuation } from '../utils/investments';

const num = (s) => {
  const n = parseFloat(String(s ?? '').replace(/,/g, ''));
  return Number.isFinite(n) ? n : undefined;
};
const str = (v) => (v == null ? '' : String(v));
const ISO = /^\d{4}-\d{2}-\d{2}$/;

// Field specs per type. group: what | amount | dates. kind: number (default) | date | choice | text.
const NAME = { key: 'name', label: 'Name', group: 'what', kind: 'text', error: 'Enter a name for this investment' };
const FIELDS = {
  stock: [
    { ...NAME, placeholder: 'e.g. Infosys' },
    { key: 'qty', label: 'Quantity', placeholder: 'Number of shares', group: 'amount', error: 'Enter how many shares you hold' },
    { key: 'avgPrice', label: 'Average price', placeholder: 'Price per share', group: 'amount', optional: true },
    { key: 'invested', label: 'Invested amount (optional)', placeholder: 'Total invested amount', group: 'amount', optional: true },
    { key: 'currentPrice', label: 'Current price (optional)', placeholder: "Today's price per share", group: 'amount', optional: true },
  ],
  mf: [
    { ...NAME, placeholder: 'e.g. Parag Parikh Flexi Cap' },
    { key: 'mode', label: 'How you invest', group: 'what', kind: 'choice', options: [['sip', 'SIP'], ['lumpsum', 'Lump sum'], ['both', 'Both']] },
    { key: 'sipAmount', label: 'SIP amount', placeholder: 'Monthly amount', group: 'amount', when: (f) => f.mode !== 'lumpsum', error: 'Enter your monthly SIP amount' },
    { key: 'lumpsum', label: 'Lump sum', placeholder: 'Amount invested at once', group: 'amount', when: (f) => f.mode !== 'sip', error: 'Enter the lump sum you invested' },
    { key: 'currentValue', label: 'Current value (optional)', placeholder: 'From your app or statement', group: 'amount', optional: true },
    { key: 'sipDay', label: 'SIP day', placeholder: 'Day of month, 1–31', group: 'dates', when: (f) => f.mode !== 'lumpsum', error: 'Enter the SIP day, 1 to 31', valid: (n) => Number.isInteger(n) && n >= 1 && n <= 31 },
    { key: 'startDate', label: 'Start date', group: 'dates', kind: 'date', error: 'Pick the start date' },
  ],
  fd: [
    { ...NAME, placeholder: 'e.g. SBI FD' },
    { key: 'principal', label: 'Amount deposited', placeholder: 'Principal', group: 'amount', error: 'Enter the amount you deposited' },
    { key: 'ratePct', label: 'Interest rate', placeholder: '% per year', group: 'dates', error: 'Enter the interest rate' },
    { key: 'startDate', label: 'Start date', group: 'dates', kind: 'date', error: 'Pick the start date' },
    { key: 'tenureMonths', label: 'Tenure', placeholder: 'Months', group: 'dates', error: 'Enter the tenure in months', valid: (n) => n > 0 },
    { key: 'compounding', label: 'Compounding', group: 'dates', kind: 'choice', options: [['quarterly', 'Quarterly'], ['monthly', 'Monthly'], ['yearly', 'Yearly']] },
  ],
  rd: [
    { ...NAME, placeholder: 'e.g. Post office RD' },
    { key: 'monthlyAmount', label: 'Monthly amount', placeholder: 'Paid every month', group: 'amount', error: 'Enter the monthly amount' },
    { key: 'ratePct', label: 'Interest rate', placeholder: '% per year', group: 'dates', error: 'Enter the interest rate' },
    { key: 'startDate', label: 'Start date', group: 'dates', kind: 'date', error: 'Pick the start date' },
    { key: 'tenureMonths', label: 'Tenure', placeholder: 'Months', group: 'dates', error: 'Enter the tenure in months', valid: (n) => n > 0 },
  ],
  gold: [
    { ...NAME, placeholder: 'e.g. Gold coins' },
    { key: 'grams', label: 'Grams', placeholder: 'Weight in grams', group: 'amount', error: 'Enter how many grams you hold' },
    { key: 'buyPricePerGram', label: 'Buy price per gram', placeholder: 'What you paid per gram', group: 'amount', error: 'Enter the price you paid per gram' },
    { key: 'currentPricePerGram', label: 'Current price per gram (optional)', placeholder: "Today's price per gram", group: 'amount', optional: true },
  ],
  retirement: [
    { ...NAME, placeholder: 'e.g. My PPF' },
    { key: 'kind', label: 'Scheme', group: 'what', kind: 'choice', options: [['PPF', 'PPF'], ['EPF', 'EPF'], ['NPS', 'NPS']] },
    { key: 'invested', label: 'Invested', placeholder: 'Total contributed', group: 'amount', error: 'Enter how much you have put in' },
    { key: 'currentValue', label: 'Current value', placeholder: 'From your passbook or statement', group: 'amount', error: 'Enter the current balance' },
  ],
  other: [
    { ...NAME, placeholder: 'e.g. Bonds' },
    { key: 'invested', label: 'Invested', placeholder: 'Amount invested', group: 'amount', error: 'Enter how much you invested' },
    { key: 'currentValue', label: 'Current value (optional)', placeholder: 'What it is worth now', group: 'amount', optional: true },
  ],
};
const DEFAULTS = { mode: 'sip', compounding: 'quarterly', kind: 'PPF' };
const GROUPS = [['what', 'What'], ['amount', 'Amount'], ['dates', 'Dates & rate']];
const VALUE_KEYS = ['currentPrice', 'currentValue', 'currentPricePerGram'];

export default function InvestmentFormScreen({ route, navigation }) {
  const { colors } = useTheme();
  const initial = route?.params?.investment || null;
  const [type, setType] = useState(initial?.type || route?.params?.type || null);
  const [f, setF] = useState(() => {
    const o = { ...DEFAULTS };
    if (initial) Object.keys(initial).forEach((k) => { o[k] = typeof initial[k] === 'number' ? str(initial[k]) : initial[k]; });
    return o;
  });
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState(null);
  const [savedBanner, setSavedBanner] = useState(null);
  const [saving, setSaving] = useState(false);
  const [picker, setPicker] = useState(null);
  const { confirm, notify } = useDialog();
  const ts = useMemo(() => StyleSheet.create({
    bg: { backgroundColor: colors.bg },
    surfaceBorder: { borderColor: colors.border, backgroundColor: colors.surface },
    text: { color: colors.text },
    muted: { color: colors.textMuted },
    danger: { color: colors.danger },
    success: { color: colors.success },
    primaryFill: { backgroundColor: colors.primary },
    primaryBorder: { borderColor: colors.primary },
    primaryText: { color: colors.primary },
    onPrimaryText: { color: colors.onPrimary },
  }), [colors]);
  const set = (k) => (v) => {
    setSavedBanner(null);
    setF((o) => ({ ...o, [k]: v }));
  };

  const fields = type ? FIELDS[type].filter((d) => !d.when || d.when(f)) : [];

  const liveSummary = useMemo(() => {
    if (!type || (type !== 'stock' && type !== 'mf')) return null;
    const draft = { type, ...f };
    ['qty', 'avgPrice', 'invested', 'currentPrice', 'sipAmount', 'lumpsum', 'currentValue', 'sipDay'].forEach((k) => {
      if (f[k] !== undefined && f[k] !== '') draft[k] = num(f[k]);
    });
    const v = valuation(draft);
    if (!v.invested && !v.current) return null;
    return v;
  }, [type, f]);

  const handleSave = async (addAnother = false) => {
    const errs = {};
    const out = { type };
    fields.forEach((d) => {
      const v = f[d.key];
      if (d.kind === 'text') {
        if (!str(v).trim()) errs[d.key] = d.error; else out[d.key] = str(v).trim();
      } else if (d.kind === 'choice') {
        out[d.key] = v;
      } else if (d.kind === 'date') {
        if (!ISO.test(str(v))) errs[d.key] = d.error; else out[d.key] = v;
      } else {
        const n = num(v);
        if (n == null) { if (!d.optional) errs[d.key] = d.error; } else if (n < 0 || (d.valid && !d.valid(n))) errs[d.key] = d.error || `Enter a valid ${d.label.toLowerCase()}`;
        else out[d.key] = n;
      }
    });
    if (type === 'stock' && out.avgPrice == null && out.invested == null) {
      errs.avgPrice = 'Enter the average price you paid per share';
    }
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setFormError(null);
    setSaving(true);
    try {
      const base = initial ? { ...initial } : {};
      FIELDS[type].forEach((d) => { if (!(d.key in out)) delete base[d.key]; });
      const changedValue = VALUE_KEYS.some((k) => out[k] != null && out[k] !== initial?.[k]);
      await saveInvestment({ ...base, ...out, ...(changedValue ? { valueUpdatedAt: new Date().toISOString() } : {}) });
      if (addAnother && !initial) {
        setF({ ...DEFAULTS });
        setErrors({});
        setSavedBanner(`${out.name} saved. Add another ${typeInfo(type).label.toLowerCase()} holding below.`);
      } else {
        navigation.goBack();
      }
    } catch (err) {
      setFormError(describeError(err, 'Saving this investment'));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    const ok = await confirm({ title: 'Delete investment?', message: `Delete ${initial.name}? This can't be undone.`, confirmLabel: 'Delete', destructive: true });
    if (!ok) return;
    try {
      await deleteInvestment(initial.id);
      navigation.goBack();
    } catch (err) {
      notify({ title: "Couldn't delete investment", message: describeError(err, 'Deleting this investment') });
    }
  };

  const renderField = (d, last) => {
    const err = errors[d.key];
    const rowStyle = [styles.field, !last && { borderBottomWidth: 1, borderBottomColor: colors.border }];
    let control;
    if (d.kind === 'choice') {
      control = (
        <View style={styles.chipWrap}>
          {d.options.map(([value, label]) => (
            <View key={value} style={styles.chipCell}><Chip label={label} active={f[d.key] === value} onPress={() => set(d.key)(value)} /></View>
          ))}
        </View>
      );
    } else if (d.kind === 'date' && Platform.OS !== 'web') {
      control = (
        <Pressable accessibilityRole="button" onPress={() => setPicker(d.key)} style={styles.dateBtn} hitSlop={6}>
          <Text style={[styles.fieldInput, { color: f[d.key] ? colors.text : colors.textMuted }]}>{f[d.key] || 'Pick a date'}</Text>
        </Pressable>
      );
    } else {
      control = (
        <TextInput
          style={[styles.fieldInput, { color: colors.text }]}
          value={str(f[d.key])}
          onChangeText={set(d.key)}
          placeholder={d.kind === 'date' ? 'YYYY-MM-DD' : d.placeholder}
          placeholderTextColor={colors.textMuted}
          keyboardType={d.kind === 'text' || d.kind === 'date' ? 'default' : 'decimal-pad'}
        />
      );
    }
    return (
      <View key={d.key} style={rowStyle}>
        <Text style={[styles.fieldLabel, { color: colors.textMuted }]}>{d.label}</Text>
        {control}
        {err ? <Text style={[styles.fieldError, { color: colors.danger }]}>{err}</Text> : null}
      </View>
    );
  };

  return (
    <SafeAreaView style={[styles.container, ts.bg]}>
      <KeyboardAvoidingView style={styles.container} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          <View style={styles.header}>
            {type && !initial ? (
              <Pressable accessibilityLabel="Back" onPress={() => { setType(null); setErrors({}); }} hitSlop={4} style={[styles.close, { borderColor: colors.border, backgroundColor: colors.surface }]}>
                <Ionicons name="chevron-back" size={22} color={colors.text} />
              </Pressable>
            ) : null}
            <Text style={[styles.title, { color: colors.text }]} numberOfLines={1}>
              {initial ? 'Edit investment' : type ? typeInfo(type).label : 'Add investment'}
            </Text>
            <Pressable accessibilityLabel="Close" onPress={() => navigation.goBack()} hitSlop={4} style={[styles.close, { borderColor: colors.border, backgroundColor: colors.surface }]}>
              <Ionicons name="close" size={22} color={colors.text} />
            </Pressable>
          </View>

          {!type ? (
            <>
              <Text style={[styles.groupLabel, { color: colors.textMuted }]}>What would you like to track?</Text>
              <View style={styles.grid}>
                {INVESTMENT_TYPES.map((t) => (
                  <Pressable key={t.key} accessibilityRole="button" onPress={() => setType(t.key)}
                    style={({ pressed }) => [styles.tile, { backgroundColor: colors.surface, borderColor: colors.border }, pressed && { opacity: 0.7 }]}>
                    <View style={[styles.tileIcon, { backgroundColor: INVESTMENT_COLORS[t.key] }]}>
                      <Ionicons name={t.icon} size={20} color="#fff" />
                    </View>
                    <Text style={[styles.tileText, { color: colors.text }]}>{t.label}</Text>
                  </Pressable>
                ))}
              </View>
            </>
          ) : (
            GROUPS.map(([g, label]) => {
              const list = fields.filter((d) => d.group === g);
              if (!list.length) return null;
              return (
                <View key={g}>
                  <Text style={[styles.groupLabel, { color: colors.textMuted }]}>{label}</Text>
                  <Card style={styles.fields}>{list.map((d, i) => renderField(d, i === list.length - 1))}</Card>
                </View>
              );
            })
          )}
          {savedBanner ? <Text style={[styles.savedBanner, ts.success]}>{savedBanner}</Text> : null}
          {liveSummary ? (
            <Card style={styles.previewCard}>
              <View style={styles.previewRow}>
                <View style={styles.container}>
                  <Text style={[styles.fieldLabel, ts.muted]}>Invested</Text>
                  <Text style={[styles.previewValue, ts.text]}>{formatINR(liveSummary.invested)}</Text>
                </View>
                <View style={styles.container}>
                  <Text style={[styles.fieldLabel, ts.muted]}>Current value</Text>
                  <Text style={[styles.previewValue, ts.text]}>{formatINR(liveSummary.current)}</Text>
                </View>
                {liveSummary.gain != null ? (
                  <View style={styles.container}>
                    <Text style={[styles.fieldLabel, ts.muted]}>Gain</Text>
                    <Text style={[styles.previewValue, liveSummary.gain >= 0 ? ts.success : ts.danger]}>
                      {`${liveSummary.gain < 0 ? '−' : '+'}${formatINR(Math.abs(liveSummary.gain))}`}
                    </Text>
                  </View>
                ) : null}
              </View>
            </Card>
          ) : null}
          {formError ? <Text style={[styles.formError, ts.danger]}>{formError}</Text> : null}

          {picker && (
            <DateTimePicker
              value={ISO.test(str(f[picker])) ? new Date(`${f[picker]}T00:00:00`) : new Date()}
              mode="date"
              display="default"
              onChange={(event, d) => {
                const key = picker;
                setPicker(null);
                if (d && event?.type !== 'dismissed') set(key)(todayStr(d));
              }}
            />
          )}
        </ScrollView>
        {type ? (
          <View style={styles.footer}>
            <Pressable
              accessibilityRole="button"
              style={({ pressed }) => [styles.saveBtn, ts.primaryFill, (pressed || saving) && styles.pressedBtn]}
              onPress={() => handleSave(false)}
              disabled={saving}
            >
              <Text style={[styles.saveText, ts.onPrimaryText]}>{saving ? 'Saving…' : 'Save'}</Text>
            </Pressable>
            {!initial ? (
              <Pressable
                accessibilityRole="button"
                style={({ pressed }) => [styles.anotherBtn, ts.primaryBorder, (pressed || saving) && styles.pressedBtn]}
                onPress={() => handleSave(true)}
                disabled={saving}
              >
                <Text style={[styles.anotherText, ts.primaryText]}>Save & add another</Text>
              </Pressable>
            ) : null}
            {initial ? (
              <Pressable accessibilityRole="button" onPress={handleDelete} style={styles.deleteBtn} hitSlop={6}>
                <Text style={[styles.deleteText, ts.danger]}>Delete investment</Text>
              </Pressable>
            ) : null}
          </View>
        ) : null}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scroll: { paddingHorizontal: 24, paddingTop: 16, paddingBottom: 24, maxWidth: 600, width: '100%', alignSelf: 'center' },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12, gap: 12 },
  title: { fontFamily: fonts.serif, fontSize: 28, flex: 1 },
  close: { width: 44, height: 44, borderRadius: 20, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  groupLabel: { fontFamily: fonts.sansSemi, fontSize: 13, marginTop: 20, marginBottom: 8 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -6 },
  tile: { width: '46%', margin: '2%', borderWidth: 1, borderRadius: 18, padding: 16, minHeight: 96, justifyContent: 'space-between' },
  tileIcon: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  tileText: { fontFamily: fonts.sansSemi, fontSize: 15, marginTop: 12 },
  fields: { paddingVertical: 0, paddingHorizontal: 18 },
  field: { paddingVertical: 12 },
  fieldLabel: { fontFamily: fonts.sans, fontSize: 13 },
  fieldInput: { fontFamily: fonts.sans, fontSize: 16, paddingVertical: 8, outlineStyle: 'none' },
  dateBtn: { minHeight: 44, justifyContent: 'center' },
  fieldError: { fontFamily: fonts.sans, fontSize: 13, marginTop: 2 },
  formError: { fontFamily: fonts.sans, fontSize: 14, marginTop: 12 },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', marginTop: 6 },
  chipCell: { marginRight: 8, marginBottom: 6 },
  footer: { paddingHorizontal: 24, paddingBottom: 16, paddingTop: 8, maxWidth: 600, width: '100%', alignSelf: 'center' },
  saveBtn: { borderRadius: 18, paddingVertical: 18, alignItems: 'center' },
  saveText: { fontFamily: fonts.sansBold, fontSize: 16 },
  anotherBtn: { borderRadius: 18, borderWidth: 1, paddingVertical: 14, alignItems: 'center', marginTop: 10 },
  anotherText: { fontFamily: fonts.sansSemi, fontSize: 15 },
  savedBanner: { fontFamily: fonts.sansMedium, fontSize: 14, marginTop: 12 },
  previewCard: { marginTop: 16, paddingVertical: 14 },
  previewRow: { flexDirection: 'row', gap: 12 },
  previewValue: { fontFamily: fonts.sansSemi, fontSize: 15, marginTop: 2 },
  pressedBtn: { opacity: 0.85 },
  deleteBtn: { alignItems: 'center', justifyContent: 'center', minHeight: 44, marginTop: 8 },
  deleteText: { fontFamily: fonts.sansSemi, fontSize: 15 },
});

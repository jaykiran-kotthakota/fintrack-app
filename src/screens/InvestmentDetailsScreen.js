import React, { useCallback, useEffect, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, Pressable, TextInput } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../theme/ThemeContext';
import { fonts } from '../theme/fonts';
import { Card } from '../components/ui';
import { listInvestments, updateInvestmentValue } from '../services/investments';
import { useDialog } from '../components/Dialog';
import { describeError } from '../utils/errors';
import { formatINR } from '../utils/format';
import { todayStr, typeInfo, valuation } from '../utils/investments';

// Which user-entered value "Update value" edits, per type.
const VALUE_FIELD = {
  stock: { key: 'currentPrice', placeholder: 'Current price per share' },
  mf: { key: 'currentValue', placeholder: 'Current value of your units' },
  gold: { key: 'currentPricePerGram', placeholder: 'Current price per gram' },
  retirement: { key: 'currentValue', placeholder: 'Current balance' },
  other: { key: 'currentValue', placeholder: 'Current value' },
};

const niceDate = (iso) => new Date(`${iso}T00:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });

export function updatedAgo(at, now = Date.now()) {
  if (!at) return 'Value not updated yet';
  const days = Math.floor((now - new Date(at).getTime()) / 86400000);
  if (days <= 0) return 'Value updated today';
  if (days === 1) return 'Value updated yesterday';
  return `Value updated ${days} days ago`;
}

export default function InvestmentDetailsScreen({ route, navigation }) {
  const { colors } = useTheme();
  const type = route?.params?.type;
  const [items, setItems] = useState([]);
  const load = useCallback(async () => {
    try { setItems((await listInvestments()).filter((i) => i.type === type && !i.closed)); } catch { /* cached list stays */ }
  }, [type]);
  useEffect(() => {
    load();
    return navigation?.addListener?.('focus', load);
  }, [navigation, load]);

  const info = typeInfo(type);
  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.bg }]}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={styles.header}>
          <Text style={[styles.title, { color: colors.text }]} numberOfLines={1}>{info.label}</Text>
          <Pressable accessibilityLabel="Close" onPress={() => navigation.goBack()} hitSlop={4} style={[styles.close, { borderColor: colors.border, backgroundColor: colors.surface }]}>
            <Ionicons name="close" size={22} color={colors.text} />
          </Pressable>
        </View>
        {items.length === 0 ? (
          <Text style={[styles.meta, { color: colors.textMuted }]}>Nothing here yet.</Text>
        ) : (
          items.map((inv) => (
            <Holding key={inv.id} inv={inv} onSaved={load} onEdit={() => navigation.navigate('InvestmentForm', { investment: inv })} />
          ))
        )}
      </ScrollView>
      <View style={styles.footer}>
        <Pressable accessibilityRole="button" onPress={() => navigation.navigate('InvestmentForm', { type })}
          style={({ pressed }) => [styles.primaryBtn, { backgroundColor: colors.primary }, pressed && { opacity: 0.85 }]}>
          <Text style={[styles.primaryText, { color: colors.onPrimary }]}>{`Add ${info.label.toLowerCase()}`}</Text>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

function Holding({ inv, onEdit, onSaved }) {
  const { colors } = useTheme();
  const { notify } = useDialog();
  const v = valuation(inv, todayStr());
  const vf = VALUE_FIELD[inv.type];
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState('');
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);

  const save = async () => {
    const n = parseFloat(value.replace(/,/g, ''));
    if (!Number.isFinite(n) || n < 0) { setError('Enter the current value as a number'); return; }
    setError(null);
    setSaving(true);
    try {
      await updateInvestmentValue(inv.id, { [vf.key]: n });
      setEditing(false);
      setValue('');
      onSaved?.();
    } catch (err) {
      notify({ title: "Couldn't update value", message: describeError(err, 'Updating this value') });
    } finally {
      setSaving(false);
    }
  };

  const gainColor = v.gain == null ? colors.textMuted : v.gain >= 0 ? colors.success : colors.danger;
  const gainText = v.gain == null ? '—' : `${v.gain < 0 ? '−' : '+'}${formatINR(Math.abs(v.gain))}${v.gainPct != null ? ` (${v.gainPct.toFixed(1)}%)` : ''}`;
  const lines = [];
  if (inv.type === 'stock') {
    const qty = Number(inv.qty) || 0;
    const avg = inv.avgPrice != null ? inv.avgPrice : qty ? v.invested / qty : null;
    const parts = [`${qty} ${qty === 1 ? 'stock' : 'stocks'}`];
    if (avg != null) parts.push(`Avg ${formatINR(avg)}`);
    if (inv.currentPrice != null) parts.push(`Present ${formatINR(inv.currentPrice)}`);
    lines.push(parts.join(' · '));
  }
  if (inv.type === 'mf') {
    if (inv.mode !== 'lumpsum' && inv.sipAmount) lines.push(`SIP ${formatINR(inv.sipAmount)}/mo (day ${inv.sipDay || 1})`);
    else if (inv.lumpsum) lines.push(`Lump sum ${formatINR(inv.lumpsum)}`);
  }
  if (inv.type === 'fd' || inv.type === 'rd') {
    lines.push(`${v.matured ? 'Matured on' : 'Matures'} ${niceDate(v.maturityDate)} · ${formatINR(v.maturityValue)}`);
  }
  if (inv.type === 'mf' && v.nextSipDate) lines.push(`${v.installments} instalments paid · next SIP ${niceDate(v.nextSipDate)}`);
  if (vf) lines.push(updatedAgo(inv.valueUpdatedAt));

  return (
    <Card style={styles.card}>
      <Pressable accessibilityRole="button" onPress={onEdit} style={({ pressed }) => [pressed && styles.pressed]}>
        <View style={styles.rowTop}>
          <Text style={[styles.name, { color: colors.text }]} numberOfLines={1}>{inv.name}</Text>
          {v.matured ? (
            <View style={[styles.badge, { backgroundColor: colors.success }]}>
              <Text style={[styles.badgeText, { color: colors.onPrimary }]}>Matured</Text>
            </View>
          ) : null}
        </View>
        <View style={styles.stats}>
          <Stat label="Invested" value={formatINR(v.invested)} />
          <Stat label="Current" value={formatINR(v.current)} />
          <Stat label="Gain" value={gainText} color={gainColor} />
        </View>
        {lines.map((l) => <Text key={l} style={[styles.meta, { color: colors.textMuted }]}>{l}</Text>)}
      </Pressable>
      {vf ? (
        editing ? (
          <View style={styles.updateRow}>
            <TextInput
              style={[styles.input, { color: colors.text, borderColor: error ? colors.danger : colors.border }]}
              value={value}
              onChangeText={setValue}
              placeholder={vf.placeholder}
              placeholderTextColor={colors.textMuted}
              keyboardType="decimal-pad"
              autoFocus
            />
            <Pressable accessibilityRole="button" onPress={save} disabled={saving} style={styles.textBtn} hitSlop={6}>
              <Text style={[styles.textBtnLabel, { color: colors.primary }]}>{saving ? 'Saving…' : 'Save value'}</Text>
            </Pressable>
          </View>
        ) : (
          <Pressable accessibilityRole="button" onPress={() => setEditing(true)} style={styles.textBtn} hitSlop={6}>
            <Text style={[styles.textBtnLabel, { color: colors.primary }]}>Update value</Text>
          </Pressable>
        )
      ) : null}
      {error ? <Text style={[styles.error, { color: colors.danger }]}>{error}</Text> : null}
    </Card>
  );
}

function Stat({ label, value, color }) {
  const { colors } = useTheme();
  return (
    <View style={styles.flex}>
      <Text style={[styles.statLabel, { color: colors.textMuted }]}>{label}</Text>
      <Text style={[styles.statValue, { color: color || colors.text }]}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scroll: { paddingHorizontal: 24, paddingTop: 16, paddingBottom: 24, maxWidth: 720, width: '100%', alignSelf: 'center' },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16, gap: 12 },
  title: { fontFamily: fonts.serif, fontSize: 28, flex: 1 },
  close: { width: 44, height: 44, borderRadius: 20, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  flex: { flex: 1 },
  card: { marginBottom: 12, paddingVertical: 16 },
  rowTop: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  name: { fontFamily: fonts.sansSemi, fontSize: 16, flex: 1 },
  badge: { borderRadius: 10, paddingHorizontal: 8, paddingVertical: 3 },
  badgeText: { fontFamily: fonts.sansSemi, fontSize: 13 },
  stats: { flexDirection: 'row', marginTop: 12, gap: 8 },
  statLabel: { fontFamily: fonts.sans, fontSize: 13 },
  statValue: { fontFamily: fonts.sansMedium, fontSize: 15, marginTop: 2 },
  meta: { fontFamily: fonts.sans, fontSize: 13, marginTop: 8 },
  updateRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 8 },
  input: { flex: 1, borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, minHeight: 44, fontFamily: fonts.sans, fontSize: 15, outlineStyle: 'none' },
  textBtn: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start', marginTop: 4 },
  textBtnLabel: { fontFamily: fonts.sansSemi, fontSize: 15 },
  error: { fontFamily: fonts.sans, fontSize: 13, marginTop: 4 },
  footer: { paddingHorizontal: 24, paddingBottom: 16, paddingTop: 8, maxWidth: 720, width: '100%', alignSelf: 'center' },
  primaryBtn: { borderRadius: 18, paddingVertical: 18, alignItems: 'center' },
  primaryText: { fontFamily: fonts.sansBold, fontSize: 16 },
  pressed: { opacity: 0.6 },
});

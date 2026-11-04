import React, { useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, StyleSheet, Pressable, FlatList, ActivityIndicator, TextInput } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../theme/ThemeContext';
import { fonts } from '../theme/fonts';
import { Avatar } from '../components/ui';
import PdfTextReader from '../components/PdfTextReader';
import { IMPORT_KINDS, importSpreadsheet, importScreenshots, pickPdf, withStableIds } from '../services/importer';
import { fromText } from '../utils/statementParser';
import { categorize } from '../utils/categorizer';
import { fetchTransactions, syncTransactions } from '../services/firebase';
import { dayKey, dayLabel, formatINR, signedINR } from '../utils/format';

// step: picking | reading | password | review | saving | error
export default function ImportScreen({ route, navigation }) {
  const { kind } = route.params;
  const { colors } = useTheme();
  const [step, setStep] = useState('picking');
  const [error, setError] = useState('');
  const [fileName, setFileName] = useState('');
  const [items, setItems] = useState([]); // { tx, selected, duplicate }
  const [password, setPassword] = useState('');
  const [wrongPassword, setWrongPassword] = useState(false);
  const pdf = useRef(null);
  const pdfFile = useRef(null);
  const pdfReady = useRef(false);

  const fail = (e) => {
    setError(e?.message || String(e));
    setStep('error');
  };

  // Flags rows that match an existing transaction (same day, amount and direction)
  const review = async (name, parsed) => {
    if (!parsed.length) {
      fail(new Error('No transactions found in this file. If it\'s a scanned PDF, try screenshots instead.'));
      return;
    }
    const existing = await fetchTransactions().catch(() => []);
    const keys = new Set(existing.map((t) => `${dayKey(t.date)}_${Math.round(t.amount * 100)}_${t.type}`));
    const txs = withStableIds(parsed).map((t) => ({ ...t, category: categorize(t) }));
    setFileName(name);
    setItems(txs
      .sort((a, b) => b.date - a.date)
      .map((tx) => {
        const duplicate = keys.has(`${dayKey(tx.date)}_${Math.round(tx.amount * 100)}_${tx.type}`);
        return { tx, duplicate, selected: !duplicate };
      }));
    setStep('review');
  };

  const start = async () => {
    setStep('picking');
    try {
      if (kind === 'sheet') {
        const res = await importSpreadsheet();
        if (!res) return navigation.goBack();
        await review(res.name, res.transactions);
      } else if (kind === 'screenshot') {
        const res = await importScreenshots();
        if (!res) return navigation.goBack();
        setStep('reading');
        await review(res.name, res.transactions);
      } else {
        const file = await pickPdf();
        if (!file) return navigation.goBack();
        pdfFile.current = file;
        setFileName(file.name);
        setStep('reading');
        if (pdfReady.current) pdf.current.read(file.base64);
      }
    } catch (e) {
      fail(e);
    }
  };

  useEffect(() => { start(); }, []);

  const onPdfReady = () => {
    pdfReady.current = true;
    if (pdfFile.current) pdf.current.read(pdfFile.current.base64);
  };

  const submitPassword = () => {
    setStep('reading');
    pdf.current.read(pdfFile.current.base64, password);
  };

  const selected = items.filter((i) => i.selected);
  const dupCount = items.filter((i) => i.duplicate).length;
  const totals = useMemo(() => selected.reduce((acc, { tx }) => {
    acc[tx.type] += tx.amount;
    return acc;
  }, { debit: 0, credit: 0 }), [items]);

  const toggle = (index) => setItems((prev) => prev.map((it, i) => (i === index ? { ...it, selected: !it.selected } : it)));
  const flipType = (index) => setItems((prev) => prev.map((it, i) => (i === index
    ? { ...it, tx: { ...it.tx, type: it.tx.type === 'debit' ? 'credit' : 'debit' } }
    : it)));
  const setAll = (value) => setItems((prev) => prev.map((it) => ({ ...it, selected: value })));

  const save = async () => {
    setStep('saving');
    try {
      await syncTransactions(selected.map(({ tx }) => ({ ...tx, source: `import_${kind}` })));
      navigation.navigate('Main', { screen: 'Transactions' });
    } catch (e) {
      fail(e);
    }
  };

  const meta = IMPORT_KINDS[kind];

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.bg }]}>
      {kind === 'pdf' && (
        <PdfTextReader
          ref={pdf}
          onReady={onPdfReady}
          onText={(text) => review(pdfFile.current.name, fromText(text, 'Statement')).catch(fail)}
          onPassword={(wrong) => { setWrongPassword(wrong); setStep('password'); }}
          onError={fail}
        />
      )}

      <View style={styles.header}>
        <View style={{ flex: 1 }}>
          <Text style={[styles.title, { color: colors.text }]}>Import</Text>
          <Text style={[styles.sub, { color: colors.textMuted }]} numberOfLines={1}>{fileName || meta.title}</Text>
        </View>
        <Pressable onPress={() => navigation.goBack()} style={[styles.close, { borderColor: colors.border, backgroundColor: colors.surface }]}>
          <Ionicons name="close" size={22} color={colors.text} />
        </Pressable>
      </View>

      {(step === 'picking' || step === 'reading' || step === 'saving') && (
        <View style={styles.center}>
          <ActivityIndicator color={colors.primary} />
          <Text style={[styles.centerText, { color: colors.textMuted }]}>
            {step === 'saving' ? `Saving ${selected.length} transactions…` : step === 'reading' ? 'Reading your transactions…' : 'Choose a file to import'}
          </Text>
        </View>
      )}

      {step === 'password' && (
        <View style={styles.body}>
          <Text style={[styles.h2, { color: colors.text }]}>This PDF is locked</Text>
          <Text style={[styles.centerText, { color: colors.textMuted, textAlign: 'left' }]}>
            Bank statements are often protected with your date of birth (DDMMYYYY), PAN, or customer ID. Check the email it came with.
          </Text>
          <TextInput
            style={[styles.input, { color: colors.text, borderColor: wrongPassword ? colors.danger : colors.border, backgroundColor: colors.surface }]}
            value={password}
            onChangeText={setPassword}
            placeholder="PDF password"
            placeholderTextColor={colors.textFaint}
            secureTextEntry
            autoFocus
            onSubmitEditing={submitPassword}
          />
          {wrongPassword && <Text style={[styles.errorText, { color: colors.danger }]}>That password didn't work.</Text>}
          <Pressable style={[styles.button, { backgroundColor: colors.primary }]} onPress={submitPassword}>
            <Text style={[styles.buttonText, { color: colors.onPrimary }]}>Unlock</Text>
          </Pressable>
        </View>
      )}

      {step === 'error' && (
        <View style={styles.body}>
          <Text style={[styles.h2, { color: colors.text }]}>Couldn't import</Text>
          <Text style={[styles.centerText, { color: colors.textMuted, textAlign: 'left' }]}>{error}</Text>
          <Pressable style={[styles.button, { backgroundColor: colors.primary }]} onPress={start}>
            <Text style={[styles.buttonText, { color: colors.onPrimary }]}>Choose another file</Text>
          </Pressable>
        </View>
      )}

      {step === 'review' && (
        <>
          <FlatList
            data={items}
            keyExtractor={(_, i) => String(i)}
            contentContainerStyle={styles.list}
            ListHeaderComponent={(
              <View style={{ marginBottom: 8 }}>
                <Text style={[styles.h2, { color: colors.text }]}>Found {items.length} transactions</Text>
                <Text style={[styles.centerText, { color: colors.textMuted, textAlign: 'left', marginTop: 4 }]}>
                  {dupCount ? `${dupCount} look like ones you already have and are unticked. ` : ''}
                  Tap to include or skip. Long-press to switch spent/received.
                </Text>
                <View style={styles.selectRow}>
                  <Text style={[styles.summary, { color: colors.text }]}>
                    −{formatINR(totals.debit)}  ·  +{formatINR(totals.credit)}
                  </Text>
                  <Pressable onPress={() => setAll(selected.length !== items.length)}>
                    <Text style={[styles.link, { color: colors.primary }]}>{selected.length === items.length ? 'Select none' : 'Select all'}</Text>
                  </Pressable>
                </View>
              </View>
            )}
            renderItem={({ item, index }) => (
              <Pressable
                onPress={() => toggle(index)}
                onLongPress={() => flipType(index)}
                style={[styles.row, { borderBottomColor: colors.border, opacity: item.selected ? 1 : 0.45 }]}
              >
                <Ionicons
                  name={item.selected ? 'checkmark-circle' : 'ellipse-outline'}
                  size={22}
                  color={item.selected ? colors.primary : colors.textFaint}
                  style={{ marginRight: 10 }}
                />
                <Avatar name={item.tx.merchant} category={item.tx.category} size={36} />
                <View style={{ flex: 1, marginLeft: 12 }}>
                  <Text style={[styles.rowName, { color: colors.text }]} numberOfLines={1}>{item.tx.merchant}</Text>
                  <Text style={[styles.rowMeta, { color: item.duplicate ? colors.accent : colors.textMuted }]} numberOfLines={1}>
                    {item.duplicate ? 'Possible duplicate · ' : ''}{item.tx.category} · {dayLabel(item.tx.date)}
                  </Text>
                </View>
                <Text style={[styles.rowAmount, { color: item.tx.type === 'credit' ? colors.success : colors.text }]}>
                  {signedINR(item.tx, 2)}
                </Text>
              </Pressable>
            )}
          />
          <View style={[styles.footer, { borderTopColor: colors.border }]}>
            <Pressable
              style={[styles.button, { backgroundColor: colors.primary, marginTop: 0 }, !selected.length && { opacity: 0.5 }]}
              onPress={save}
              disabled={!selected.length}
            >
              <Text style={[styles.buttonText, { color: colors.onPrimary }]}>Import {selected.length} transactions</Text>
            </Pressable>
          </View>
        </>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 24, paddingTop: 16, paddingBottom: 8 },
  title: { fontFamily: fonts.serif, fontSize: 32 },
  sub: { fontFamily: fonts.sans, fontSize: 14, marginTop: 2 },
  close: { width: 40, height: 40, borderRadius: 20, borderWidth: 1, alignItems: 'center', justifyContent: 'center', marginLeft: 12 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32 },
  centerText: { fontFamily: fonts.sans, fontSize: 15, lineHeight: 21, textAlign: 'center', marginTop: 12 },
  body: { padding: 24 },
  h2: { fontFamily: fonts.serif, fontSize: 26 },
  input: { borderWidth: 1, borderRadius: 16, paddingHorizontal: 16, paddingVertical: 14, fontFamily: fonts.sans, fontSize: 16, marginTop: 20 },
  errorText: { fontFamily: fonts.sans, fontSize: 13, marginTop: 8 },
  button: { borderRadius: 18, paddingVertical: 18, alignItems: 'center', marginTop: 24 },
  buttonText: { fontFamily: fonts.sansBold, fontSize: 16 },
  list: { paddingHorizontal: 24, paddingTop: 8, paddingBottom: 24, maxWidth: 720, width: '100%', alignSelf: 'center' },
  selectRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 16 },
  summary: { fontFamily: fonts.sansMedium, fontSize: 14 },
  link: { fontFamily: fonts.sansMedium, fontSize: 14 },
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: 12, borderBottomWidth: 1 },
  rowName: { fontFamily: fonts.sansMedium, fontSize: 15 },
  rowMeta: { fontFamily: fonts.sans, fontSize: 12, marginTop: 2 },
  rowAmount: { fontFamily: fonts.sansMedium, fontSize: 15, marginLeft: 8 },
  footer: { padding: 16, paddingHorizontal: 24, borderTopWidth: 1 },
});

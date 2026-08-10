import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, TextInput, Pressable, ScrollView, Alert, KeyboardAvoidingView, Platform } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import DateTimePicker from '@react-native-community/datetimepicker';
import { colors } from '../theme/colors';
import { categoryIcons, CATEGORY_LIST } from '../theme/categoryIcons';
import { addManualTransaction, updateTransaction } from '../services/firebase';

export default function AddTransactionScreen({ route, navigation }) {
  const editTransaction = route.params?.transaction;
  
  const [type, setType] = useState(editTransaction?.type || 'debit');
  const [amount, setAmount] = useState(editTransaction ? editTransaction.amount.toString() : '');
  const [merchant, setMerchant] = useState(editTransaction?.merchant || '');
  const [category, setCategory] = useState(editTransaction?.category || CATEGORY_LIST[0]);
  const [date, setDate] = useState(editTransaction ? new Date(editTransaction.date) : new Date());
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [saving, setSaving] = useState(false);

  const handleSave = async () => {
    const parsed = parseFloat(amount);
    if (!parsed || parsed <= 0) {
      Alert.alert('Enter a valid amount');
      return;
    }
    if (!merchant.trim()) {
      Alert.alert('Enter who this was to/from');
      return;
    }
    setSaving(true);
    try {
      const data = {
        amount: parsed,
        type,
        merchant: merchant.trim(),
        category,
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
      Alert.alert('Could not save', err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <KeyboardAvoidingView style={styles.container} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={{ padding: 20 }}>
        <View style={styles.header}>
          <Pressable onPress={() => navigation.goBack()}>
            <Ionicons name="close" size={26} color={colors.text} />
          </Pressable>
          <Text style={styles.headerTitle}>{editTransaction ? 'Edit Transaction' : 'Add Transaction'}</Text>
          <View style={{ width: 26 }} />
        </View>

        <View style={styles.typeToggle}>
          <Pressable
            style={[styles.typeBtn, type === 'debit' && styles.typeBtnActiveSpend]}
            onPress={() => setType('debit')}
          >
            <Ionicons name="arrow-up" size={16} color={type === 'debit' ? colors.bg : colors.danger} />
            <Text style={[styles.typeBtnText, type === 'debit' && { color: colors.bg }]}>Spent</Text>
          </Pressable>
          <Pressable
            style={[styles.typeBtn, type === 'credit' && styles.typeBtnActiveReceive]}
            onPress={() => setType('credit')}
          >
            <Ionicons name="arrow-down" size={16} color={type === 'credit' ? colors.bg : colors.success} />
            <Text style={[styles.typeBtnText, type === 'credit' && { color: colors.bg }]}>Received</Text>
          </Pressable>
        </View>

        <Text style={styles.label}>Amount</Text>
        <View style={styles.amountRow}>
          <Text style={styles.rupee}>₹</Text>
          <TextInput
            style={styles.amountInput}
            value={amount}
            onChangeText={setAmount}
            keyboardType="decimal-pad"
            placeholder="0"
            placeholderTextColor={colors.textMuted}
          />
        </View>

        <Text style={styles.label}>{type === 'debit' ? 'Paid to' : 'Received from'}</Text>
        <TextInput
          style={styles.input}
          value={merchant}
          onChangeText={setMerchant}
          placeholder="e.g. Swiggy, Landlord, Friend's name"
          placeholderTextColor={colors.textMuted}
        />

        <Text style={styles.label}>Date</Text>
        <Pressable style={styles.datePickerBtn} onPress={() => setShowDatePicker(true)}>
          <Ionicons name="calendar-outline" size={20} color={colors.text} style={{ marginRight: 8 }} />
          <Text style={styles.dateText}>{date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}</Text>
        </Pressable>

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

        <Text style={styles.label}>Category</Text>
        <View style={styles.categoryGrid}>
          {CATEGORY_LIST.map((cat) => {
            const active = cat === category;
            return (
              <Pressable
                key={cat}
                style={[styles.categoryChip, active && styles.categoryChipActive]}
                onPress={() => setCategory(cat)}
              >
                <Ionicons
                  name={categoryIcons[cat]}
                  size={16}
                  color={active ? colors.bg : colors.textMuted}
                  style={{ marginRight: 6 }}
                />
                <Text style={[styles.categoryChipText, active && { color: colors.bg }]}>{cat}</Text>
              </Pressable>
            );
          })}
        </View>

        <Pressable style={styles.saveBtn} onPress={handleSave} disabled={saving}>
          <Text style={styles.saveBtnText}>{saving ? 'Saving…' : 'Save Transaction'}</Text>
        </Pressable>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 24 },
  headerTitle: { color: colors.text, fontSize: 18, fontWeight: '700' },
  typeToggle: { flexDirection: 'row', backgroundColor: colors.surface, borderRadius: 14, padding: 4, marginBottom: 24 },
  typeBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingVertical: 12, borderRadius: 10, gap: 6 },
  typeBtnActiveSpend: { backgroundColor: colors.danger },
  typeBtnActiveReceive: { backgroundColor: colors.success },
  typeBtnText: { color: colors.textMuted, fontWeight: '700', marginLeft: 6 },
  label: { color: colors.textMuted, fontSize: 13, marginBottom: 8, marginTop: 4 },
  amountRow: {
    flexDirection: 'row', alignItems: 'center', backgroundColor: colors.surface, borderRadius: 14,
    paddingHorizontal: 16, marginBottom: 20, borderWidth: 1, borderColor: colors.border,
  },
  rupee: { color: colors.textMuted, fontSize: 24, marginRight: 8 },
  amountInput: { flex: 1, color: colors.text, fontSize: 28, fontWeight: '700', paddingVertical: 14 },
  input: {
    backgroundColor: colors.surface, borderRadius: 14, padding: 14, color: colors.text, fontSize: 15,
    marginBottom: 20, borderWidth: 1, borderColor: colors.border,
  },
  datePickerBtn: {
    flexDirection: 'row', alignItems: 'center', backgroundColor: colors.surface, borderRadius: 14,
    padding: 14, marginBottom: 20, borderWidth: 1, borderColor: colors.border,
  },
  dateText: { color: colors.text, fontSize: 15 },
  categoryGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 32 },
  categoryChip: {
    flexDirection: 'row', alignItems: 'center', backgroundColor: colors.surface, borderRadius: 20,
    paddingVertical: 8, paddingHorizontal: 12, borderWidth: 1, borderColor: colors.border,
  },
  categoryChipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  categoryChipText: { color: colors.textMuted, fontSize: 13, fontWeight: '600' },
  saveBtn: { backgroundColor: colors.primary, borderRadius: 14, paddingVertical: 16, alignItems: 'center' },
  saveBtnText: { color: colors.bg, fontSize: 16, fontWeight: '700' },
});

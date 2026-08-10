import React, { useState } from 'react';
import { View, Text, StyleSheet, Pressable, ScrollView, Alert } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, categoryColors } from '../theme/colors';
import { categoryIcons } from '../theme/categoryIcons';
import { deleteTransaction } from '../services/firebase';

export default function TransactionDetailsScreen({ route, navigation }) {
  const { transaction } = route.params;
  const [deleting, setDeleting] = useState(false);

  const isDebit = transaction.type === 'debit';
  const iconColor = categoryColors[transaction.category] || colors.textMuted;
  const dateStr = new Date(transaction.date).toLocaleString('en-IN', {
    day: 'numeric', month: 'long', year: 'numeric',
    hour: '2-digit', minute: '2-digit', hour12: true
  });

  const handleDelete = () => {
    Alert.alert(
      'Delete Transaction',
      'Are you sure you want to delete this transaction?',
      [
        { text: 'Cancel', style: 'cancel' },
        { 
          text: 'Delete', 
          style: 'destructive',
          onPress: async () => {
            setDeleting(true);
            try {
              await deleteTransaction(transaction.id);
              navigation.goBack();
            } catch (err) {
              Alert.alert('Error', err.message);
              setDeleting(false);
            }
          }
        }
      ]
    );
  };

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Pressable onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={26} color={colors.text} />
        </Pressable>
        <Text style={styles.headerTitle}>Transaction Details</Text>
        <View style={{ width: 26 }} />
      </View>

      <ScrollView contentContainerStyle={{ padding: 20 }}>
        <View style={styles.topSection}>
          <View style={[styles.iconBadge, { backgroundColor: iconColor + '33' }]}>
            <Ionicons name={categoryIcons[transaction.category] || 'ellipsis-horizontal-outline'} size={32} color={iconColor} />
          </View>
          <Text style={styles.merchant}>{transaction.merchant}</Text>
          <Text style={[styles.amount, { color: isDebit ? colors.danger : colors.success }]}>
            {isDebit ? '-' : '+'}₹{transaction.amount.toLocaleString('en-IN')}
          </Text>
          <Text style={styles.date}>{dateStr}</Text>
        </View>

        <View style={styles.card}>
          <DetailRow label="Category" value={transaction.category} />
          <DetailRow label="Type" value={isDebit ? 'Spent' : 'Received'} />
          <DetailRow label="Source/Bank" value={transaction.bank || 'Manual'} />
        </View>

        {transaction.raw && (
          <View style={styles.card}>
            <Text style={styles.rawLabel}>Raw Message</Text>
            <Text style={styles.rawText}>{transaction.raw}</Text>
          </View>
        )}

        <View style={styles.actionButtons}>
          <Pressable 
            style={[styles.btn, styles.editBtn]} 
            onPress={() => navigation.navigate('AddTransaction', { transaction })}
          >
            <Ionicons name="pencil" size={18} color={colors.bg} style={{ marginRight: 6 }} />
            <Text style={styles.editBtnText}>Edit</Text>
          </Pressable>
          <Pressable 
            style={[styles.btn, styles.deleteBtn]} 
            onPress={handleDelete}
            disabled={deleting}
          >
            <Ionicons name="trash" size={18} color={colors.danger} style={{ marginRight: 6 }} />
            <Text style={styles.deleteBtnText}>{deleting ? 'Deleting...' : 'Delete'}</Text>
          </Pressable>
        </View>
      </ScrollView>
    </View>
  );
}

function DetailRow({ label, value }) {
  return (
    <View style={styles.detailRow}>
      <Text style={styles.detailLabel}>{label}</Text>
      <Text style={styles.detailValue}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingTop: 20, paddingBottom: 10 },
  headerTitle: { color: colors.text, fontSize: 18, fontWeight: '700' },
  topSection: { alignItems: 'center', marginBottom: 32, marginTop: 10 },
  iconBadge: { width: 72, height: 72, borderRadius: 36, alignItems: 'center', justifyContent: 'center', marginBottom: 16 },
  merchant: { color: colors.text, fontSize: 22, fontWeight: '700', marginBottom: 8, textAlign: 'center' },
  amount: { fontSize: 32, fontWeight: '800', marginBottom: 8 },
  date: { color: colors.textMuted, fontSize: 14 },
  card: { backgroundColor: colors.surface, borderRadius: 16, padding: 16, marginBottom: 16, borderWidth: 1, borderColor: colors.border },
  detailRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: colors.border + '55' },
  detailLabel: { color: colors.textMuted, fontSize: 15 },
  detailValue: { color: colors.text, fontSize: 15, fontWeight: '600' },
  rawLabel: { color: colors.textMuted, fontSize: 13, marginBottom: 8 },
  rawText: { color: colors.text, fontSize: 14, lineHeight: 20, fontStyle: 'italic' },
  actionButtons: { flexDirection: 'row', gap: 12, marginTop: 16 },
  btn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingVertical: 14, borderRadius: 12, borderWidth: 1 },
  editBtn: { backgroundColor: colors.primary, borderColor: colors.primary },
  editBtnText: { color: colors.bg, fontSize: 16, fontWeight: '700' },
  deleteBtn: { backgroundColor: 'transparent', borderColor: colors.danger },
  deleteBtnText: { color: colors.danger, fontSize: 16, fontWeight: '700' }
});

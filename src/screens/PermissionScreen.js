import React, { useState } from 'react';
import { View, Text, StyleSheet, Pressable, Alert, Platform } from 'react-native';
import { colors } from '../theme/colors';
import { requestSmsPermission, readRecentSms } from '../services/smsReader';
import { parseSmsBatch } from '../utils/smsParser';
import { categorizeBatch } from '../utils/categorizer';
import { syncTransactions } from '../services/firebase';

export default function PermissionScreen({ navigation }) {
  const [loading, setLoading] = useState(false);

  const handleScan = async () => {
    if (Platform.OS === 'web') {
      Alert.alert('Web Mode', 'SMS scanning is not available on the web. Proceeding to Dashboard.');
      navigation.replace('Main');
      return;
    }

    setLoading(true);
    try {
      const granted = await requestSmsPermission();
      if (!granted) {
        Alert.alert('Permission needed', 'FinTrack can\'t auto-detect transactions without SMS access.');
        setLoading(false);
        return;
      }
      const rawSms = await readRecentSms(90);
      const parsed = parseSmsBatch(rawSms);
      const categorized = categorizeBatch(parsed);
      
      console.log('Syncing to Firebase...');
      
      // Add a timeout so it doesn't hang forever if Firestore is unreachable
      const syncPromise = syncTransactions(categorized);
      const timeoutPromise = new Promise((_, reject) => 
        setTimeout(() => reject(new Error('Firebase sync timed out. Have you created the Firestore Database in your Firebase Console?')), 15000)
      );
      
      await Promise.race([syncPromise, timeoutPromise]);
      
      console.log('Sync complete, navigating to Main');
      navigation.replace('Main');
    } catch (err) {
      Alert.alert('Something went wrong', err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Welcome to FinTrack</Text>
      <Text style={styles.body}>
        FinTrack scans your bank & UPI SMS on-device to automatically log and
        categorize transactions — no manual entry needed. This only works on
        Android, and nothing leaves your phone except your own Firebase
        project.
      </Text>
      <Pressable style={styles.button} onPress={handleScan} disabled={loading}>
        <Text style={styles.buttonText}>{loading ? 'Scanning…' : 'Scan my SMS'}</Text>
      </Pressable>
      <Pressable onPress={() => navigation.replace('Main')}>
        <Text style={styles.skip}>Skip, I'll add transactions manually</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg, padding: 24, justifyContent: 'center' },
  title: { color: colors.text, fontSize: 28, fontWeight: '700', marginBottom: 12 },
  body: { color: colors.textMuted, fontSize: 15, lineHeight: 22, marginBottom: 32 },
  button: { backgroundColor: colors.primary, borderRadius: 14, paddingVertical: 16, alignItems: 'center' },
  buttonText: { color: colors.bg, fontSize: 16, fontWeight: '700' },
  skip: { color: colors.textMuted, textAlign: 'center', marginTop: 20 },
});

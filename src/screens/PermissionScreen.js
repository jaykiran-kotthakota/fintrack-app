import React, { useState } from 'react';
import { useDialog } from '../components/Dialog';
import { View, Text, StyleSheet, Pressable, Platform, ScrollView } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTheme } from '../theme/ThemeContext';
import { fonts } from '../theme/fonts';
import { Avatar } from '../components/ui';
import { requestSmsPermission } from '../services/smsReader';
import { auth } from '../services/firebase';
import { runSmsScan, markSmsOnboarded } from '../services/smsScan';
import { describeError } from '../utils/errors';

export default function PermissionScreen({ navigation }) {
  const { colors } = useTheme();
  const { notify } = useDialog();
  const [loading, setLoading] = useState(false);

  // Choosing to add payments by hand also counts: don't ask again on every launch (Task 7)
  const skip = () => {
    const uid = auth.currentUser?.uid;
    if (uid) markSmsOnboarded(uid).catch(() => {});
    navigation.replace('Main');
  };

  const handleScan = async () => {
    if (Platform.OS === 'web') {
      notify({ title: 'Web Mode', message: 'SMS scanning is not available on the web. Proceeding to Dashboard.' });
      skip();
      return;
    }

    setLoading(true);
    try {
      const granted = await requestSmsPermission();
      if (!granted) {
        notify({ title: 'Permission needed', message: 'RupeeTrail can\'t auto-detect transactions without SMS access.' });
        setLoading(false);
        return;
      }
      // Add a timeout so it doesn't hang forever if Firestore is unreachable
      const scanPromise = runSmsScan(auth.currentUser?.uid);
      const timeoutPromise = new Promise((_, reject) =>
        setTimeout(() => reject(new Error('Firebase sync timed out. Have you created the Firestore Database in your Firebase Console?')), 15000)
      );

      await Promise.race([scanPromise, timeoutPromise]);

      console.log('Sync complete, navigating to Main');
      navigation.replace('Main');
    } catch (err) {
      notify({ title: 'Couldn\'t scan SMS', message: describeError(err, 'Scanning SMS') });
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.bg }]}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <Text style={[styles.wordmark, { color: colors.text }]}>RupeeTrail</Text>

        <View style={styles.preview}>
          <SampleCard name="Sangama Bakery" category="Food & Dining" amount="−₹155" style={{ transform: [{ rotate: '-2deg' }] }} />
          <SampleCard name="Anowar Hussain" category="Transfer" amount="−₹60" style={{ marginLeft: 48, marginTop: -6, transform: [{ rotate: '1.5deg' }] }} />
        </View>

        <Text style={[styles.headline, { color: colors.text }]}>Know where every rupee goes.</Text>
        <Text style={[styles.body, { color: colors.textMuted }]}>
          RupeeTrail reads your bank and UPI SMS on this phone and sorts each payment for you.
          Nothing leaves your device except your own Firebase project.
        </Text>

        <View style={{ flex: 1 }} />

        <Pressable
          style={({ pressed }) => [styles.button, { backgroundColor: colors.primary }, (pressed || loading) && { opacity: 0.85 }]}
          onPress={handleScan}
          disabled={loading}
        >
          <Text style={[styles.buttonText, { color: colors.onPrimary }]}>{loading ? 'Scanning…' : 'Scan my SMS'}</Text>
        </Pressable>
        <Pressable onPress={skip} style={styles.skipBtn}>
          <Text style={[styles.skip, { color: colors.text }]}>I'll add transactions myself</Text>
        </Pressable>
        <Text style={[styles.note, { color: colors.textMuted }]}>Android only</Text>
      </ScrollView>
    </SafeAreaView>
  );
}

function SampleCard({ name, category, amount, style }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.sample, { backgroundColor: colors.surface, borderColor: colors.border }, style]}>
      <Avatar name={name} category={category} size={34} />
      <Text style={[styles.sampleName, { color: colors.text }]}>{name}</Text>
      <Text style={[styles.sampleAmount, { color: colors.text }]}>{amount}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scroll: { flexGrow: 1, paddingHorizontal: 28, paddingTop: 32, paddingBottom: 24, maxWidth: 520, width: '100%', alignSelf: 'center' },
  wordmark: { fontFamily: fonts.serif, fontSize: 24 },
  preview: { marginTop: 72, marginBottom: 32 },
  sample: { flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderRadius: 20, paddingVertical: 14, paddingHorizontal: 14 },
  sampleName: { flex: 1, fontFamily: fonts.sansMedium, fontSize: 15, marginLeft: 12 },
  sampleAmount: { fontFamily: fonts.sans, fontSize: 15 },
  headline: { fontFamily: fonts.serif, fontSize: 46, lineHeight: 50, letterSpacing: -1 },
  body: { fontFamily: fonts.sans, fontSize: 16, lineHeight: 24, marginTop: 16, marginBottom: 32 },
  button: { borderRadius: 18, paddingVertical: 18, alignItems: 'center' },
  buttonText: { fontFamily: fonts.sansBold, fontSize: 16 },
  skipBtn: { paddingVertical: 16, alignItems: 'center' },
  skip: { fontFamily: fonts.sans, fontSize: 15 },
  note: { fontFamily: fonts.sans, fontSize: 13, textAlign: 'center' },
});

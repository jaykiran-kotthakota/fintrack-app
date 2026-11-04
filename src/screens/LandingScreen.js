import React from 'react';
import { View, Text, StyleSheet, Pressable, ScrollView } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTheme } from '../theme/ThemeContext';
import { fonts } from '../theme/fonts';
import { Avatar } from '../components/ui';

const SAMPLES = [
  { name: 'Sangama Bakery', category: 'Food & Dining', meta: 'Food · Yesterday', amount: '−₹155' },
  { name: 'Anowar Hussain', category: 'Transfer', meta: 'Transfer · Today', amount: '−₹60' },
  { name: 'Shadowfax', category: 'Entertainment', meta: 'Delivery · 20 Oct', amount: '−₹294' },
];

export default function LandingScreen({ navigation }) {
  const { colors } = useTheme();

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.bg }]}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <Text style={[styles.wordmark, { color: colors.text }]}>RupeeTrail</Text>

        <View style={[styles.preview, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <Text style={[styles.previewLabel, { color: colors.textMuted }]}>Spent this month</Text>
          <Text style={[styles.previewAmount, { color: colors.text }]}>
            ₹24,180<Text style={{ color: colors.textFaint, fontSize: 22 }}>.50</Text>
          </Text>
          <View style={styles.bar}>
            <View style={{ flex: 0.62, backgroundColor: colors.primary, borderRadius: 5 }} />
            <View style={{ flex: 0.28, backgroundColor: colors.accent, borderRadius: 5 }} />
            <View style={{ flex: 0.1, backgroundColor: colors.barOther, borderRadius: 5 }} />
          </View>
          {SAMPLES.map((s, i) => (
            <View key={s.name} style={[styles.sampleRow, i < SAMPLES.length - 1 && { borderBottomWidth: 1, borderBottomColor: colors.border }]}>
              <Avatar name={s.name} category={s.category} size={34} />
              <View style={{ flex: 1, marginLeft: 12 }}>
                <Text style={[styles.sampleName, { color: colors.text }]}>{s.name}</Text>
                <Text style={[styles.sampleMeta, { color: colors.textMuted }]}>{s.meta}</Text>
              </View>
              <Text style={[styles.sampleName, { color: colors.text }]}>{s.amount}</Text>
            </View>
          ))}
        </View>

        <Text style={[styles.headline, { color: colors.text }]}>Know where every rupee goes.</Text>
        <Text style={[styles.body, { color: colors.textMuted }]}>
          Bank and UPI payments, sorted for you from the SMS already on your phone. No spreadsheets, no manual entry.
        </Text>

        <View style={{ flex: 1 }} />

        <Pressable
          style={({ pressed }) => [styles.button, { backgroundColor: colors.primary }, pressed && { opacity: 0.85 }]}
          onPress={() => navigation.navigate('Login')}
        >
          <Text style={[styles.buttonText, { color: colors.onPrimary }]}>Get started</Text>
        </Pressable>
        <Pressable onPress={() => navigation.navigate('Login')} style={styles.secondary}>
          <Text style={[styles.secondaryText, { color: colors.text }]}>I already have an account</Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scroll: { flexGrow: 1, paddingHorizontal: 28, paddingTop: 32, paddingBottom: 24, maxWidth: 520, width: '100%', alignSelf: 'center' },
  wordmark: { fontFamily: fonts.serif, fontSize: 24 },
  preview: { borderWidth: 1, borderRadius: 24, padding: 20, marginTop: 40, marginBottom: 32, transform: [{ rotate: '-1.5deg' }] },
  previewLabel: { fontFamily: fonts.sans, fontSize: 13 },
  previewAmount: { fontFamily: fonts.serif, fontSize: 40, letterSpacing: -1 },
  bar: { flexDirection: 'row', height: 10, gap: 2, marginTop: 12, marginBottom: 8 },
  sampleRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 12 },
  sampleName: { fontFamily: fonts.sansMedium, fontSize: 14 },
  sampleMeta: { fontFamily: fonts.sans, fontSize: 12, marginTop: 1 },
  headline: { fontFamily: fonts.serif, fontSize: 44, lineHeight: 48, letterSpacing: -1 },
  body: { fontFamily: fonts.sans, fontSize: 16, lineHeight: 24, marginTop: 16, marginBottom: 32 },
  button: { borderRadius: 18, paddingVertical: 18, alignItems: 'center' },
  buttonText: { fontFamily: fonts.sansBold, fontSize: 16 },
  secondary: { paddingVertical: 16, alignItems: 'center' },
  secondaryText: { fontFamily: fonts.sans, fontSize: 15 },
});

import React, { useState } from 'react';
import { useDialog } from '../components/Dialog';
import { View, Text, StyleSheet, Pressable, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../theme/ThemeContext';
import { fonts } from '../theme/fonts';
import { auth } from '../services/firebase';
import { signInAnonymously } from 'firebase/auth';
import GoogleSignInButton from '../components/GoogleSignInButton';
import { useNetworkStatus } from '../services/networkMonitor';
import { describeError } from '../utils/errors';

export default function LoginScreen() {
  const { colors } = useTheme();
  const { notify } = useDialog();
  const [loading, setLoading] = useState(false);
  const { isOnline } = useNetworkStatus();

  const handleGuestLogin = async () => {
    if (!isOnline) {
      notify({ title: 'No Internet', message: 'Please connect to the internet to sign in.' });
      return;
    }
    setLoading(true);
    try {
      await signInAnonymously(auth);
    } catch (error) {
      notify({ title: 'Couldn\'t sign in', message: describeError(error, 'Sign-in') });
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.bg }]}>
      <View style={styles.inner}>
        <Text style={[styles.wordmark, { color: colors.text }]}>RupeeTrail</Text>

        <View style={{ flex: 1, justifyContent: 'center' }}>
          <Text style={[styles.headline, { color: colors.text }]}>Sign in to keep your money in one place.</Text>
          <Text style={[styles.body, { color: colors.textMuted }]}>
            Your transactions sync to your account so they're safe across phones.
          </Text>
        </View>

        {!isOnline && (
          <View style={styles.offline}>
            <Ionicons name="cloud-offline-outline" size={16} color={colors.danger} />
            <Text style={[styles.offlineText, { color: colors.danger }]}>No internet — connect to sign in</Text>
          </View>
        )}

        <View style={!isOnline && { opacity: 0.5 }} pointerEvents={isOnline ? 'auto' : 'none'}>
          <GoogleSignInButton disabled={!isOnline} />
        </View>

        <Pressable
          style={({ pressed }) => [styles.guestBtn, pressed && { opacity: 0.6 }, (loading || !isOnline) && { opacity: 0.5 }]}
          onPress={handleGuestLogin}
          disabled={loading || !isOnline}
        >
          {loading ? (
            <ActivityIndicator color={colors.text} />
          ) : (
            <Text style={[styles.guestText, { color: colors.text }]}>Continue as guest</Text>
          )}
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  inner: { flex: 1, paddingHorizontal: 28, paddingTop: 32, paddingBottom: 24, maxWidth: 480, width: '100%', alignSelf: 'center' },
  wordmark: { fontFamily: fonts.serif, fontSize: 24 },
  headline: { fontFamily: fonts.serif, fontSize: 42, lineHeight: 46, letterSpacing: -1 },
  body: { fontFamily: fonts.sans, fontSize: 16, lineHeight: 24, marginTop: 16 },
  offline: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, marginBottom: 12 },
  offlineText: { fontFamily: fonts.sansMedium, fontSize: 13 },
  guestBtn: { paddingVertical: 18, alignItems: 'center' },
  guestText: { fontFamily: fonts.sans, fontSize: 15 },
});

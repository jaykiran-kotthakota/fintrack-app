import React, { useState } from 'react';
import { useDialog } from './Dialog';
import { Pressable, Text, ActivityIndicator, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '../theme/colors';
import { auth, upgradeToGoogle } from '../services/firebase';
import { GoogleAuthProvider, signInWithPopup, linkWithPopup } from 'firebase/auth';
import { describeError } from '../utils/errors';

export default function GoogleSignInButton() {
  const { notify } = useDialog();
  const [loading, setLoading] = useState(false);

  const handleGoogleLogin = async () => {
    setLoading(true);
    try {
      // Link the guest in place (same uid) instead of replacing it (I12)
      const provider = new GoogleAuthProvider();
      await upgradeToGoogle(null, {
        link: (user) => linkWithPopup(user, provider),
        signIn: () => signInWithPopup(auth, provider),
        credentialFromError: (e) => GoogleAuthProvider.credentialFromError(e),
      });
    } catch (error) {
      console.error('Web Google Sign-In Error:', error);
      if (error.message.includes('Cross-Origin-Opener-Policy') || error.message.includes('auth/argument-error')) {
        notify({ title: 'Google sign-in is blocked locally', message: 'Expo dev server blocks Firebase Auth popups via COOP security headers. Please use the "Continue as Guest" button for local UI development. Google Sign-In will work perfectly once deployed to Vercel!' });
      } else {
        notify({ title: 'Couldn\'t sign in', message: describeError(error, 'Google sign-in') });
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <Pressable 
      style={({ pressed }) => [styles.googleBtn, pressed && styles.googleBtnPressed, loading && { opacity: 0.7 }]} 
      onPress={handleGoogleLogin}
      disabled={loading}
    >
      {loading ? (
        <ActivityIndicator color={colors.bg} />
      ) : (
        <>
          <Ionicons name="logo-google" size={20} color={colors.bg} style={{ marginRight: 10 }} />
          <Text style={styles.googleBtnText}>Sign in with Google</Text>
        </>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  googleBtn: {
    backgroundColor: colors.text,
    paddingVertical: 14,
    borderRadius: 18,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 10,
    elevation: 3,
  },
  googleBtnPressed: {
    opacity: 0.8,
  },
  googleBtnText: {
    color: colors.bg,
    fontSize: 16,
    fontFamily: 'Inter_600SemiBold',
  },
});

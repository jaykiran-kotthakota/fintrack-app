import React, { useState } from 'react';
import { useDialog } from './Dialog';
import { Pressable, Text, ActivityIndicator, StyleSheet } from 'react-native';
import { GoogleSignin, statusCodes } from '@react-native-google-signin/google-signin';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '../theme/colors';
import { linkOrSignInWithGoogle } from '../services/firebase';
import { describeError } from '../utils/errors';

GoogleSignin.configure({
  webClientId: '989624100568-j57vjpd29hg5odaokjan9n1c0bdvm4n7.apps.googleusercontent.com',
});

export default function GoogleSignInButton() {
  const { notify } = useDialog();
  const [loading, setLoading] = useState(false);

  const handleGoogleLogin = async () => {
    setLoading(true);
    try {
      await GoogleSignin.hasPlayServices();
      const userInfo = await GoogleSignin.signIn();
      // v11 returns { idToken }, v13+ returns { type, data: { idToken } }
      const idToken = userInfo?.data?.idToken ?? userInfo?.idToken;
      if (idToken) {
        await linkOrSignInWithGoogle(idToken);
      }
    } catch (error) {
      if (error.code === statusCodes.SIGN_IN_CANCELLED) {
        // User cancelled the login flow
      } else if (error.code === statusCodes.IN_PROGRESS) {
        // operation (e.g. sign in) is in progress already
      } else if (error.code === statusCodes.PLAY_SERVICES_NOT_AVAILABLE) {
        notify({ title: 'Couldn\'t sign in', message: describeError({ code: 'PLAY_SERVICES_NOT_AVAILABLE' }, 'Google sign-in') });
      } else {
        console.error(error);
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
    paddingVertical: 18,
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

import React, { useState } from 'react';
import { View, Text, StyleSheet, TextInput, Pressable, ScrollView } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTheme } from '../theme/ThemeContext';
import { fonts } from '../theme/fonts';
import { Segmented } from '../components/ui';
import { auth, saveUserProfile } from '../services/firebase';
import { updateProfile } from 'firebase/auth';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { initials } from '../utils/format';

const GENDER_OPTIONS = ['Male', 'Female', 'Other'].map((v) => ({ value: v, label: v }));
const THEME_OPTIONS = ['Light', 'Dark'].map((v) => ({ value: v, label: v }));

export default function OnboardingScreen({ navigation }) {
  const { colors, isDarkMode, toggleTheme } = useTheme();
  const user = auth.currentUser;

  const [name, setName] = useState(user?.displayName || '');
  const [age, setAge] = useState('');
  const [gender, setGender] = useState('');
  const [preferredTheme, setPreferredTheme] = useState(isDarkMode ? 'Dark' : 'Light');
  const [saving, setSaving] = useState(false);

  const handleFinish = async () => {
    if (!name.trim()) {
      return;
    }
    setSaving(true);
    try {
      // Save display name to Firebase
      await updateProfile(user, { displayName: name.trim() });

      // Save extra profile data locally and in Firestore
      const profileData = {
        age: age.trim(),
        gender,
        preferredTheme,
      };
      await AsyncStorage.setItem('user_profile', JSON.stringify(profileData));
      await AsyncStorage.setItem('onboarding_done', 'true');
      await saveUserProfile(user?.uid, {
        displayName: name.trim(),
        ...profileData,
      });

      // Apply the selected theme if different from current
      const wantsDark = preferredTheme === 'Dark';
      if (wantsDark !== isDarkMode) {
        toggleTheme();
      }

      navigation.replace('Permission');
    } catch (error) {
      console.error('Onboarding save failed:', error);
    } finally {
      setSaving(false);
    }
  };

  const inputStyle = [styles.input, { backgroundColor: colors.surface, borderColor: colors.border, color: colors.text }];

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.bg }]}>
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        <View style={[styles.avatar, { backgroundColor: colors.ink }]}>
          <Text style={[styles.avatarText, { color: colors.onInk }]}>{name.trim() ? initials(name) : '?'}</Text>
        </View>

        <Text style={[styles.title, { color: colors.text }]}>A little about you.</Text>
        <Text style={[styles.subtitle, { color: colors.textMuted }]}>This stays on your account. You can change it later.</Text>

        <Text style={[styles.label, { color: colors.text }]}>Name</Text>
        <TextInput style={inputStyle} value={name} onChangeText={setName} placeholder="What should we call you?" placeholderTextColor={colors.textFaint} />

        <Text style={[styles.label, { color: colors.text }]}>Age</Text>
        <TextInput style={inputStyle} value={age} onChangeText={setAge} placeholder="Optional" placeholderTextColor={colors.textFaint} keyboardType="number-pad" />

        <Text style={[styles.label, { color: colors.text }]}>Gender</Text>
        <Segmented options={GENDER_OPTIONS} value={gender} onChange={setGender} />

        <Text style={[styles.label, { color: colors.text, marginTop: 24 }]}>Appearance</Text>
        <Segmented options={THEME_OPTIONS} value={preferredTheme} onChange={setPreferredTheme} />

        <Pressable
          style={[styles.button, { backgroundColor: colors.primary }, (saving || !name.trim()) && { opacity: 0.5 }]}
          onPress={handleFinish}
          disabled={saving || !name.trim()}
        >
          <Text style={[styles.buttonText, { color: colors.onPrimary }]}>{saving ? 'Saving…' : 'Continue'}</Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scroll: { paddingHorizontal: 28, paddingTop: 40, paddingBottom: 32, maxWidth: 480, width: '100%', alignSelf: 'center' },
  avatar: { width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center', marginBottom: 24 },
  avatarText: { fontFamily: fonts.serif, fontSize: 26 },
  title: { fontFamily: fonts.serif, fontSize: 40, letterSpacing: -0.8 },
  subtitle: { fontFamily: fonts.sans, fontSize: 15, marginTop: 8, marginBottom: 24 },
  label: { fontFamily: fonts.sansSemi, fontSize: 15, marginBottom: 8 },
  input: { borderWidth: 1, borderRadius: 16, paddingHorizontal: 16, paddingVertical: 14, fontFamily: fonts.sans, fontSize: 16, marginBottom: 20 },
  button: { borderRadius: 18, paddingVertical: 18, alignItems: 'center', marginTop: 36 },
  buttonText: { fontFamily: fonts.sansBold, fontSize: 16 },
});

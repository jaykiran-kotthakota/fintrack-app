import React, { useState } from 'react';
import { View, Text, StyleSheet, Pressable, TextInput, Alert, ActivityIndicator } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '../theme/colors';
import { auth, logout } from '../services/firebase';
import { updateProfile } from 'firebase/auth';

export default function ProfileScreen() {
  const user = auth.currentUser;
  const [displayName, setDisplayName] = useState(user?.displayName || '');
  const [isEditing, setIsEditing] = useState(false);
  const [loading, setLoading] = useState(false);

  const handleSave = async () => {
    if (!displayName.trim()) {
      Alert.alert('Error', 'Name cannot be empty');
      return;
    }
    setLoading(true);
    try {
      await updateProfile(user, { displayName });
      setIsEditing(false);
      Alert.alert('Success', 'Profile updated successfully!');
    } catch (error) {
      Alert.alert('Error', error.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Profile</Text>
      </View>

      <View style={styles.content}>
        <View style={styles.avatarContainer}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>
              {(displayName || user?.email || 'U')[0].toUpperCase()}
            </Text>
          </View>
        </View>

        <View style={styles.card}>
          <Text style={styles.label}>Display Name</Text>
          {isEditing ? (
            <TextInput
              style={styles.input}
              value={displayName}
              onChangeText={setDisplayName}
              placeholder="Enter your name"
              placeholderTextColor={colors.textMuted}
              autoFocus
            />
          ) : (
            <Text style={styles.value}>{user?.displayName || 'Not set'}</Text>
          )}

          <Text style={[styles.label, { marginTop: 20 }]}>Email Address</Text>
          <Text style={styles.value}>{user?.email}</Text>
        </View>

        <View style={styles.actions}>
          {isEditing ? (
            <Pressable style={styles.primaryBtn} onPress={handleSave} disabled={loading}>
              {loading ? <ActivityIndicator color={colors.bg} /> : <Text style={styles.primaryBtnText}>Save Changes</Text>}
            </Pressable>
          ) : (
            <Pressable style={styles.secondaryBtn} onPress={() => setIsEditing(true)}>
              <Ionicons name="pencil" size={18} color={colors.text} style={{ marginRight: 8 }} />
              <Text style={styles.secondaryBtnText}>Edit Profile</Text>
            </Pressable>
          )}

          <Pressable style={styles.dangerBtn} onPress={logout}>
            <Ionicons name="log-out-outline" size={20} color={colors.danger} style={{ marginRight: 8 }} />
            <Text style={styles.dangerBtnText}>Sign Out</Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  header: {
    paddingHorizontal: 20, paddingTop: 60, paddingBottom: 20,
  },
  headerTitle: { color: colors.text, fontSize: 28, fontWeight: '800' },
  content: { padding: 20 },
  avatarContainer: { alignItems: 'center', marginBottom: 30 },
  avatar: {
    width: 100, height: 100, borderRadius: 50,
    backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center',
    shadowColor: colors.primary, shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.3, shadowRadius: 10, elevation: 5,
  },
  avatarText: { fontSize: 40, fontWeight: 'bold', color: colors.bg },
  card: {
    backgroundColor: colors.surface, padding: 20, borderRadius: 20,
    borderWidth: 1, borderColor: colors.border, marginBottom: 30,
  },
  label: { color: colors.textMuted, fontSize: 13, marginBottom: 8, textTransform: 'uppercase', letterSpacing: 0.5 },
  value: { color: colors.text, fontSize: 18, fontWeight: '600' },
  input: {
    color: colors.text, fontSize: 18, fontWeight: '600',
    borderBottomWidth: 1, borderBottomColor: colors.primary, paddingBottom: 4,
  },
  actions: { gap: 16 },
  primaryBtn: {
    backgroundColor: colors.text, paddingVertical: 16, borderRadius: 16, alignItems: 'center',
  },
  primaryBtnText: { color: colors.bg, fontSize: 16, fontWeight: '700' },
  secondaryBtn: {
    backgroundColor: colors.surface, paddingVertical: 16, borderRadius: 16,
    borderWidth: 1, borderColor: colors.border, flexDirection: 'row', justifyContent: 'center', alignItems: 'center',
  },
  secondaryBtnText: { color: colors.text, fontSize: 16, fontWeight: '600' },
  dangerBtn: {
    flexDirection: 'row', justifyContent: 'center', alignItems: 'center',
    paddingVertical: 16, marginTop: 10,
  },
  dangerBtnText: { color: colors.danger, fontSize: 16, fontWeight: '600' },
});

import React, { useEffect, useMemo, useState } from 'react';
import { View, Text, StyleSheet, Pressable, ScrollView, Share, Modal, TextInput, ActivityIndicator, Platform, Linking } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import Constants from 'expo-constants';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useTheme } from '../theme/ThemeContext';
import { fonts } from '../theme/fonts';
import { auth, logout, saveUserProfile } from '../services/firebase';
import { useTransactions } from '../services/useTransactions';
import { getAllCategories, addCustomCategory, removeCategory } from '../services/categories';
import { isDigestEnabled, setDigestEnabled, sendTestDigest } from '../services/notifications';
import { currentVersionLabel, checkForUpdates, applyUpdate } from '../services/appUpdates';
import { useDialog } from '../components/Dialog';
import { Card, Toggle, Segmented } from '../components/ui';
import { initials, dayLabel, CURRENCIES, exportCsv } from '../utils/format';
import { IMPORT_KINDS, availableImportKinds } from '../services/importer';
import { updateProfile } from 'firebase/auth';
import GoogleSignInButton from '../components/GoogleSignInButton';
import { useSmsRefresh, SpinningRefreshIcon, smsRefreshAvailable } from '../components/SmsRefresh';
import { describeError } from '../utils/errors';

const APP_VERSION = Constants.expoConfig?.version || '1.0.0';
const GENDER_OPTIONS = ['Male', 'Female', 'Other'].map((v) => ({ value: v, label: v }));

const shortDay = (ms) => new Date(ms).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
const shortTime = (ms) => new Date(ms).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: false });

/** "Last checked 15 Nov, 10:42 · 950 messages · newest from 15 Nov · 12 added" */
export function smsSyncLine(r) {
  if (!r) return 'Not checked yet · tap to refresh';
  const parts = [`Last checked ${shortDay(r.at)}, ${shortTime(r.at)}`];
  if (r.error && !r.read) return `${parts[0]} · ${r.error}`;
  parts.push(`${r.read} messages`);
  if (r.newestSmsAt) parts.push(`newest from ${shortDay(r.newestSmsAt)}`);
  parts.push(r.queued ? `${r.queued} waiting to sync` : `${r.created} added`);
  return parts.join(' · ');
}

export default function ProfileScreen({ navigation }) {
  const user = auth.currentUser;
  const { colors, isDarkMode, toggleTheme, currency, setCurrency } = useTheme();
  const { confirm, notify } = useDialog();
  const { transactions, syncStatus, reload } = useTransactions(navigation);
  const { scanning: smsScanning, refresh: refreshSms } = useSmsRefresh({ onDone: reload });

  const [spendingAlerts, setSpendingAlerts] = useState(true);
  const [weeklyDigest, setWeeklyDigest] = useState(false);
  const [showCurrency, setShowCurrency] = useState(false);
  const [showImport, setShowImport] = useState(false);
  const importKinds = availableImportKinds(Platform.OS);
  const [showCategories, setShowCategories] = useState(false);
  const [categories, setCategories] = useState([]);
  const [newCategory, setNewCategory] = useState('');
  const [updateState, setUpdateState] = useState('idle');
  const [nativeRelease, setNativeRelease] = useState(null);

  useEffect(() => {
    isDigestEnabled().then(setWeeklyDigest);
    getAllCategories().then(setCategories);
  }, []);

  const handleDigestToggle = async (enabled) => {
    const ok = await setDigestEnabled(enabled, transactions);
    if (!ok) {
      notify({ title: 'Notifications are off', message: 'Allow notifications for RupeeTrail in your phone settings to get the weekly digest.' });
      return;
    }
    setWeeklyDigest(enabled);
    if (enabled) {
      const test = await confirm({ title: 'Weekly digest on', message: 'You\'ll get a summary every Sunday at 9 AM.', confirmLabel: 'Send a test now', cancelLabel: 'OK' });
      if (test) sendTestDigest(transactions);
    }
  };

  const handleAddCategory = async () => {
    if (await addCustomCategory(newCategory)) {
      setNewCategory('');
      setCategories(await getAllCategories());
    } else {
      notify({ title: 'Can\'t add that', message: 'It\'s empty or already in your list.' });
    }
  };

  const handleRemoveCategory = async (name) => {
    const ok = await confirm({
      title: `Remove "${name}"?`,
      message: 'Past transactions keep this category. It just won\'t be offered for new ones.',
      confirmLabel: 'Remove',
      destructive: true,
    });
    if (!ok) return;
    await removeCategory(name);
    setCategories(await getAllCategories());
  };


  const handleCheckUpdate = async () => {
    if (updateState === 'downloaded') {
      applyUpdate();
      return;
    }
    setUpdateState('checking');
    const { ota, native, error } = await checkForUpdates();
    setNativeRelease(native.available ? native : null);
    if (error) {
      setUpdateState('idle');
      await notify({ title: 'Couldn\'t check for updates', message: error });
    } else if (ota === 'unsupported') {
      setUpdateState(native.available ? 'idle' : 'unsupported');
    } else {
      setUpdateState(ota);
    }
  };

  const updateValue = {
    idle: 'Check',
    unsupported: 'Not in dev builds',
    checking: null,
    latest: 'Up to date',
    downloaded: 'Restart to update',
  }[updateState];

  const [showEditModal, setShowEditModal] = useState(false);
  const [editName, setEditName] = useState(user?.displayName || '');
  const [editAge, setEditAge] = useState('');
  const [editGender, setEditGender] = useState('');
  const [displayName, setDisplayName] = useState(user?.displayName || '');
  const [saving, setSaving] = useState(false);

  // Load profile data from local storage
  useEffect(() => {
    AsyncStorage.getItem('user_profile').then((data) => {
      if (data) {
        const profile = JSON.parse(data);
        setEditAge(profile.age || '');
        setEditGender(profile.gender || '');
      }
    });
  }, []);

  // Banks seen in SMS-parsed transactions, with their latest activity
  const accounts = useMemo(() => {
    const map = {};
    transactions.forEach((t) => {
      if (!t.bank || t.bank === 'Manual') return;
      const a = (map[t.bank] = map[t.bank] || { bank: t.bank, count: 0, last: 0 });
      a.count += 1;
      a.last = Math.max(a.last, t.date);
    });
    return Object.values(map).sort((a, b) => b.last - a.last);
  }, [transactions]);

  const since = useMemo(() => {
    if (!transactions.length) return null;
    const first = Math.min(...transactions.map((t) => t.date));
    return new Date(first).toLocaleDateString('en-IN', { month: 'short' });
  }, [transactions]);

  const subtitle = [
    `${accounts.length} bank${accounts.length === 1 ? '' : 's'} linked`,
    since && `tracking since ${since}`,
  ].filter(Boolean).join(' · ');

  const handleSaveProfile = async () => {
    if (!editName.trim()) {
      notify({ title: 'Name is empty', message: 'Enter a name to save your profile.' });
      return;
    }
    setSaving(true);
    try {
      await updateProfile(user, { displayName: editName.trim() });
      setDisplayName(editName.trim());

      // Save age and gender locally and to Firestore
      const existing = await AsyncStorage.getItem('user_profile');
      const profile = existing ? JSON.parse(existing) : {};
      profile.age = editAge.trim();
      profile.gender = editGender;
      await AsyncStorage.setItem('user_profile', JSON.stringify(profile));
      await saveUserProfile(user?.uid, {
        displayName: editName.trim(),
        age: editAge.trim(),
        gender: editGender,
      });

      setShowEditModal(false);
    } catch (error) {
      notify({ title: 'Couldn\'t save profile', message: describeError(error, 'Saving your profile') });
    } finally {
      setSaving(false);
    }
  };

  const openEditModal = () => {
    setEditName(displayName);
    // Reload latest profile data before opening
    AsyncStorage.getItem('user_profile').then((data) => {
      if (data) {
        const profile = JSON.parse(data);
        setEditAge(profile.age || '');
        setEditGender(profile.gender || '');
      }
    });
    setShowEditModal(true);
  };

  const handleExport = async () => {
    const csv = exportCsv(transactions);
    try {
      await Share.share({ title: 'RupeeTrail export', message: csv });
    } catch (error) {
      notify({ title: 'Couldn\'t export', message: describeError(error, 'Export') });
    }
  };

  return (
    <SafeAreaView edges={['top']} style={[styles.container, { backgroundColor: colors.bg }]}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={styles.header}>
          <View style={[styles.avatar, { backgroundColor: colors.ink }]}>
            <Text style={[styles.avatarText, { color: colors.onInk }]}>{initials(displayName || user?.email || 'U')}</Text>
          </View>
          <View style={{ flex: 1, marginLeft: 16 }}>
            <Text style={[styles.name, { color: colors.text }]} numberOfLines={1}>{displayName || 'You'}</Text>
            <Text style={[styles.sub, { color: colors.textMuted }]}>{subtitle}</Text>
          </View>
          <Pressable
            style={[styles.editBtn, { borderColor: colors.border, backgroundColor: colors.surface }]}
            onPress={openEditModal}
          >
            <Ionicons name="pencil-outline" size={20} color={colors.text} />
          </Pressable>
        </View>

        <SectionLabel>Account</SectionLabel>
        <Card style={styles.group}>
          {accounts.map((a) => (
            <Row key={a.bank}>
              <View style={[styles.bankBadge, { backgroundColor: isDarkMode ? colors.surfaceAlt : '#E2EDF5' }]}>
                <Text style={[styles.bankBadgeText, { color: isDarkMode ? colors.text : '#2C5F86' }]}>{a.bank.slice(0, 2).toUpperCase()}</Text>
              </View>
              <View style={{ flex: 1, marginLeft: 14 }}>
                <Text style={[styles.rowLabel, { color: colors.text }]}>{a.bank}</Text>
                <Text style={[styles.rowSub, { color: colors.textMuted }]}>
                  {a.count} transactions · last {dayLabel(a.last).toLowerCase()}
                </Text>
              </View>
              <View style={[styles.liveDot, { backgroundColor: colors.success }]} />
            </Row>
          ))}
          {smsRefreshAvailable() && (
            <Row onPress={smsScanning ? undefined : refreshSms}>
              <View style={styles.flex}>
                <Text style={[styles.rowLabel, { color: colors.text }]}>SMS sync</Text>
                <Text style={[styles.rowSub, { color: syncStatus?.lastScan?.error ? colors.danger : colors.textMuted }]}>{smsSyncLine(syncStatus?.lastScan)}</Text>
              </View>
              <SpinningRefreshIcon spinning={smsScanning} size={20} color={colors.primary} />
            </Row>
          )}
          <Row last onPress={() => navigation.navigate('Permission')}>
            <Text style={[styles.linkText, { color: colors.primary }]}>+ {accounts.length ? 'Link another account' : 'Scan SMS for bank accounts'}</Text>
          </Row>
        </Card>

        {importKinds.length > 0 && (<>
        <SectionLabel>Import</SectionLabel>
        <Card style={styles.group}>
          <Row last={!showImport} onPress={() => setShowImport((v) => !v)}>
            <View style={styles.flex}>
              <Text style={[styles.rowLabel, { color: colors.text }]}>Import transactions</Text>
              <Text style={[styles.rowSub, { color: colors.textMuted }]}>No SMS? Bring in a statement or screenshots</Text>
            </View>
            <Ionicons name={showImport ? 'chevron-up' : 'chevron-down'} size={18} color={colors.textMuted} />
          </Row>
          {showImport && importKinds.map((kind, i, arr) => { const k = IMPORT_KINDS[kind]; return (
            <Row key={kind} last={i === arr.length - 1} onPress={() => { setShowImport(false); navigation.navigate('Import', { kind }); }}>
              <Ionicons
                name={{ sheet: 'document-text-outline', pdf: 'document-outline', screenshot: 'image-outline' }[kind]}
                size={20}
                color={colors.primary}
                style={{ marginRight: 14 }}
              />
              <View style={styles.flex}>
                <Text style={[styles.rowLabel, { color: colors.text }]}>{k.title}</Text>
                <Text style={[styles.rowSub, { color: colors.textMuted }]}>{k.hint}</Text>
              </View>
              <Ionicons name="chevron-forward" size={16} color={colors.textMuted} />
            </Row>
          ); })}
        </Card>
        </>)}

        <SectionLabel>Money</SectionLabel>
        <Card style={styles.group}>
          <Row onPress={() => setShowCurrency(true)}>
            <Text style={[styles.rowLabel, styles.flex, { color: colors.text }]}>Currency for new entries</Text>
            <Value chevron>{`${currency} ${CURRENCIES.find((c) => c.code === currency)?.symbol.trim()}`}</Value>
          </Row>
          <Row onPress={() => setShowCategories(true)}>
            <Text style={[styles.rowLabel, styles.flex, { color: colors.text }]}>Categories</Text>
            <Value chevron>{String(categories.length)}</Value>
          </Row>
          <Row>
            <Text style={[styles.rowLabel, styles.flex, { color: colors.text }]}>Spending alerts</Text>
            <Toggle value={spendingAlerts} onChange={setSpendingAlerts} />
          </Row>
          <Row last>
            <View style={styles.flex}>
              <Text style={[styles.rowLabel, { color: colors.text }]}>Weekly digest</Text>
              <Text style={[styles.rowSub, { color: colors.textMuted }]}>A Sunday summary of your week</Text>
            </View>
            <Toggle value={weeklyDigest} onChange={handleDigestToggle} />
          </Row>
        </Card>

        <SectionLabel>Appearance</SectionLabel>
        <Card style={styles.group}>
          <Row last onPress={toggleTheme}>
            <Text style={[styles.rowLabel, styles.flex, { color: colors.text }]}>Theme</Text>
            <Value chevron>{isDarkMode ? 'Dark' : 'Light'}</Value>
          </Row>
        </Card>

        <SectionLabel>Security</SectionLabel>
        <Card style={styles.group}>
          <Row onPress={() => notify({ title: 'App lock', message: 'Coming soon.' })}>
            <Text style={[styles.rowLabel, styles.flex, { color: colors.text }]}>App lock</Text>
            <Value chevron>Off</Value>
          </Row>
          <Row last onPress={handleExport}>
            <Text style={[styles.rowLabel, styles.flex, { color: colors.text }]}>Export my data</Text>
            <Value chevron />
          </Row>
        </Card>

        <SectionLabel>About & updates</SectionLabel>
        {nativeRelease && (
          <Card style={[styles.group, styles.releaseCard]}>
            <Text style={[styles.rowLabel, { color: colors.text, fontFamily: fonts.sansSemi }]}>Version {nativeRelease.version} available</Text>
            {!!nativeRelease.notes && <Text style={[styles.rowSub, { color: colors.textMuted, marginTop: 4 }]}>{nativeRelease.notes}</Text>}
            <Pressable
              onPress={() => Linking.openURL(nativeRelease.apkUrl)}
              style={[styles.primaryBtn, { backgroundColor: colors.primary }]}
            >
              <Text style={[styles.modalBtnText, { color: colors.onPrimary }]}>Download</Text>
            </Pressable>
          </Card>
        )}
        <Card style={styles.group}>
          <Row>
            <Text style={[styles.rowLabel, styles.flex, { color: colors.text }]}>Version</Text>
            <Value>{currentVersionLabel(APP_VERSION)}</Value>
          </Row>
          <Row last onPress={updateState === 'checking' ? undefined : handleCheckUpdate}>
            <Text style={[styles.rowLabel, styles.flex, { color: colors.text }]}>Check for updates</Text>
            {updateState === 'checking'
              ? <ActivityIndicator color={colors.textMuted} />
              : <Text style={[styles.value, { color: updateState === 'downloaded' ? colors.primary : colors.textMuted }]}>{updateValue}</Text>}
          </Row>
        </Card>

        {user?.isAnonymous && (
          // Guests skip the login screen now (C2), so this is where they keep their data with Google
          <View style={{ marginTop: 28 }}>
            <GoogleSignInButton />
          </View>
        )}
        <Pressable
          onPress={async () => {
            const ok = await confirm({
              title: 'Sign out?',
              message: user?.isAnonymous ? 'You\'re a guest: transactions on this device are lost unless you sign in with Google first.' : 'You can sign back in any time.',
              confirmLabel: 'Sign out',
              destructive: true,
            });
            if (ok) logout();
          }}
          style={styles.signOut}
        >
          <Text style={[styles.signOutText, { color: colors.danger }]}>Sign out</Text>
        </Pressable>
        <Text style={[styles.email, { color: colors.textMuted }]}>{user?.email || ''}</Text>
      </ScrollView>

      <Modal visible={showEditModal} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { backgroundColor: colors.surface }]}>
            <Text style={[styles.modalTitle, { color: colors.text }]}>Edit profile</Text>

            <Text style={[styles.fieldLabel, { color: colors.textMuted }]}>Name</Text>
            <TextInput
              style={[styles.modalInput, { color: colors.text, backgroundColor: colors.bg, borderColor: colors.border }]}
              value={editName}
              onChangeText={setEditName}
              placeholder="Enter your name"
              placeholderTextColor={colors.textFaint}
              autoFocus
            />

            <Text style={[styles.fieldLabel, { color: colors.textMuted }]}>Age</Text>
            <TextInput
              style={[styles.modalInput, { color: colors.text, backgroundColor: colors.bg, borderColor: colors.border }]}
              value={editAge}
              onChangeText={setEditAge}
              placeholder="Optional"
              placeholderTextColor={colors.textFaint}
              keyboardType="number-pad"
            />

            <Text style={[styles.fieldLabel, { color: colors.textMuted }]}>Gender</Text>
            <Segmented options={GENDER_OPTIONS} value={editGender} onChange={setEditGender} />

            <Pressable style={[styles.primaryBtn, { backgroundColor: colors.primary, marginTop: 24 }]} onPress={handleSaveProfile} disabled={saving}>
              <Text style={[styles.modalBtnText, { color: colors.onPrimary }]}>{saving ? 'Saving…' : 'Save'}</Text>
            </Pressable>
            <Pressable style={[styles.textBtn]} onPress={() => setShowEditModal(false)}>
              <Text style={[styles.modalBtnText, { color: colors.textMuted }]}>Cancel</Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      <Modal visible={showCurrency} transparent animationType="fade" onRequestClose={() => setShowCurrency(false)}>
        <Pressable style={styles.modalOverlay} onPress={() => setShowCurrency(false)}>
          <Pressable style={[styles.modalContent, { backgroundColor: colors.surface }]} onPress={() => {}}>
            <Text style={[styles.modalTitle, { color: colors.text }]}>Currency</Text>
            <Text style={[styles.modalNote, { color: colors.textMuted }]}>Used for payments you add from now on. Existing amounts keep their own symbol and aren't converted.</Text>
            {CURRENCIES.map((c, i) => (
              <Row key={c.code} last={i === CURRENCIES.length - 1} onPress={() => { setCurrency(c.code); setShowCurrency(false); }}>
                <Text style={[styles.rowLabel, styles.flex, { color: colors.text }]}>{c.code}  {c.symbol.trim()}</Text>
                {c.code === currency && <Ionicons name="checkmark" size={20} color={colors.primary} />}
              </Row>
            ))}
          </Pressable>
        </Pressable>
      </Modal>

      <Modal visible={showCategories} transparent animationType="slide" onRequestClose={() => setShowCategories(false)}>
        <View style={[styles.modalOverlay, { justifyContent: 'flex-end', padding: 0 }]}>
          <View style={[styles.sheet, { backgroundColor: colors.surface }]}>
            <View style={[styles.rowBetween, { marginBottom: 12 }]}>
              <Text style={[styles.modalTitle, { color: colors.text, marginBottom: 0 }]}>Categories</Text>
              <Pressable onPress={() => setShowCategories(false)}>
                <Text style={[styles.linkText, { color: colors.primary }]}>Done</Text>
              </Pressable>
            </View>
            <View style={styles.addRow}>
              <TextInput
                style={[styles.modalInput, styles.flex, { marginBottom: 0, color: colors.text, backgroundColor: colors.bg, borderColor: colors.border }]}
                value={newCategory}
                onChangeText={setNewCategory}
                placeholder="New category"
                placeholderTextColor={colors.textFaint}
                onSubmitEditing={handleAddCategory}
              />
              <Pressable style={[styles.modalBtn, { borderWidth: 1, borderColor: colors.primary, marginLeft: 8 }]} onPress={handleAddCategory}>
                <Text style={[styles.modalBtnText, { color: colors.primary }]}>Add</Text>
              </Pressable>
            </View>
            <ScrollView style={{ maxHeight: 380 }}>
              {categories.map((c, i) => (
                <Row key={c} last={i === categories.length - 1}>
                  <Text style={[styles.rowLabel, styles.flex, { color: colors.text }]}>{c}</Text>
                  <Pressable onPress={() => handleRemoveCategory(c)} hitSlop={10}>
                    <Ionicons name="trash-outline" size={20} color={colors.danger} />
                  </Pressable>
                </Row>
              ))}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

function SectionLabel({ children }) {
  const { colors } = useTheme();
  return <Text style={[styles.sectionLabel, { color: colors.text }]}>{children}</Text>;
}

function Row({ children, onPress, last }) {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      style={({ pressed }) => [styles.row, !last && { borderBottomWidth: 1, borderBottomColor: colors.border }, pressed && { opacity: 0.6 }]}
    >
      {children}
    </Pressable>
  );
}

function Value({ children, chevron }) {
  const { colors } = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center' }}>
      {children ? <Text style={[styles.value, { color: colors.textMuted }]}>{children}</Text> : null}
      {chevron && <Ionicons name="chevron-forward" size={16} color={colors.textMuted} style={{ marginLeft: 4 }} />}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scroll: { paddingHorizontal: 24, paddingTop: 24, paddingBottom: 40, maxWidth: 720, width: '100%', alignSelf: 'center' },
  flex: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', marginBottom: 12 },
  avatar: { width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center' },
  avatarText: { fontFamily: fonts.serif, fontSize: 26 },
  name: { fontFamily: fonts.serif, fontSize: 30, letterSpacing: -0.5 },
  sub: { fontFamily: fonts.sans, fontSize: 14, lineHeight: 19, marginTop: 2 },
  editBtn: { width: 44, height: 44, borderRadius: 22, borderWidth: 1, alignItems: 'center', justifyContent: 'center', marginLeft: 12 },
  sectionLabel: { fontFamily: fonts.sansSemi, fontSize: 15, marginTop: 24, marginBottom: 10 },
  group: { paddingVertical: 0, paddingHorizontal: 18 },
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 56, paddingVertical: 14 },
  rowLabel: { fontFamily: fonts.sans, fontSize: 16 },
  rowSub: { fontFamily: fonts.sans, fontSize: 13, marginTop: 2 },
  value: { fontFamily: fonts.sans, fontSize: 15 },
  linkText: { fontFamily: fonts.sansMedium, fontSize: 16 },
  bankBadge: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  bankBadgeText: { fontFamily: fonts.sansSemi, fontSize: 13 },
  liveDot: { width: 8, height: 8, borderRadius: 4 },
  signOut: { alignItems: 'center', paddingVertical: 16, marginTop: 24 },
  signOutText: { fontFamily: fonts.sansMedium, fontSize: 16 },
  email: { fontFamily: fonts.sans, fontSize: 13, textAlign: 'center' },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'center', alignItems: 'center', padding: 24 },
  modalContent: { width: '100%', maxWidth: 400, borderRadius: 24, padding: 24 },
  modalTitle: { fontFamily: fonts.serif, fontSize: 26, marginBottom: 16 },
  modalNote: { fontFamily: fonts.sans, fontSize: 13, lineHeight: 18, marginTop: -8, marginBottom: 8 },
  sheet: { borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: 24, paddingBottom: 40, width: '100%', maxWidth: 600, alignSelf: 'center' },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  addRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 8 },
  modalInput: { borderWidth: 1, borderRadius: 14, padding: 14, fontFamily: fonts.sans, fontSize: 16, marginBottom: 12 },
  fieldLabel: { fontFamily: fonts.sansSemi, fontSize: 13, marginBottom: 6 },
  modalActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 8 },
  modalBtn: { paddingVertical: 12, paddingHorizontal: 20, borderRadius: 14 },
  modalBtnText: { fontFamily: fonts.sansSemi, fontSize: 15 },
  textBtn: { minHeight: 44, alignItems: 'center', justifyContent: 'center', marginTop: 4 },
  releaseCard: { paddingVertical: 16, marginBottom: 12 },
  primaryBtn: { marginTop: 14, minHeight: 48, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
});

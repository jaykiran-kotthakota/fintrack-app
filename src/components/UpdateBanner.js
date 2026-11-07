import React, { useEffect, useState } from 'react';
import { View, Text, Pressable, StyleSheet, Linking, Platform } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../theme/ThemeContext';
import { fonts } from '../theme/fonts';
import { autoCheckUpdatesIfDue, applyUpdate } from '../services/appUpdates';

/** Non-blocking banner after the once-a-day launch check: "Update ready — Restart" or a new APK. */
export default function UpdateBanner() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const [result, setResult] = useState(null);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    if (Platform.OS === 'web') return;
    autoCheckUpdatesIfDue().then(setResult).catch(() => {});
  }, []);

  if (dismissed || !result) return null;
  const native = result.native?.available ? result.native : null;
  const ota = result.ota === 'downloaded';
  if (!native && !ota) return null;

  const text = native ? `Version ${native.version} is available` : 'Update ready';
  const action = native ? 'Download' : 'Restart';
  const onAction = native ? () => Linking.openURL(native.apkUrl) : applyUpdate;

  return (
    <View style={[styles.banner, { top: insets.top + 8, backgroundColor: colors.surface, borderColor: colors.border }]}>
      <Text style={[styles.text, { color: colors.text }]} numberOfLines={2}>{text}</Text>
      <Pressable onPress={() => setDismissed(true)} hitSlop={8} style={styles.btn}>
        <Text style={[styles.later, { color: colors.textMuted }]}>Later</Text>
      </Pressable>
      <Pressable onPress={onAction} hitSlop={8} style={styles.btn}>
        <Text style={[styles.action, { color: colors.primary }]}>{action}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    position: 'absolute', left: 16, right: 16, zIndex: 50, flexDirection: 'row', alignItems: 'center',
    borderWidth: 1, borderRadius: 16, paddingLeft: 16, paddingRight: 4, minHeight: 52, elevation: 6,
    shadowColor: '#000', shadowOpacity: 0.08, shadowRadius: 12, shadowOffset: { width: 0, height: 4 },
  },
  text: { flex: 1, fontFamily: fonts.sansMedium, fontSize: 15 },
  btn: { minHeight: 44, minWidth: 44, justifyContent: 'center', paddingHorizontal: 10 },
  later: { fontFamily: fonts.sans, fontSize: 15 },
  action: { fontFamily: fonts.sansSemi, fontSize: 15 },
});

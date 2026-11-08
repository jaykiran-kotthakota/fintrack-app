import React, { useEffect, useRef, useState } from 'react';
import { useDialog } from './Dialog';
import { Animated, Easing, Platform, Pressable, StyleSheet, ToastAndroid } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../theme/ThemeContext';
import { auth } from '../services/firebase';
import { runSmsScan, autoScanIfDue, scanResultMessage } from '../services/smsScan';
import { requestSmsPermission } from '../services/smsReader';
import { describeError } from '../utils/errors';

// SMS reading only exists on Android
export const smsRefreshAvailable = () => Platform.OS === 'android';

function toast(message) {
  if (Platform.OS === 'android') ToastAndroid.show(message, ToastAndroid.SHORT);
}

let running = null; // one scan at a time across Home, Profile and the daily auto-scan

/**
 * { scanning, refresh } — refresh() scans SMS in place and toasts "Added N new transactions".
 * With auto: true it also runs the once-a-day background scan on mount.
 */
export function useSmsRefresh({ onDone, auto = false } = {}) {
  const { notify } = useDialog();
  const [scanning, setScanning] = useState(false);
  const mounted = useRef(true);
  useEffect(() => () => { mounted.current = false; }, []);

  const track = async (work, { quiet }) => {
    if (running) return;
    setScanning(true);
    running = work();
    try {
      const result = await running;
      if (result && !(quiet && !result.added)) toast(scanResultMessage(result));
      if (result) onDone?.();
    } catch (e) {
      if (!quiet) notify({ title: 'Couldn\'t read SMS', message: describeError(e, 'Reading SMS') });
    } finally {
      running = null;
      if (mounted.current) setScanning(false);
    }
  };

  const refresh = () => track(async () => {
    const uid = auth.currentUser?.uid;
    if (!uid) return null;
    if (!(await requestSmsPermission())) {
      notify({ title: 'SMS access is off', message: describeError({ code: 'sms-permission-denied' }, 'Reading SMS') });
      return null;
    }
    return runSmsScan(uid);
  }, { quiet: false });

  useEffect(() => {
    if (auto && smsRefreshAvailable()) track(() => autoScanIfDue(auth.currentUser?.uid), { quiet: true });
  }, []);

  return { scanning, refresh };
}

/** Ionicons "refresh" that spins while a scan runs. */
export function SpinningRefreshIcon({ spinning, size = 22, color }) {
  const turn = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!spinning) return undefined;
    turn.setValue(0);
    const loop = Animated.loop(Animated.timing(turn, { toValue: 1, duration: 900, easing: Easing.linear, useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [spinning]);
  const rotate = turn.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] });
  return (
    <Animated.View style={spinning ? { transform: [{ rotate }] } : null}>
      <Ionicons name="refresh" size={size} color={color} />
    </Animated.View>
  );
}

/** Round header button matching the notifications bell on Home. */
export function SmsRefreshButton({ onDone, auto = false }) {
  const { colors } = useTheme();
  const { scanning, refresh } = useSmsRefresh({ onDone, auto });
  if (!smsRefreshAvailable()) return null;
  return (
    <Pressable
      accessibilityLabel="Refresh from SMS"
      style={[styles.btn, { borderColor: colors.border, backgroundColor: colors.surface }]}
      onPress={refresh}
      disabled={scanning}
    >
      <SpinningRefreshIcon spinning={scanning} color={colors.text} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  btn: { width: 44, height: 44, borderRadius: 22, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
});

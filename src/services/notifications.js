import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { isSelfTransfer } from '../utils/money';
import { formatINR, categoryBreakdown, categoryPhrase } from '../utils/format';

const DIGEST_KEY = 'weekly_digest_enabled';
const DIGEST_TAG = 'weekly-digest';
const DIGEST_HOUR = 9; // Sunday, 9 AM local time

if (Platform.OS !== 'web') {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({ shouldShowAlert: true, shouldPlaySound: false, shouldSetBadge: false }),
  });
}

export async function isDigestEnabled() {
  return (await AsyncStorage.getItem(DIGEST_KEY)) === 'true';
}

async function ensurePermission() {
  if (Platform.OS === 'web') return false;
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('digest', {
      name: 'Weekly digest',
      importance: Notifications.AndroidImportance.DEFAULT,
    });
  }
  const current = await Notifications.getPermissionsAsync();
  if (current.granted) return true;
  const asked = await Notifications.requestPermissionsAsync();
  return asked.granted;
}

function nextSundays(count) {
  const result = [];
  const d = new Date();
  d.setHours(DIGEST_HOUR, 0, 0, 0);
  d.setDate(d.getDate() + ((7 - d.getDay()) % 7));
  if (d <= new Date()) d.setDate(d.getDate() + 7);
  for (let i = 0; i < count; i++) {
    result.push(new Date(d.getTime() + i * 7 * 86400000));
  }
  return result;
}

export function summarise(transactions) {
  const weekAgo = Date.now() - 7 * 86400000;
  const week = transactions.filter((t) => t.date >= weekAgo);
  const { total, items } = categoryBreakdown(week);
  if (!week.length || !total) {
    return 'No spending recorded this week. Open RupeeTrail to add anything we missed.';
  }
  const top = items[0];
  return `You spent ${formatINR(total)} across ${week.filter((t) => t.type === 'debit' && !isSelfTransfer(t)).length} payments. Most went to ${categoryPhrase(top.name)} (${Math.round(top.pct * 100)}%).`;
}

export async function cancelDigest() {
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  await Promise.all(
    scheduled
      .filter((n) => n.content.data?.tag === DIGEST_TAG)
      .map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier))
  );
}

/**
 * Schedules the next Sunday digest with a summary of the last 7 days, plus
 * generic reminders for the following weeks in case the app isn't opened.
 * Called whenever transactions load, so the summary stays fresh.
 */
export async function scheduleWeeklyDigest(transactions) {
  if (Platform.OS === 'web' || !(await isDigestEnabled())) return;
  await cancelDigest();
  const [first, ...rest] = nextSundays(4);
  const base = { data: { tag: DIGEST_TAG }, ...(Platform.OS === 'android' && { channelId: 'digest' }) };
  await Notifications.scheduleNotificationAsync({
    content: { title: 'Your week in RupeeTrail', body: summarise(transactions), ...base },
    trigger: { date: first, ...(Platform.OS === 'android' && { channelId: 'digest' }) },
  });
  for (const date of rest) {
    await Notifications.scheduleNotificationAsync({
      content: { title: 'Your week in RupeeTrail', body: 'Your weekly summary is ready. Tap to see where your money went.', ...base },
      trigger: { date, ...(Platform.OS === 'android' && { channelId: 'digest' }) },
    });
  }
}

// Returns false if the user denied notification permission.
export async function setDigestEnabled(enabled, transactions) {
  if (enabled) {
    if (!(await ensurePermission())) return false;
    await AsyncStorage.setItem(DIGEST_KEY, 'true');
    await scheduleWeeklyDigest(transactions);
  } else {
    await AsyncStorage.setItem(DIGEST_KEY, 'false');
    await cancelDigest();
  }
  return true;
}

// Fires a digest in 5 seconds so the user can see what it looks like.
export async function sendTestDigest(transactions) {
  if (!(await ensurePermission())) return false;
  await Notifications.scheduleNotificationAsync({
    content: { title: 'Your week in RupeeTrail', body: summarise(transactions) },
    trigger: { seconds: 5, ...(Platform.OS === 'android' && { channelId: 'digest' }) },
  });
  return true;
}

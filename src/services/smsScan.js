import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { readRecentSms, hasSmsPermission } from './smsReader';
import { parseSmsBatch, parseBalances, detectAccounts } from '../utils/smsParser';
import { applyReportedBalances } from '../utils/money';
import { listAccounts, updateAccounts } from './accounts';
import { categorizeBatch } from '../utils/categorizer';
import { syncTransactions } from './firebase';

// Per user, so a different account on this phone gets its own first-run screen (Task 7)
const lastScanKey = (uid) => `last_sms_scan_at:${uid}`;
const onboardedKey = (uid) => `sms_onboarded:${uid}`;
const detectedKey = (uid) => `detected_accounts:${uid}`;

/** Bank accounts seen in SMS that the user hasn't added yet, from the last scan. */
export async function getDetectedAccounts(uid) {
  try { return JSON.parse((await AsyncStorage.getItem(detectedKey(uid))) || '[]'); } catch { return []; }
}

// "Avl Bal" in bank SMS updates matching accounts; unknown last4s are remembered for the Money tab.
// Best effort: never fails the scan.
async function updateBalancesFromSms(uid, smsList) {
  try {
    const accounts = await listAccounts();
    const updates = applyReportedBalances(accounts, parseBalances(smsList));
    if (updates.length) await updateAccounts(updates);
    await AsyncStorage.setItem(detectedKey(uid), JSON.stringify(detectAccounts(smsList, accounts)));
  } catch (err) {
    console.log('Balance update skipped', err?.message);
  }
}

// Calendar day in the device's local time zone (Asia/Kolkata for our users)
const localDay = (ms) => new Date(ms).toDateString();

/** True when there's no previous scan, or it happened on an earlier local calendar day. */
export function shouldAutoScan(lastScanAt, now = Date.now()) {
  if (!lastScanAt) return true;
  return localDay(lastScanAt) !== localDay(now) && lastScanAt < now;
}

export async function getLastScanAt(uid) {
  const v = await AsyncStorage.getItem(lastScanKey(uid));
  return v ? Number(v) : null;
}

/** The user has seen the "Scan my SMS" screen and either scanned or chose to add payments themselves. */
export function markSmsOnboarded(uid) {
  return AsyncStorage.setItem(onboardedKey(uid), 'true');
}

/** 'Permission' only until the user has scanned once or skipped; 'Main' after that. */
export async function initialAppRoute(uid) {
  const [onboarded, last] = await Promise.all([AsyncStorage.getItem(onboardedKey(uid)), getLastScanAt(uid)]);
  return onboarded === 'true' || last ? 'Main' : 'Permission';
}

/**
 * Reads the last 90 days of SMS and saves any new transactions. Doesn't ask for permission.
 * @returns {{ found: number, added: number|null }} added is null when saved offline for later
 */
export async function runSmsScan(uid, days = 90) {
  const smsList = await readRecentSms(days);
  const parsed = categorizeBatch(parseSmsBatch(smsList));
  const added = await syncTransactions(parsed);
  await updateBalancesFromSms(uid, smsList);
  await AsyncStorage.multiSet([[lastScanKey(uid), String(Date.now())], [onboardedKey(uid), 'true']]);
  return { found: parsed.length, added };
}

/** Background once-a-day scan: Android only, and only if SMS access was already granted. */
export async function autoScanIfDue(uid) {
  if (Platform.OS !== 'android' || !uid) return null;
  if (!shouldAutoScan(await getLastScanAt(uid))) return null;
  if (!(await hasSmsPermission())) return null;
  return runSmsScan(uid);
}

/** "Added 3 new transactions" / "No new transactions" / offline note */
export function scanResultMessage({ added, found }) {
  if (added == null) return `Found ${found} transaction${found === 1 ? '' : 's'}. They'll sync when you're online.`;
  if (added === 0) return 'No new transactions';
  return `Added ${added} new transaction${added === 1 ? '' : 's'}`;
}

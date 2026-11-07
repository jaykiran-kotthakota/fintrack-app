import * as Updates from 'expo-updates';
import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Application from 'expo-application';
import { compareRelease } from '../utils/updates';

// Short description of what's running, e.g. "v1.1.0 · update of 22 Oct"
export function currentVersionLabel(appVersion) {
  if (!Updates.isEnabled) return `v${appVersion} · development`;
  if (Updates.isEmbeddedLaunch || !Updates.createdAt) return `v${appVersion} · built-in`;
  const date = Updates.createdAt.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
  return `v${appVersion} · update of ${date}`;
}

/**
 * Checks EAS Update for a newer bundle on this build's channel and downloads it.
 * Resolves to 'unsupported' | 'latest' | 'downloaded'. Call applyUpdate() to restart into it.
 */
export async function checkAndDownloadUpdate() {
  if (!Updates.isEnabled) return 'unsupported';
  const check = await Updates.checkForUpdateAsync();
  if (!check.isAvailable) return 'latest';
  await Updates.fetchUpdateAsync();
  return 'downloaded';
}

export function applyUpdate() {
  return Updates.reloadAsync();
}

// ---- Native APK layer (suite spec §6.2) ----

export const RELEASES_URL = 'https://nudge-e8f56.web.app/releases.json';
const LAST_CHECK_KEY = 'last_update_check_at';

/** { available, version?, apkUrl?, notes? } — never throws; a missing/404 releases.json means "no update". */
export async function checkNativeRelease(fetchFn = fetch) {
  if (Platform.OS !== 'android') return { available: false };
  try {
    const res = await fetchFn(RELEASES_URL, { cache: 'no-store' });
    if (!res.ok) return { available: false };
    const body = await res.json();
    return compareRelease(body?.fintrack, Application.nativeBuildVersion);
  } catch (e) {
    return { available: false };
  }
}

/** Both layers, at most once per local calendar day. Null when already checked today. */
export async function autoCheckUpdatesIfDue(fetchFn = fetch, now = Date.now()) {
  const last = Number(await AsyncStorage.getItem(LAST_CHECK_KEY)) || 0;
  if (last && new Date(last).toDateString() === new Date(now).toDateString()) return null;
  await AsyncStorage.setItem(LAST_CHECK_KEY, String(now));
  const [ota, native] = await Promise.all([
    checkAndDownloadUpdate().catch(() => 'error'),
    checkNativeRelease(fetchFn),
  ]);
  return { ota, native };
}

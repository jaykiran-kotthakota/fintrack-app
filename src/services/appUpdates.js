import * as Updates from 'expo-updates';
import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Application from 'expo-application';
import { compareRelease } from '../utils/updates';
import { describeError } from '../utils/errors';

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

// expo-updates reports "nothing to do" situations as errors; they are normal results here.
const QUIET_OTA = /disabled|not enabled|no update|ERR_UPDATES_DISABLED|ERR_NOT_AVAILABLE_IN_DEV_CLIENT|development/i;
const isNetworkError = (e) => /network request failed|failed to fetch|networkerror|network error|timed? ?out|unable to resolve host|offline/i.test(e?.message || '');

async function nativeRelease(fetchFn) {
  if (Platform.OS !== 'android') return { native: { available: false } };
  let res;
  try {
    res = await fetchFn(RELEASES_URL, { cache: 'no-store' });
  } catch (e) {
    return { native: { available: false }, err: e };
  }
  // Missing file, or the hosting fallback serving an HTML page, simply means "nothing published".
  if (!res?.ok) return { native: { available: false } };
  try {
    const body = await res.json();
    return { native: compareRelease(body?.fintrack, Application.nativeBuildVersion) };
  } catch {
    return { native: { available: false } };
  }
}

/** { available, version?, apkUrl?, notes? } — never throws; a missing/404 releases.json means "no update". */
export async function checkNativeRelease(fetchFn = fetch) {
  return (await nativeRelease(fetchFn)).native;
}

async function otaCheck() {
  if (!Updates.isEnabled) return { ota: 'unsupported' };
  try {
    return { ota: await checkAndDownloadUpdate() };
  } catch (e) {
    if (QUIET_OTA.test(`${e?.code || ''} ${e?.message || ''}`)) return { ota: 'latest' };
    return { ota: 'latest', err: e };
  }
}

/**
 * Manual "Check" in Profile: both layers, independently.
 * Resolves { ota: 'unsupported'|'latest'|'downloaded', native, error? }. Only a real network failure,
 * when neither layer found anything, yields `error` (a describeError sentence). Other unexpected
 * errors are logged and treated as "up to date".
 */
export async function checkForUpdates(fetchFn = fetch) {
  const [o, n] = await Promise.all([otaCheck(), nativeRelease(fetchFn)]);
  const out = { ota: o.ota, native: n.native };
  const failures = [o.err, n.err].filter(Boolean);
  failures.filter((e) => !isNetworkError(e)).forEach((e) => console.log('Update check:', e?.message));
  if (failures.some(isNetworkError) && out.ota !== 'downloaded' && !out.native.available) {
    out.error = describeError(new TypeError('Network request failed'), 'Checking for updates');
  }
  return out;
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

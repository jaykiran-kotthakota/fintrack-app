let mockUpdatesEnabled = true;
jest.mock('expo-updates', () => ({ get isEnabled() { return mockUpdatesEnabled; }, checkForUpdateAsync: jest.fn(async () => ({ isAvailable: false })), fetchUpdateAsync: jest.fn(), reloadAsync: jest.fn() }));
jest.mock('expo-application', () => ({ nativeBuildVersion: '3' }));
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import * as Updates from 'expo-updates';
import { checkNativeRelease, autoCheckUpdatesIfDue, RELEASES_URL } from '../appUpdates';

const entry = { version: '1.3.0', versionCode: 4, apkUrl: 'https://expo.dev/a.apk', notes: 'n' };
const ok = (body) => jest.fn(async () => ({ ok: true, status: 200, json: async () => body }));

beforeEach(async () => { await AsyncStorage.clear(); jest.clearAllMocks(); Platform.OS = 'android'; });
afterAll(() => { Platform.OS = 'ios'; });

test('reads the fintrack entry from releases.json', async () => {
  const f = ok({ fintrack: entry, nudge: { versionCode: 99 } });
  expect(await checkNativeRelease(f)).toMatchObject({ available: true, version: '1.3.0' });
  expect(f).toHaveBeenCalledWith(RELEASES_URL, expect.anything());
});
test('a 404 or network failure means no update, not an error', async () => {
  expect(await checkNativeRelease(jest.fn(async () => ({ ok: false, status: 404 })))).toEqual({ available: false });
  expect(await checkNativeRelease(jest.fn(async () => { throw new Error('Network request failed'); }))).toEqual({ available: false });
});
test('skipped on iOS and web', async () => {
  Platform.OS = 'web';
  const f = ok({ fintrack: entry });
  expect(await checkNativeRelease(f)).toEqual({ available: false });
  expect(f).not.toHaveBeenCalled();
});
test('auto-check runs at most once a day', async () => {
  const f = ok({ fintrack: entry });
  const first = await autoCheckUpdatesIfDue(f);
  expect(first).toMatchObject({ ota: 'latest', native: { available: true } });
  expect(await autoCheckUpdatesIfDue(f)).toBeNull();
  expect(Updates.checkForUpdateAsync).toHaveBeenCalledTimes(1);
});

describe('checkForUpdates (manual Check): only real network failures are errors', () => {
  const { checkForUpdates } = require('../appUpdates');
  const html404 = jest.fn(async () => ({ ok: false, status: 404, headers: { get: () => 'text/html' }, json: async () => { throw new SyntaxError('Unexpected token <'); } }));
  const html200 = jest.fn(async () => ({ ok: true, status: 200, headers: { get: () => 'text/html' }, json: async () => { throw new SyntaxError('Unexpected token <'); } }));
  const offline = jest.fn(async () => { throw new TypeError('Network request failed'); });
  afterEach(() => { mockUpdatesEnabled = true; });

  test('Updates disabled → unsupported, no error', async () => {
    mockUpdatesEnabled = false;
    const r = await checkForUpdates(html404);
    expect(r.ota).toBe('unsupported');
    expect(r.error).toBeUndefined();
  });
  test('ERR_UPDATES_DISABLED / "no update available" thrown by expo-updates → latest, no error', async () => {
    Updates.checkForUpdateAsync.mockRejectedValueOnce(Object.assign(new Error('The updates module is disabled'), { code: 'ERR_UPDATES_DISABLED' }));
    expect(await checkForUpdates(html404)).toEqual({ ota: 'latest', native: { available: false } });
    Updates.checkForUpdateAsync.mockRejectedValueOnce(new Error('No update available on channel preview for runtime 1.3.0'));
    expect(await checkForUpdates(html404)).toEqual({ ota: 'latest', native: { available: false } });
  });
  test('releases.json 404 or an HTML page with status 200 → no update, no error', async () => {
    expect(await checkForUpdates(html404)).toEqual({ ota: 'latest', native: { available: false } });
    expect(await checkForUpdates(html200)).toEqual({ ota: 'latest', native: { available: false } });
  });
  test('offline → describeError network message', async () => {
    Updates.checkForUpdateAsync.mockRejectedValueOnce(new Error('Network request failed'));
    const r = await checkForUpdates(offline);
    expect(r.error).toBe("Checking for updates failed — you're offline. Check your connection and try again.");
  });
  test('no error when the other path found an update', async () => {
    Updates.checkForUpdateAsync.mockResolvedValueOnce({ isAvailable: true });
    const r = await checkForUpdates(offline);
    expect(r.ota).toBe('downloaded');
    expect(r.error).toBeUndefined();
  });
});

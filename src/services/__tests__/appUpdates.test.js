jest.mock('expo-updates', () => ({ isEnabled: true, checkForUpdateAsync: jest.fn(async () => ({ isAvailable: false })), fetchUpdateAsync: jest.fn(), reloadAsync: jest.fn() }));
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

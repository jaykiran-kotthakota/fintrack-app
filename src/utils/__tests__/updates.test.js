import { compareRelease } from '../updates';

const remote = { version: '1.3.0', versionCode: 12, apkUrl: 'https://expo.dev/a.apk', notes: 'Fixes' };

test('newer versionCode is available with its details', () => {
  expect(compareRelease(remote, 11)).toEqual({ available: true, version: '1.3.0', apkUrl: 'https://expo.dev/a.apk', notes: 'Fixes' });
});
test('same or older versionCode is not available', () => {
  expect(compareRelease(remote, 12)).toEqual({ available: false });
  expect(compareRelease(remote, 13)).toEqual({ available: false });
});
test('local versionCode as a string (Application.nativeBuildVersion) is compared numerically', () => {
  expect(compareRelease(remote, '9')).toMatchObject({ available: true });
  expect(compareRelease(remote, '100')).toEqual({ available: false });
});
test('missing or malformed remote entry is never available', () => {
  expect(compareRelease(null, 1)).toEqual({ available: false });
  expect(compareRelease({ versionCode: 'x', apkUrl: 'u' }, 1)).toEqual({ available: false });
  expect(compareRelease({ versionCode: 5 }, 1)).toEqual({ available: false });
  expect(compareRelease({ versionCode: 5, apkUrl: 'http://insecure/a.apk' }, 1)).toEqual({ available: false });
});
test('unknown local versionCode is not available', () => {
  expect(compareRelease(remote, null)).toEqual({ available: false });
});

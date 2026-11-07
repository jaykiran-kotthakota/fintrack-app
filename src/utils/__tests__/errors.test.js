import { describeError } from '../errors';

test('Firebase auth codes become sentences', () => {
  expect(describeError({ code: 'auth/network-request-failed' }, 'Sign-in')).toMatch(/offline|connection/i);
  expect(describeError({ code: 'auth/popup-closed-by-user' }, 'Sign-in')).toBe('Google sign-in was cancelled.');
  expect(describeError({ code: 'auth/too-many-requests' }, 'Sign-in')).toMatch(/too many/i);
});
test('Google Sign-In native cancel code', () => {
  expect(describeError({ code: 'SIGN_IN_CANCELLED' }, 'Sign-in')).toBe('Google sign-in was cancelled.');
  expect(describeError({ code: '12501' }, 'Sign-in')).toBe('Google sign-in was cancelled.');
});
test('Firestore permission-denied and unavailable', () => {
  expect(describeError({ code: 'permission-denied' }, 'Saving')).toMatch(/permission/i);
  expect(describeError({ code: 'unavailable' }, 'Saving')).toMatch(/offline.*sync/i);
});
test('network failures', () => {
  expect(describeError(new TypeError('Network request failed'), 'Checking for updates')).toMatch(/^Checking for updates failed — you're offline/);
});
test('permission denials name the setting to change', () => {
  expect(describeError({ code: 'sms-permission-denied' }, 'Reading SMS')).toBe('SMS access is off. Turn it on in Settings → Apps → RupeeTrail → Permissions.');
});
test('falls back to "<context> failed: <message>"', () => {
  expect(describeError(new Error('quota exceeded'), 'Export')).toBe('Export failed: quota exceeded');
  expect(describeError('boom', 'Export')).toBe('Export failed: boom');
  expect(describeError(null, 'Export')).toBe('Export failed: unknown error');
});
test('never returns banned generic text', () => {
  expect(describeError(new Error(''), 'Saving')).not.toMatch(/something went wrong|please try again/i);
});

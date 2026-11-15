import { PermissionsAndroid, Platform } from 'react-native';
import SmsInbox from '../../modules/sms-inbox';

export async function requestSmsPermission() {
  if (Platform.OS !== 'android') return false;
  const granted = await PermissionsAndroid.request(
    PermissionsAndroid.PERMISSIONS.READ_SMS,
    {
      title: 'Read SMS for transaction detection',
      message:
        'RupeeTrail reads bank & UPI SMS on-device to auto-detect transactions. Nothing is sent anywhere except your own Firebase project.',
      buttonPositive: 'Allow',
    }
  );
  return granted === PermissionsAndroid.RESULTS.GRANTED;
}

// Checks without prompting, for the background scan
export async function hasSmsPermission() {
  if (Platform.OS !== 'android') return false;
  return PermissionsAndroid.check(PermissionsAndroid.PERMISSIONS.READ_SMS);
}

/**
 * Reads inbox SMS from the last `days` days, newest first (at most 2000).
 * @returns {Promise<Array<{address: string, body: string, date: number}>>}
 */
export async function readRecentSms(days = 90) {
  if (!SmsInbox) throw new Error('SMS reading needs the Android app (not available in this build).');
  const minDate = Date.now() - days * 24 * 60 * 60 * 1000;
  const list = await SmsInbox.list(minDate, 2000);
  return list.map((s) => ({ address: s.address, body: s.body, date: Number(s.date) }));
}

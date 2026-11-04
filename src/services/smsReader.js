import { PermissionsAndroid, Platform } from 'react-native';
import SmsAndroid from 'react-native-get-sms-android';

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
 * Reads inbox SMS from the last `days` days.
 * @returns {Promise<Array<{address: string, body: string, date: number}>>}
 */
export function readRecentSms(days = 90) {
  return new Promise((resolve, reject) => {
    const minDate = Date.now() - days * 24 * 60 * 60 * 1000;
    const filter = {
      box: 'inbox',
      minDate,
      maxCount: 2000,
    };
    SmsAndroid.list(
      JSON.stringify(filter),
      (fail) => reject(new Error(fail)),
      (count, smsListJson) => {
        const list = JSON.parse(smsListJson);
        resolve(list.map((s) => ({ address: s.address, body: s.body, date: Number(s.date) })));
      }
    );
  });
}

jest.mock('../smsReader', () => ({ readRecentSms: jest.fn(), requestSmsPermission: jest.fn(), hasSmsPermission: jest.fn() }));
jest.mock('../accounts', () => ({ listAccounts: jest.fn(async () => []), updateAccounts: jest.fn() }));
jest.mock('../firebase', () => ({ syncTransactions: jest.fn(), auth: { currentUser: { uid: 'u1' } } }));
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import { shouldAutoScan, initialAppRoute, runSmsScan, autoScanIfDue, markSmsOnboarded } from '../smsScan';
import { readRecentSms, hasSmsPermission } from '../smsReader';
import { syncTransactions } from '../firebase';

const IST = (iso) => new Date(iso + '+05:30').getTime();
const SMS = [{ address: 'VM-HDFCBK', date: 1760000000000, body: 'Sent Rs.250.00\nFrom HDFC Bank A/C *1234\nTo SWIGGY\nOn 20/10/26\nRef 1\n' }];

beforeEach(async () => { await AsyncStorage.clear(); jest.clearAllMocks(); Platform.OS = 'android'; });
afterAll(() => { Platform.OS = 'ios'; });

describe('shouldAutoScan', () => {
  test('missing lastScanAt -> true', () => {
    expect(shouldAutoScan(null, IST('2026-11-04T10:00:00'))).toBe(true);
  });
  test('earlier the same local day -> false', () => {
    expect(shouldAutoScan(IST('2026-11-04T00:05:00'), IST('2026-11-04T23:55:00'))).toBe(false);
  });
  test('an earlier local day -> true', () => {
    expect(shouldAutoScan(IST('2026-11-03T23:59:00'), IST('2026-11-04T00:01:00'))).toBe(true);
  });
  test('uses Asia/Kolkata days, not UTC days', () => {
    // same UTC day, different IST days
    expect(shouldAutoScan(Date.parse('2026-11-04T18:00:00Z'), Date.parse('2026-11-04T19:00:00Z'))).toBe(true);
    // different UTC days, same IST day
    expect(shouldAutoScan(Date.parse('2026-11-03T19:00:00Z'), Date.parse('2026-11-04T10:00:00Z'))).toBe(false);
  });
});

describe('initialAppRoute', () => {
  test('first launch shows the Permission screen', async () => {
    expect(await initialAppRoute('u1')).toBe('Permission');
  });
  test('after a scan the app opens on Main', async () => {
    readRecentSms.mockResolvedValue(SMS);
    syncTransactions.mockResolvedValue({ created: 1, skippedExisting: 0, queued: 0, error: null });
    await runSmsScan('u1');
    expect(await initialAppRoute('u1')).toBe('Main');
  });
  test('after "I\'ll add transactions myself" the app opens on Main', async () => {
    await markSmsOnboarded('u1');
    expect(await initialAppRoute('u1')).toBe('Main');
  });
  test('per user: another account still gets the Permission screen', async () => {
    await markSmsOnboarded('u1');
    expect(await initialAppRoute('u2')).toBe('Permission');
  });
});

test('runSmsScan reports how many new transactions were added', async () => {
  readRecentSms.mockResolvedValue(SMS);
  syncTransactions.mockResolvedValue({ created: 1, skippedExisting: 0, queued: 0, error: null });
  expect(await runSmsScan('u1')).toMatchObject({ added: 1, found: 1, created: 1 });
  expect(syncTransactions.mock.calls[0][0][0]).toMatchObject({ amount: 250, merchant: 'SWIGGY', category: expect.any(String) });
});

describe('autoScanIfDue', () => {
  beforeEach(() => { readRecentSms.mockResolvedValue(SMS); syncTransactions.mockResolvedValue({ created: 1, skippedExisting: 0, queued: 0, error: null }); });
  test('runs once a day when SMS permission is already granted', async () => {
    hasSmsPermission.mockResolvedValue(true);
    expect(await autoScanIfDue('u1')).toMatchObject({ added: 1, found: 1 });
    expect(await autoScanIfDue('u1')).toBeNull();
    expect(readRecentSms).toHaveBeenCalledTimes(1);
  });
  test('never prompts: no permission, no scan', async () => {
    hasSmsPermission.mockResolvedValue(false);
    expect(await autoScanIfDue('u1')).toBeNull();
    expect(readRecentSms).not.toHaveBeenCalled();
  });
  test('not on iOS or web', async () => {
    hasSmsPermission.mockResolvedValue(true);
    Platform.OS = 'web';
    expect(await autoScanIfDue('u1')).toBeNull();
  });
});

describe('balances during the scan', () => {
  const { listAccounts, updateAccounts } = require('../accounts');
  const { getDetectedAccounts } = require('../smsScan');
  const BAL = [{ address: 'VM-HDFCBK', date: 1760000000000, body: 'Sent Rs.250.00\nFrom HDFC Bank A/C *1234\nTo SWIGGY\nOn 20/10/26\nAvl Bal Rs 9,750.00\n' }];

  test('updates a matching account with the SMS balance', async () => {
    readRecentSms.mockResolvedValue(BAL);
    syncTransactions.mockResolvedValue({ created: 1, skippedExisting: 0, queued: 0, error: null });
    listAccounts.mockResolvedValue([{ id: 'a', kind: 'bank', last4: '1234', openingAt: '2025-01-01T00:00:00Z' }]);
    await runSmsScan('u1');
    expect(updateAccounts).toHaveBeenCalledWith([expect.objectContaining({ id: 'a', reportedBalance: 9750 })]);
  });

  test('remembers accounts seen in SMS but not added yet', async () => {
    readRecentSms.mockResolvedValue(BAL);
    syncTransactions.mockResolvedValue({ created: 1, skippedExisting: 0, queued: 0, error: null });
    listAccounts.mockResolvedValue([]);
    await runSmsScan('u1');
    expect(await getDetectedAccounts('u1')).toEqual([{ bankName: 'HDFC', last4: '1234' }]);
  });

  test('an accounts failure never fails the scan', async () => {
    readRecentSms.mockResolvedValue(BAL);
    syncTransactions.mockResolvedValue({ created: 1, skippedExisting: 0, queued: 0, error: null });
    listAccounts.mockRejectedValue(new Error('offline'));
    await expect(runSmsScan('u1')).resolves.toMatchObject({ found: 1, added: 1 });
  });
});

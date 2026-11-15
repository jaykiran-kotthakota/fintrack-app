jest.mock('firebase/firestore', () => require('../../test/fakeFirebase').firestore);
jest.mock('firebase/auth', () => require('../../test/fakeFirebase').auth);
jest.mock('firebase/app', () => require('../../test/fakeFirebase').app);
jest.mock('firebase/analytics', () => require('../../test/fakeFirebase').analytics);
jest.mock('../smsReader', () => ({ readRecentSms: jest.fn(), hasSmsPermission: jest.fn(), requestSmsPermission: jest.fn() }));
import AsyncStorage from '@react-native-async-storage/async-storage';
import { state, reset } from '../../test/fakeFirebase';
import { readRecentSms } from '../smsReader';
import { runSmsScan, getLastScanReport } from '../smsScan';
import { syncTransactions, flushPendingWrites, getSyncStatus } from '../firebase';

const fixture = require('../../utils/__fixtures__/sms.json');
const INBOX = fixture.map((s, i) => ({ address: `VM-${s.bank}BK`, body: s.body, date: 1761000000000 + i * 60000 }));
const tx = (n) => ({ amount: 100 + n, type: 'debit', merchant: `M${n}`, date: 1761000000000 + n * 60000, category: 'Food & Dining', source: 'sms' });

beforeEach(async () => {
  reset();
  await AsyncStorage.clear();
  readRecentSms.mockImplementation(async () => INBOX.map((s) => ({ ...s })));
  jest.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => console.warn.mockRestore());

test('syncTransactions reports created / skipped / queued', async () => {
  expect(await syncTransactions([tx(1), tx(2)])).toEqual({ created: 2, skippedExisting: 0, queued: 0, error: null });
  expect(await syncTransactions([tx(1), tx(3)])).toEqual({ created: 1, skippedExisting: 1, queued: 0, error: null });
});

test('a background commit that fails after the 4 s timeout is recorded, not swallowed', async () => {
  jest.useFakeTimers();
  try {
    state.readFailures = { transactions: { code: 'permission-denied', message: 'Missing or insufficient permissions.', delayMs: 6000 } };
    const p = syncTransactions([tx(1)]);
    await jest.advanceTimersByTimeAsync(10000);
    const res = await p;
    expect(res.queued).toBe(1);
    const status = await getSyncStatus('u1');
    expect(status.pending).toBe(1);
    expect(status.lastError).toMatchObject({ code: 'permission-denied' });
    expect(console.warn).toHaveBeenCalledWith('[sync] background commit failed', 'permission-denied', expect.any(String));
  } finally { jest.useRealTimers(); }
});

test('a failing flush is recorded; a later successful flush clears it', async () => {
  state.offline = true;
  const p = syncTransactions([tx(1)]);
  await new Promise((r) => setTimeout(r, 4100));
  await p;
  state.offline = false;
  state.readFailures = { transactions: { code: 'permission-denied' } };
  await flushPendingWrites();
  expect((await getSyncStatus('u1')).lastError).toMatchObject({ code: 'permission-denied' });
  state.readFailures = {};
  await flushPendingWrites();
  const status = await getSyncStatus('u1');
  expect(status).toMatchObject({ pending: 0, lastError: null });
}, 10000);

test('runSmsScan returns and stores a ScanReport', async () => {
  const report = await runSmsScan('u1');
  expect(report).toMatchObject({ read: INBOX.length, newestSmsAt: INBOX[INBOX.length - 1].date, queued: 0, error: null });
  expect(report.parsed).toBeGreaterThan(0);
  expect(report.created + report.skippedExisting).toBe(report.parsed);
  expect(await getLastScanReport('u1')).toEqual(report);
});

test('a scan whose SMS read fails stores the error and rethrows', async () => {
  readRecentSms.mockRejectedValueOnce(new Error('Permission denied'));
  await expect(runSmsScan('u1')).rejects.toThrow('Permission denied');
  expect((await getLastScanReport('u1')).error).toMatch(/SMS/);
});

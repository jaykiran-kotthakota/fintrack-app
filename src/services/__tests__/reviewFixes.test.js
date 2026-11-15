jest.mock('firebase/firestore', () => require('../../test/fakeFirebase').firestore);
jest.mock('firebase/auth', () => require('../../test/fakeFirebase').auth);
jest.mock('firebase/app', () => require('../../test/fakeFirebase').app);
jest.mock('firebase/analytics', () => require('../../test/fakeFirebase').analytics);
import AsyncStorage from '@react-native-async-storage/async-storage';
import { store, state, reset } from '../../test/fakeFirebase';
import { listInvestments, saveInvestment, deleteInvestment } from '../investments';
import { syncTransactions, flushPendingWrites, updateTransaction } from '../firebase';
import { scanResultMessage } from '../smsScan';
import { valuation } from '../../utils/investments';

const tx = (n) => ({ amount: 100 + n, type: 'debit', merchant: `M${n}`, date: 1761000000000 + n * 60000, category: 'Food & Dining', source: 'sms' });
beforeEach(async () => { reset(); await AsyncStorage.clear(); jest.spyOn(console, 'warn').mockImplementation(() => {}); jest.spyOn(console, 'log').mockImplementation(() => {}); });
afterEach(() => jest.restoreAllMocks());

test('I1: an offline-created investment survives a list whose retry write fails', async () => {
  state.offline = true;
  const p = saveInvestment({ type: 'fd', name: 'SBI FD', principal: 100000, ratePct: 7, startDate: '2026-01-01', tenureMonths: 12 });
  await new Promise((r) => setTimeout(r, 4200));
  const saved = await p;
  state.offline = false;
  state.commitError = { code: 'permission-denied' }; // retry rejected
  const fs = require('../../test/fakeFirebase').firestore;
  const realSet = fs.setDoc;
  fs.setDoc = () => Promise.reject(Object.assign(new Error('denied'), { code: 'permission-denied' }));
  try {
    expect((await listInvestments()).map((i) => i.id)).toContain(saved.id);
    expect((await listInvestments()).map((i) => i.id)).toContain(saved.id); // still kept for the next retry
  } finally { fs.setDoc = realSet; }
}, 15000);

test('I1: a failed delete does not bring the investment back', async () => {
  const saved = await saveInvestment({ type: 'other', name: 'Bond', invested: 5000 });
  const fs = require('../../test/fakeFirebase').firestore;
  const realDel = fs.deleteDoc;
  fs.deleteDoc = () => Promise.reject(Object.assign(new Error('denied'), { code: 'permission-denied' }));
  try {
    await deleteInvestment(saved.id);
    expect((await listInvestments()).map((i) => i.id)).not.toContain(saved.id);
    expect((await listInvestments()).map((i) => i.id)).not.toContain(saved.id); // tombstone kept until the delete lands
  } finally { fs.deleteDoc = realDel; }
}, 15000);

test('I2: a flush racing a slow background commit never overwrites a later user edit', async () => {
  jest.useFakeTimers();
  try {
    state.commitDelayMs = 6000;
    const p = syncTransactions([tx(1)]);       // times out at 4 s, commit lands at 6 s, CREATE stays queued until then
    await jest.advanceTimersByTimeAsync(4500);
    await p;
    const f = flushPendingWrites();            // starts while the original commit is still in flight
    await jest.advanceTimersByTimeAsync(2000); // original commit lands at ~6 s
    const key = [...store.keys()].find((k) => k.startsWith('users/u1/transactions/'));
    store.set(key, { ...store.get(key), category: 'Rent' }); // user recategorises right after
    await jest.advanceTimersByTimeAsync(20000);
    await f;
    expect(store.get(key).category).toBe('Rent');
  } finally { jest.useRealTimers(); }
});

test('I3: a slow save is reported as saving in the background, not offline', () => {
  expect(scanResultMessage({ added: null, found: 287, pendingReason: 'slow' })).toBe('Saving 287 transactions in the background — they’ll appear in a moment.');
  expect(scanResultMessage({ added: null, found: 5, pendingReason: 'offline' })).toBe("Found 5 transactions. They'll sync when you're online.");
});

test('I7: an investment with no start date does not crash valuation', () => {
  expect(() => valuation({ type: 'fd', principal: 1000, ratePct: 7, tenureMonths: 12 }, '2026-11-15')).not.toThrow();
  expect(valuation({ type: 'mf', mode: 'sip', sipAmount: 500, sipDay: 5 }, '2026-11-15').invested).toBe(0);
});

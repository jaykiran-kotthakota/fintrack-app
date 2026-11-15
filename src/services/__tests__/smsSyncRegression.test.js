jest.mock('firebase/firestore', () => require('../../test/fakeFirebase').firestore);
jest.mock('firebase/auth', () => require('../../test/fakeFirebase').auth);
jest.mock('firebase/app', () => require('../../test/fakeFirebase').app);
jest.mock('firebase/analytics', () => require('../../test/fakeFirebase').analytics);
import AsyncStorage from '@react-native-async-storage/async-storage';
import { state, store, reset } from '../../test/fakeFirebase';
import { syncTransactions, flushPendingWrites, getSyncStatus, deleteTransaction } from '../firebase';

const tx = (n) => ({ amount: 100 + n, type: 'debit', merchant: `M${n}`, date: 1761000000000 + n * 60000, source: 'sms' });
const idOf = (t) => `${t.date}_${Math.round(t.amount * 100)}_${t.merchant}`;

beforeEach(async () => {
  reset();
  await AsyncStorage.clear();
  jest.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => console.warn.mockRestore());

test('an unreadable deleted collection (permission-denied) never blocks saving new transactions', async () => {
  state.readFailures = { deleted: { code: 'permission-denied', message: 'Missing or insufficient permissions.' } };
  const res = await syncTransactions([tx(1), tx(2)]);
  expect(res).toMatchObject({ created: 2, queued: 0, error: null });
  expect(store.has(`users/u1/transactions/${idOf(tx(1))}`)).toBe(true);
  expect(console.warn).toHaveBeenCalledWith('[sync] deleted list unreadable, saving anyway', 'permission-denied', expect.any(String));
});

test('a readable deleted collection still stops a re-scan resurrecting a deleted transaction', async () => {
  await syncTransactions([tx(1)]);
  await deleteTransaction(idOf(tx(1)));
  expect((await syncTransactions([tx(1)])).created).toBe(0);
});

test('a stuck queue of 308 creates, 290 already on the server, drains: 18 created, queue empty', async () => {
  const all = Array.from({ length: 308 }, (_, i) => tx(i));
  all.slice(0, 290).forEach((t) => store.set(`users/u1/transactions/${idOf(t)}`, t));
  await AsyncStorage.setItem('pending_writes:u1', JSON.stringify(all.map((t) => ({ action: 'CREATE', id: idOf(t), data: t }))));
  state.readFailures = { deleted: { code: 'permission-denied' } };
  await flushPendingWrites();
  const created = [...store.keys()].filter((k) => k.startsWith('users/u1/transactions/')).length;
  expect(created).toBe(308);
  expect(await getSyncStatus('u1')).toMatchObject({ pending: 0, lastError: null });
});

test('a flush failing part-way keeps the chunks that already landed out of the queue', async () => {
  const all = Array.from({ length: 250 }, (_, i) => tx(i));
  await AsyncStorage.setItem('pending_writes:u1', JSON.stringify(all.map((t) => ({ action: 'CREATE', id: idOf(t), data: t }))));
  const fb = require('../../test/fakeFirebase').firestore;
  const orig = fb.writeBatch;
  let n = 0;
  fb.writeBatch = () => { const b = orig(); const c = b.commit; b.commit = async () => { if (++n === 2) throw Object.assign(new Error('quota'), { code: 'resource-exhausted' }); return c(); }; return b; };
  try {
    await flushPendingWrites();
  } finally { fb.writeBatch = orig; }
  const status = await getSyncStatus('u1');
  expect(status.pending).toBe(150);
  expect(status.lastError).toMatchObject({ code: 'resource-exhausted' });
});

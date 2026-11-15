jest.mock('firebase/firestore', () => require('../../test/fakeFirebase').firestore);
jest.mock('firebase/auth', () => require('../../test/fakeFirebase').auth);
jest.mock('firebase/app', () => require('../../test/fakeFirebase').app);
jest.mock('firebase/analytics', () => require('../../test/fakeFirebase').analytics);
import AsyncStorage from '@react-native-async-storage/async-storage';
import { store, state, reset } from '../../test/fakeFirebase';
import { syncTransactions, updateTransaction, deleteTransaction, flushPendingWrites, fetchTransactions } from '../firebase';

const tx = (n, extra) => ({ date: 1760000000000 + n, amount: 100 + n, merchant: `M${n}`, type: 'debit', category: 'Shopping', raw: 'x', bank: 'HDFC', ...extra });

beforeEach(async () => { reset(); await AsyncStorage.clear(); });

describe('C3 rescan', () => {
  test('C3 re-scan does not overwrite a user-edited category', async () => {
    await syncTransactions([tx(1)]);
    const [saved] = await fetchTransactions();
    await updateTransaction(saved.id, { ...saved, category: 'Food & Dining' });
    await syncTransactions([tx(1)]);
    const [after] = await fetchTransactions();
    expect(after.category).toBe('Food & Dining');
  });

  test('C3 re-scan does not recreate a deleted transaction', async () => {
    await syncTransactions([tx(1)]);
    const [saved] = await fetchTransactions();
    await deleteTransaction(saved.id);
    await syncTransactions([tx(1)]);
    expect(await fetchTransactions()).toHaveLength(0);
  });
});

test('I10 2,000 transactions are written in batches of at most 450', async () => {
  await syncTransactions(Array.from({ length: 2000 }, (_, i) => tx(i)));
  expect(state.commits.length).toBeGreaterThan(1);
  expect(Math.max(...state.commits)).toBeLessThanOrEqual(450);
  expect(await fetchTransactions()).toHaveLength(2000);
});

describe('I8 offline queue', () => {
  test('I8 item queued during a flush survives the flush', async () => {
    await AsyncStorage.setItem('pending_writes:u1', JSON.stringify([{ action: 'SET', id: 'a', data: { category: 'X' } }]));
    const flushing = flushPendingWrites();
    // queued while the flush is in flight
    const q = JSON.parse(await AsyncStorage.getItem('pending_writes:u1'));
    await AsyncStorage.setItem('pending_writes:u1', JSON.stringify([...q, { action: 'SET', id: 'b', data: { category: 'Y' } }]));
    await flushing;
    const left = JSON.parse((await AsyncStorage.getItem('pending_writes:u1')) || '[]');
    expect(left.map((w) => w.id)).toEqual(['b']);
    expect(store.get('users/u1/transactions/a')).toEqual({ category: 'X' });
  });
});

test('I9 an offline edit does not hang the save spinner', async () => {
  state.offline = true;
  jest.useFakeTimers();
  let done = false;
  updateTransaction('a', { category: 'X' }).then(() => { done = true; });
  await jest.advanceTimersByTimeAsync(10000);
  jest.useRealTimers();
  expect(done).toBe(true);
  expect(JSON.parse(await AsyncStorage.getItem('pending_writes:u1'))).toHaveLength(1);
});

test('Task 6 getTransaction returns the saved edit', async () => {
  await syncTransactions([tx(1)]);
  const [saved] = await fetchTransactions();
  await updateTransaction(saved.id, { category: 'Health' });
  const { getTransaction } = require('../firebase');
  expect((await getTransaction(saved.id)).category).toBe('Health');
});

test('Task 7 syncTransactions returns how many were new', async () => {
  expect((await syncTransactions([tx(1), tx(2)])).created).toBe(2);
  expect((await syncTransactions([tx(1), tx(2), tx(3)])).created).toBe(1);
});

describe('final review', () => {
  test('re-scan after a parser change to the merchant name does not duplicate the SMS', async () => {
    await syncTransactions([tx(1, { merchant: 'VPA merchant@ybl', raw: 'Rs.101 debited ... to VPA merchant@ybl' })]);
    await syncTransactions([tx(1, { merchant: 'merchant@ybl', raw: 'Rs.101 debited ... to VPA merchant@ybl' })]);
    expect(await fetchTransactions()).toHaveLength(1);
  });

  test('re-scan does not bring back a deleted SMS whose merchant name changed', async () => {
    await syncTransactions([tx(1, { merchant: 'VPA m@ybl', raw: 'sms body' })]);
    const [saved] = await fetchTransactions();
    await deleteTransaction(saved.id);
    await syncTransactions([tx(1, { merchant: 'm@ybl', raw: 'sms body' })]);
    expect(await fetchTransactions()).toHaveLength(0);
  });

  test('when existing ids only come from an empty offline cache, creates are queued, not blind-written', async () => {
    await syncTransactions([tx(1)]);
    const [saved] = await fetchTransactions();
    await updateTransaction(saved.id, { category: 'Health' });
    state.cacheOnly = true;
    await syncTransactions([tx(1)]);
    state.cacheOnly = false;
    expect((await fetchTransactions())[0].category).toBe('Health');
  });
});

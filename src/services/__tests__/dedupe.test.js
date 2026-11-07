jest.mock('firebase/firestore', () => require('../../test/fakeFirebase').firestore);
jest.mock('firebase/auth', () => require('../../test/fakeFirebase').auth);
jest.mock('firebase/app', () => require('../../test/fakeFirebase').app);
jest.mock('firebase/analytics', () => require('../../test/fakeFirebase').analytics);
import AsyncStorage from '@react-native-async-storage/async-storage';
import { store, state, reset } from '../../test/fakeFirebase';
import { dedupeTransactionsOnce } from '../firebase';

const base = { date: 1761000000000, amount: 70, type: 'debit', category: 'Food & Dining', bank: 'HDFC', raw: 'Sent Rs.70.00 To CAFE Ref 1' };
const put = (id, extra) => store.set(`users/u1/transactions/${id}`, { ...base, ...extra });
const ids = () => [...store.keys()].filter((k) => k.startsWith('users/u1/transactions/')).map((k) => k.split('/').pop()).sort();

beforeEach(async () => { reset(); await AsyncStorage.clear(); });

test('removes exact duplicates by source message, keeping the oldest', async () => {
  put('a_old', { merchant: 'CAFE', createdAt: 1 });
  put('b_new', { merchant: 'CAFE', createdAt: 2 });
  put('other', { merchant: 'X', raw: 'different sms' });
  expect(await dedupeTransactionsOnce()).toBe(1);
  expect(ids()).toEqual(['a_old', 'other']);
});

test('never deletes a copy the user edited', async () => {
  put('a_old', { merchant: 'CAFE', createdAt: 1 });
  put('b_new', { merchant: 'CAFE', createdAt: 2, category: 'Travel' });
  expect(await dedupeTransactionsOnce()).toBe(0);
  expect(ids()).toEqual(['a_old', 'b_new']);
});

test('keeps manual entries and runs only once per user', async () => {
  put('manual_1', { merchant: 'M', raw: 'Manually added/edited', source: 'manual' });
  put('manual_2', { merchant: 'M', raw: 'Manually added/edited', source: 'manual' });
  expect(await dedupeTransactionsOnce()).toBe(0);
  put('x1', { merchant: 'CAFE' }); put('x2', { merchant: 'CAFE' });
  expect(await dedupeTransactionsOnce()).toBe(0);
  expect(ids()).toHaveLength(4);
});

test('offline or cache-only: does nothing and tries again next time', async () => {
  put('x1', { merchant: 'CAFE' }); put('x2', { merchant: 'CAFE' });
  state.cacheOnly = true;
  expect(await dedupeTransactionsOnce()).toBe(0);
  state.cacheOnly = false;
  expect(await dedupeTransactionsOnce()).toBe(1);
});

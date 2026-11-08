jest.mock('firebase/firestore', () => require('../../test/fakeFirebase').firestore);
jest.mock('firebase/auth', () => require('../../test/fakeFirebase').auth);
jest.mock('firebase/app', () => require('../../test/fakeFirebase').app);
jest.mock('firebase/analytics', () => require('../../test/fakeFirebase').analytics);
import AsyncStorage from '@react-native-async-storage/async-storage';
import { store, state, reset } from '../../test/fakeFirebase';
import { listAccounts, saveAccount, deleteAccount } from '../accounts';

beforeEach(async () => { reset(); await AsyncStorage.clear(); });

test('saveAccount writes users/{uid}/accounts/{id} and listAccounts reads it back', async () => {
  const saved = await saveAccount({ kind: 'bank', name: 'HDFC', last4: '1234', openingBalance: 100 });
  expect(saved.id).toBeTruthy();
  expect(store.get(`users/u1/accounts/${saved.id}`)).toMatchObject({ name: 'HDFC', closed: false });
  expect(await listAccounts()).toEqual([expect.objectContaining({ id: saved.id, name: 'HDFC' })]);
});

test('offline: save returns quickly, the account shows from cache and syncs on the next online list', async () => {
  jest.useFakeTimers();
  state.offline = true;
  const p = saveAccount({ kind: 'loan', name: 'Car', openingBalance: 5000 });
  await jest.advanceTimersByTimeAsync(5000);
  const saved = await p;
  jest.useRealTimers();
  expect(await listAccounts()).toEqual([expect.objectContaining({ id: saved.id, name: 'Car' })]);
  state.offline = false;
  await listAccounts();
  expect(store.get(`users/u1/accounts/${saved.id}`)).toMatchObject({ name: 'Car' });
});

test('deleteAccount removes it', async () => {
  const saved = await saveAccount({ kind: 'bank', name: 'X', openingBalance: 0 });
  await deleteAccount(saved.id);
  expect(await listAccounts()).toEqual([]);
  expect(store.has(`users/u1/accounts/${saved.id}`)).toBe(false);
});

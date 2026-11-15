jest.mock('firebase/firestore', () => require('../../test/fakeFirebase').firestore);
jest.mock('firebase/auth', () => require('../../test/fakeFirebase').auth);
jest.mock('firebase/app', () => require('../../test/fakeFirebase').app);
jest.mock('firebase/analytics', () => require('../../test/fakeFirebase').analytics);
import AsyncStorage from '@react-native-async-storage/async-storage';
import { store, state, reset } from '../../test/fakeFirebase';
import { listInvestments, saveInvestment, deleteInvestment, updateInvestmentValue } from '../investments';

beforeEach(async () => { reset(); await AsyncStorage.clear(); });

test('save, list and delete round trip through users/{uid}/investments', async () => {
  const saved = await saveInvestment({ type: 'stock', name: 'Infosys', qty: 10, avgPrice: 1500 });
  expect(saved.id).toBeTruthy();
  expect(saved.createdAt).toBeTruthy();
  expect(saved.updatedAt).toBeTruthy();
  expect(store.get(`users/u1/investments/${saved.id}`)).toMatchObject({ name: 'Infosys', closed: false });
  expect(JSON.parse(await AsyncStorage.getItem('investments:u1'))).toEqual([expect.objectContaining({ id: saved.id })]);
  expect(await listInvestments()).toEqual([expect.objectContaining({ id: saved.id, name: 'Infosys' })]);
  await deleteInvestment(saved.id);
  expect(await listInvestments()).toEqual([]);
  expect(store.has(`users/u1/investments/${saved.id}`)).toBe(false);
});

test('editing keeps createdAt', async () => {
  const saved = await saveInvestment({ type: 'gold', name: 'Coins', grams: 10, buyPricePerGram: 6000 });
  const again = await saveInvestment({ ...saved, grams: 12 });
  expect(again.createdAt).toBe(saved.createdAt);
  expect(again.id).toBe(saved.id);
});

test('offline save stays on the phone and is sent on the next listInvestments', async () => {
  jest.useFakeTimers();
  state.offline = true;
  const p = saveInvestment({ type: 'fd', name: 'SBI FD', principal: 100000, ratePct: 7, startDate: '2025-11-15', tenureMonths: 12 });
  await jest.advanceTimersByTimeAsync(5000);
  const saved = await p;
  jest.useRealTimers();
  expect(await listInvestments()).toEqual([expect.objectContaining({ id: saved.id, name: 'SBI FD' })]);
  state.offline = false;
  await listInvestments();
  expect(store.get(`users/u1/investments/${saved.id}`)).toMatchObject({ name: 'SBI FD' });
});

test('updateInvestmentValue stamps valueUpdatedAt', async () => {
  const saved = await saveInvestment({ type: 'stock', name: 'TCS', qty: 1, avgPrice: 3000 });
  const upd = await updateInvestmentValue(saved.id, { currentPrice: 3300 });
  expect(upd).toMatchObject({ currentPrice: 3300, qty: 1 });
  expect(upd.valueUpdatedAt).toBeTruthy();
  expect(store.get(`users/u1/investments/${saved.id}`)).toMatchObject({ currentPrice: 3300 });
});

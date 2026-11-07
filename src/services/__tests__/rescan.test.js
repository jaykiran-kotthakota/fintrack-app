jest.mock('firebase/firestore', () => require('../../test/fakeFirebase').firestore);
jest.mock('firebase/auth', () => require('../../test/fakeFirebase').auth);
jest.mock('firebase/app', () => require('../../test/fakeFirebase').app);
jest.mock('firebase/analytics', () => require('../../test/fakeFirebase').analytics);
jest.mock('../smsReader', () => ({ readRecentSms: jest.fn(), hasSmsPermission: jest.fn(), requestSmsPermission: jest.fn() }));
import AsyncStorage from '@react-native-async-storage/async-storage';
import { store, state, reset } from '../../test/fakeFirebase';
import { readRecentSms } from '../smsReader';
import { runSmsScan } from '../smsScan';
import { flushPendingWrites } from '../firebase';

const fixture = require('../../utils/__fixtures__/sms.json');
const INBOX = fixture.map((s, i) => ({ address: `VM-${s.bank}BK`, body: s.body, date: 1761000000000 + i * 60000 }));
const docCount = () => [...store.keys()].filter((k) => k.startsWith('users/u1/transactions/')).length;

beforeEach(async () => { reset(); await AsyncStorage.clear(); readRecentSms.mockImplementation(async () => INBOX.map((s) => ({ ...s }))); });

test('scan twice with the same SMS: second scan adds 0 and doc count is unchanged', async () => {
  const first = await runSmsScan('u1');
  expect(first.added).toBeGreaterThan(0);
  const count = docCount();
  const second = await runSmsScan('u1');
  expect(second.added).toBe(0);
  expect(docCount()).toBe(count);
});

test('a slow save that outlives the 4 s timeout does not create anything twice', async () => {
  jest.useFakeTimers();
  try {
    state.commitDelayMs = 6000;
    const p1 = runSmsScan('u1');
    await jest.advanceTimersByTimeAsync(10000);
    await p1;
    const count = docCount();
    const p2 = runSmsScan('u1');
    const f = flushPendingWrites();
    await jest.advanceTimersByTimeAsync(20000);
    const second = await p2; await f;
    expect(second.added || 0).toBe(0);
    expect(docCount()).toBe(count);
  } finally { jest.useRealTimers(); }
});

import { getPendingWritesCount } from '../firebase';

test('a save slower than the 4 s timeout is not left in the offline queue once it lands', async () => {
  jest.useFakeTimers();
  try {
    state.commitDelayMs = 6000;
    for (let i = 0; i < 3; i++) {
      const p = runSmsScan('u1');
      await jest.advanceTimersByTimeAsync(10000);
      await p;
    }
    expect(await getPendingWritesCount()).toBe(0);
  } finally { jest.useRealTimers(); }
});

test('queuing the same scan twice offline keeps one copy of each write', async () => {
  state.offline = true;
  jest.useFakeTimers();
  try {
    for (let i = 0; i < 2; i++) {
      const p = runSmsScan('u1');
      await jest.advanceTimersByTimeAsync(5000);
      await p;
    }
  } finally { jest.useRealTimers(); }
  const ids = JSON.parse(await AsyncStorage.getItem('pending_writes:u1')).map((w) => w.id);
  expect(new Set(ids).size).toBe(ids.length);
});

test('an edit queued while an older edit of the same doc is flushing survives', async () => {
  const { updateTransaction, flushPendingWrites: flush } = require('../firebase');
  state.offline = true;
  jest.useFakeTimers();
  try {
    const p = updateTransaction('t1', { category: 'A' });
    await jest.advanceTimersByTimeAsync(5000); await p;
    state.offline = false; state.commitDelayMs = 1000;
    const f = flush();
    await jest.advanceTimersByTimeAsync(10);
    state.offline = true;
    const q = updateTransaction('t1', { category: 'B' });
    state.offline = false;
    await jest.advanceTimersByTimeAsync(6000); await f; await q;
  } finally { jest.useRealTimers(); }
  expect(store.get('users/u1/transactions/t1').category).toBe('B');
});

jest.mock('firebase/firestore', () => require('../../test/fakeFirebase').firestore);
jest.mock('firebase/auth', () => require('../../test/fakeFirebase').auth);
jest.mock('firebase/app', () => require('../../test/fakeFirebase').app);
jest.mock('firebase/analytics', () => require('../../test/fakeFirebase').analytics);
jest.mock('../notifications', () => ({ cancelDigest: jest.fn(async () => {}) }));
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as fbAuth from 'firebase/auth';
import { store, state, reset } from '../../test/fakeFirebase';
import { logout, fetchTransactions, syncTransactions, upgradeToGoogle } from '../firebase';
import { cancelDigest } from '../notifications';
import { routeFor } from '../authRoute';

beforeEach(async () => { reset(); await AsyncStorage.clear(); jest.clearAllMocks(); });

describe('C2 routing', () => {
  test('C2 an anonymous user is routed to the app, not the login screen', () => {
    expect(routeFor({ uid: 'g', isAnonymous: true }, false)).toBe('app');
  });
  test('C2 no user goes to auth; new Google user goes to onboarding', () => {
    expect(routeFor(null, true)).toBe('auth');
    expect(routeFor({ uid: 'x', isAnonymous: false }, false)).toBe('onboarding');
    expect(routeFor({ uid: 'x', isAnonymous: false }, true)).toBe('app');
  });
});

describe('I11 logout', () => {
  test('I11 logout clears local data and cancels scheduled digests', async () => {
    await syncTransactions([{ date: 1, amount: 5, merchant: 'A', type: 'debit' }]);
    await fetchTransactions();
    await AsyncStorage.multiSet([['user_profile', '{}'], ['onboarding_done', 'true'], ['pending_writes', '[]']]);
    await logout();
    const keys = await AsyncStorage.getAllKeys();
    expect(keys.filter((k) => /cached_transactions|pending_writes|user_profile|onboarding_done/.test(k))).toEqual([]);
    expect(cancelDigest).toHaveBeenCalled();
  });

  test("I11 another user offline never sees the previous user's cached transactions", async () => {
    await syncTransactions([{ date: 1, amount: 5, merchant: 'A', type: 'debit' }]);
    expect(await fetchTransactions()).toHaveLength(1);
    state.user = { uid: 'u2', isAnonymous: false };
    state.offline = true;
    expect(await fetchTransactions()).toEqual([]);
  });
});

describe('I12 Google upgrade', () => {
  const tx = { date: 1, amount: 5, merchant: 'A', type: 'debit', category: 'Food & Dining' };

  test('I12 linking keeps the same uid', async () => {
    const link = jest.fn(async (u) => ({ user: { ...u, isAnonymous: false } }));
    const res = await upgradeToGoogle(null, { link, signIn: jest.fn() });
    expect(link).toHaveBeenCalledWith(expect.objectContaining({ uid: 'u1' }), null);
    expect(res).toMatchObject({ uid: 'u1', linked: true });
  });

  test("I12 Google account already in use: guest's transactions are merged into it", async () => {
    await syncTransactions([tx]);
    const googleCred = { idToken: 'g' };
    const link = jest.fn(async () => { throw Object.assign(new Error('in use'), { code: 'auth/credential-already-in-use' }); });
    fbAuth.signInWithCredential.mockImplementation(async () => { state.user = { uid: 'g1', isAnonymous: false }; return { user: state.user }; });
    const res = await upgradeToGoogle(null, { link, signIn: jest.fn(), credentialFromError: () => googleCred });
    expect(res).toMatchObject({ uid: 'g1', linked: false });
    const merged = [...store.keys()].filter((k) => k.startsWith('users/g1/transactions/'));
    expect(merged).toHaveLength(1);
    expect(store.get(merged[0]).category).toBe('Food & Dining');
  });
});

test('I11 logout still completes offline with queued writes', async () => {
  await AsyncStorage.setItem('pending_writes:u1', JSON.stringify([{ action: 'SET', id: 'a', data: {} }]));
  state.offline = true;
  jest.useFakeTimers();
  let done = false;
  logout().then(() => { done = true; });
  await jest.advanceTimersByTimeAsync(10000);
  jest.useRealTimers();
  expect(done).toBe(true);
});

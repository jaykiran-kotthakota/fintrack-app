jest.mock('../notifications', () => ({ scheduleWeeklyDigest: jest.fn(async () => {}) }));
jest.mock('../firebase', () => ({
  auth: { currentUser: { uid: 'u1' } },
  fetchTransactions: jest.fn(),
  getSyncStatus: jest.fn(async () => ({ pending: 0, lastError: null, lastScan: null })),
  dedupeTransactionsOnce: jest.fn(async () => 0),
}));

import React from 'react';
import { Text } from 'react-native';
import { render, act, waitFor } from '@testing-library/react-native';
import { fetchTransactions } from '../firebase';
import { useTransactions } from '../useTransactions';

let hook;
const listeners = [];
const nav = {
  addListener: (event, cb) => {
    listeners.push({ event, cb });
    return () => {};
  },
};

function Harness() {
  hook = useTransactions(nav);
  return <Text testID="state">{`${hook.loaded}:${hook.refreshing}:${hook.transactions.length}`}</Text>;
}

beforeEach(() => {
  jest.clearAllMocks();
  listeners.length = 0;
  hook = null;
});

test('silent reload never toggles refreshing while pullRefresh does', async () => {
  let resolveFetch;
  fetchTransactions.mockImplementation(() => new Promise((r) => { resolveFetch = r; }));

  const { getByTestId } = await render(<Harness />);
  const focus = listeners.find((l) => l.event === 'focus').cb;

  let focusPromise;
  await act(async () => { focusPromise = focus(); });
  await waitFor(() => expect(resolveFetch).toBeDefined());
  await act(async () => {
    resolveFetch([{ id: 't1', amount: 100 }]);
    await focusPromise;
  });
  expect(getByTestId('state').props.children).toBe('true:false:1');

  resolveFetch = undefined;
  fetchTransactions.mockImplementation(() => new Promise((r) => { resolveFetch = r; }));
  let pullPromise;
  await act(async () => { pullPromise = hook.pullRefresh(); });
  expect(getByTestId('state').props.children).toBe('true:true:1');
  await waitFor(() => expect(resolveFetch).toBeDefined());

  await act(async () => {
    resolveFetch([{ id: 't1', amount: 100 }, { id: 't2', amount: 200 }]);
    await pullPromise;
  });
  expect(getByTestId('state').props.children).toBe('true:false:2');
});

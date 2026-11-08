jest.mock('../../theme/ThemeContext', () => ({ useTheme: () => ({ colors: require('../../theme/colors').lightColors, isDarkMode: false }) }));
jest.mock('../../services/useTransactions', () => ({ useTransactions: jest.fn() }));
jest.mock('../../services/accounts', () => ({ listAccounts: jest.fn(), saveAccount: jest.fn(async (a) => a) }));
jest.mock('../../services/smsScan', () => ({ getDetectedAccounts: jest.fn() }));
jest.mock('../../services/firebase', () => ({ auth: { currentUser: { uid: 'u1' } } }));
import React from 'react';
import { render, fireEvent, act, within } from '@testing-library/react-native';
import { TABS } from '../../navigation/tabs';
import MoneyScreen from '../MoneyScreen';
import AccountDetailsScreen from '../AccountDetailsScreen';
import { DialogProvider } from '../../components/Dialog';
import { useTransactions } from '../../services/useTransactions';
import { listAccounts, saveAccount } from '../../services/accounts';
import { getDetectedAccounts } from '../../services/smsScan';

const now = Date.now();
const TXS = [
  { id: 'f1', type: 'debit', amount: 400, category: 'Food & Dining', date: now, last4: '1234', merchant: 'Swiggy' },
  { id: 'g1', type: 'debit', amount: 100, category: 'Groceries', date: now, last4: '9999', merchant: 'DMart' },
];
const OPEN = new Date(now - 86400000 * 30).toISOString();
const ACCOUNTS = [
  { id: 'b', kind: 'bank', name: 'HDFC Savings', last4: '1234', openingBalance: 10000, openingAt: OPEN },
  { id: 's', kind: 'savings', name: 'Goa trip', openingBalance: 2500, openingAt: OPEN, target: 10000 },
  { id: 'l', kind: 'loan', name: 'Car loan', principal: 100000, openingBalance: 73000, openingAt: OPEN, emi: 9000, dueDay: 5 },
  { id: 'r', kind: 'lent', name: 'Ravi', person: 'Ravi', openingBalance: 1500, openingAt: OPEN },
];

const listeners = {};
const nav = () => ({ navigate: jest.fn(), goBack: jest.fn(), addListener: (ev, cb) => { listeners[ev] = cb; return () => {}; } });

beforeEach(() => {
  jest.clearAllMocks();
  useTransactions.mockReturnValue({ transactions: TXS, refreshing: false, loaded: true, reload: jest.fn() });
  getDetectedAccounts.mockResolvedValue([]);
});

const mount = async (navigation = nav()) => {
  const r = render(<DialogProvider><MoneyScreen navigation={navigation} /></DialogProvider>);
  await act(async () => { await listeners.focus?.(); });
  return r;
};

test('the tab bar shows "Money" (wallet) and no "Insights"', () => {
  const labels = Object.values(TABS).map((t) => t.label);
  expect(labels).toContain('Money');
  expect(labels).not.toContain('Insights');
  expect(TABS.Money).toMatchObject({ active: 'wallet', inactive: 'wallet-outline' });
  expect(Object.keys(TABS)).toHaveLength(4);
});

test('Insights segment renders the charts and a category opens Activity filtered', async () => {
  listAccounts.mockResolvedValue(ACCOUNTS);
  const navigation = nav();
  const { getByText } = await mount(navigation);
  fireEvent.press(getByText('Insights'));
  expect(getByText('Total spent')).toBeTruthy();
  fireEvent.press(getByText('Food & Dining'));
  expect(navigation.navigate).toHaveBeenCalledWith('Transactions', { filter: expect.objectContaining({ category: 'Food & Dining' }) });
});

test('Overview shows Net worth and each section with a balance', async () => {
  listAccounts.mockResolvedValue(ACCOUNTS);
  const { getByText, getAllByText } = await mount();
  expect(getByText('Net worth')).toBeTruthy();
  ['Bank accounts', 'Savings', 'Loans & cards', 'Money lent / borrowed'].forEach((s) => expect(getByText(s)).toBeTruthy());
  expect(getAllByText('₹9,600').length).toBeGreaterThan(0); // 10,000 − 400 linked by ••1234
  expect(getAllByText('₹73,000').length).toBeGreaterThan(0);
  expect(getAllByText('₹1,500').length).toBeGreaterThan(0);
});

test('tapping an account opens its details', async () => {
  listAccounts.mockResolvedValue(ACCOUNTS);
  const navigation = nav();
  const { getByText } = await mount(navigation);
  fireEvent.press(getByText('HDFC Savings'));
  expect(navigation.navigate).toHaveBeenCalledWith('AccountDetails', { accountId: 'b' });
});

test('empty state: one primary "Add your first account" plus detected chips that pre-fill the form', async () => {
  listAccounts.mockResolvedValue([]);
  getDetectedAccounts.mockResolvedValue([{ bankName: 'HDFC', last4: '1234' }, { bankName: 'ICICI', last4: '9876' }]);
  const navigation = nav();
  const { getByText } = await mount(navigation);
  expect(getByText('Detected from your SMS')).toBeTruthy();
  fireEvent.press(getByText('Add your first account'));
  expect(navigation.navigate).toHaveBeenLastCalledWith('AccountForm', {});
  fireEvent.press(getByText('ICICI ••9876'));
  expect(navigation.navigate).toHaveBeenLastCalledWith('AccountForm', { prefill: { kind: 'bank', name: 'ICICI', last4: '9876' } });
});

describe('account details', () => {
  const mountDetails = async (accountId, navigation = nav()) => {
    const r = render(<DialogProvider><AccountDetailsScreen route={{ params: { accountId } }} navigation={navigation} /></DialogProvider>);
    await act(async () => { await listeners.focus?.(); });
    return r;
  };

  test('lists only transactions linked to the account', async () => {
    listAccounts.mockResolvedValue(ACCOUNTS);
    const { getByText, queryByText } = await mountDetails('b');
    expect(getByText('Swiggy')).toBeTruthy();
    expect(queryByText('DMart')).toBeNull();
  });

  test('"Mark settled" confirms in-app, then closes the IOU', async () => {
    listAccounts.mockResolvedValue(ACCOUNTS);
    const { getByText, getByLabelText } = await mountDetails('r');
    fireEvent.press(getByText('Mark settled'));
    expect(getByText('Mark Ravi as settled?')).toBeTruthy();
    expect(saveAccount).not.toHaveBeenCalled();
    await act(async () => { fireEvent.press(getByLabelText('Settle')); });
    expect(saveAccount).toHaveBeenCalledWith(expect.objectContaining({ id: 'r', closed: true }));
  });
});

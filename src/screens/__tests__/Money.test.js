jest.mock('../../theme/ThemeContext', () => ({ useTheme: () => ({ colors: require('../../theme/colors').lightColors, isDarkMode: false }) }));
jest.mock('../../services/useTransactions', () => ({ useTransactions: jest.fn() }));
jest.mock('../../services/accounts', () => ({ listAccounts: jest.fn(), saveAccount: jest.fn(async (a) => a) }));
jest.mock('../../services/investments', () => ({ listInvestments: jest.fn(async () => []) }));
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
import { listInvestments } from '../../services/investments';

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

const focusListeners = [];
const nav = () => ({
  navigate: jest.fn(),
  goBack: jest.fn(),
  addListener: (ev, cb) => {
    if (ev === 'focus') focusListeners.push(cb);
    return () => {
      const idx = focusListeners.indexOf(cb);
      if (idx !== -1) focusListeners.splice(idx, 1);
    };
  },
});

beforeEach(() => {
  jest.clearAllMocks();
  focusListeners.length = 0;
  useTransactions.mockReturnValue({ transactions: TXS, refreshing: false, loaded: true, reload: jest.fn() });
  listAccounts.mockResolvedValue(ACCOUNTS);
  getDetectedAccounts.mockResolvedValue([]);
  listInvestments.mockResolvedValue([]);
});

const mount = async (navigation = nav()) => {
  const r = await render(<DialogProvider><MoneyScreen navigation={navigation} /></DialogProvider>);
  await act(async () => {
    for (const fn of focusListeners) await fn();
  });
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
  const { getByText, findByText } = await mount(navigation);
  await act(async () => {
    fireEvent.press(getByText('Insights'));
  });
  expect(await findByText('Total spent')).toBeTruthy();
  await act(async () => {
    fireEvent.press(getByText('Food & Dining'));
  });
  expect(navigation.navigate).toHaveBeenCalledWith('Transactions', { filter: expect.objectContaining({ category: 'Food & Dining' }) });
});

test('Overview shows Net worth and each section with a balance', async () => {
  listAccounts.mockResolvedValue(ACCOUNTS);
  const { getByText, getAllByText } = await mount();
  expect(getByText('Net worth')).toBeTruthy();
  ['Bank accounts', 'Savings & investments', 'Loans & cards', 'Money lent / borrowed'].forEach((s) => expect(getByText(s)).toBeTruthy());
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
  const { getByText, unmount } = await mount(navigation);
  expect(getByText('Detected from your SMS')).toBeTruthy();
  await act(async () => { fireEvent.press(getByText('Add your first account')); });
  expect(navigation.navigate).toHaveBeenLastCalledWith('AccountForm', {});
  await act(async () => { fireEvent.press(getByText('ICICI ••9876')); });
  expect(navigation.navigate).toHaveBeenLastCalledWith('AccountForm', { prefill: { kind: 'bank', name: 'ICICI', last4: '9876' } });
  unmount();
});

describe('account details', () => {
  const mountDetails = async (accountId, navigation = nav()) => {
    const r = await render(<DialogProvider><AccountDetailsScreen route={{ params: { accountId } }} navigation={navigation} /></DialogProvider>);
    await act(async () => {
      for (const fn of focusListeners) await fn();
    });
    return r;
  };

  test('lists only transactions linked to the account', async () => {
    listAccounts.mockResolvedValue(ACCOUNTS);
    const r = await mountDetails('b');
    expect(await r.findByText('Swiggy')).toBeTruthy();
    expect(r.queryByText('DMart')).toBeNull();
  });

  test('"Mark settled" confirms in-app, then closes the IOU', async () => {
    listAccounts.mockResolvedValue(ACCOUNTS);
    const { findByText, getByLabelText } = await mountDetails('r');
    const markSettledBtn = await findByText('Mark settled');
    await act(async () => { fireEvent.press(markSettledBtn); });
    expect(await findByText('Mark Ravi as settled?')).toBeTruthy();
    expect(saveAccount).not.toHaveBeenCalled();
    await act(async () => { fireEvent.press(getByLabelText('Settle')); });
    expect(saveAccount).toHaveBeenCalledWith(expect.objectContaining({ id: 'r', closed: true }));
  });
});


describe('Savings & investments', () => {
  const INVS = [
    { id: 'i1', type: 'stock', name: 'Infosys', qty: 10, avgPrice: 1500, currentPrice: 1650 },
    { id: 'i2', type: 'stock', name: 'TCS', qty: 2, avgPrice: 3000, currentPrice: 3000 },
    { id: 'i3', type: 'fd', name: 'SBI FD', principal: 100000, ratePct: 7, startDate: '2020-01-01', tenureMonths: 12 },
  ];

  test('shows totals and one row per type that has holdings', async () => {
    listInvestments.mockResolvedValue(INVS);
    const navigation = nav();
    const { getByText, findByText } = await mount(navigation);
    expect(getByText('Savings & investments')).toBeTruthy();
    expect(await findByText('Invested')).toBeTruthy();
    expect(getByText('Current value')).toBeTruthy();
    expect(getByText('₹1,21,000')).toBeTruthy(); // 15,000 + 6,000 + 1,00,000
    expect(getByText(/Stocks · 2 holdings/)).toBeTruthy();
    expect(getByText(/Fixed deposits · 1 holding/)).toBeTruthy();
    await act(async () => { fireEvent.press(getByText(/Stocks · 2 holdings/)); });
    expect(navigation.navigate).toHaveBeenCalledWith('InvestmentDetails', { type: 'stock' });
    await act(async () => { fireEvent.press(getByText('Add investment')); });
    expect(navigation.navigate).toHaveBeenLastCalledWith('InvestmentForm', {});
  });

  test('expands stocks and SIPs with individual sub-holdings and quick-add actions', async () => {
    listInvestments.mockResolvedValue([
      ...INVS,
      { id: 'm1', type: 'mf', name: 'Nifty 50 Index', mode: 'sip', sipAmount: 5000, sipDay: 5, startDate: '2026-08-05', currentValue: 22000 },
    ]);
    const navigation = nav();
    const { findByText, getAllByText, getByText, getByLabelText } = await mount(navigation);
    expect(await findByText('Infosys')).toBeTruthy();
    expect(getByText('TCS')).toBeTruthy();
    expect(getByText(/10 stocks · Inv ₹15,000 · Now ₹1,650/)).toBeTruthy();
    expect(getAllByText('Nifty 50 Index').length).toBeGreaterThanOrEqual(1);
    expect(getByText(/SIP ₹5,000\/mo/)).toBeTruthy();
    await act(async () => { fireEvent.press(getByLabelText('Add Stocks')); });
    expect(navigation.navigate).toHaveBeenCalledWith('InvestmentForm', { type: 'stock' });
    await act(async () => { fireEvent.press(getByText('Infosys')); });
    expect(navigation.navigate).toHaveBeenCalledWith('InvestmentForm', { investment: expect.objectContaining({ id: 'i1', name: 'Infosys' }) });
  });

  test('empty state invites adding an investment', async () => {
    listInvestments.mockResolvedValue([]);
    const { findByText, getByText } = await mount();
    expect(await findByText('Track your stocks, SIPs and FDs in one place')).toBeTruthy();
    expect(getByText('Add investment')).toBeTruthy();
  });
});

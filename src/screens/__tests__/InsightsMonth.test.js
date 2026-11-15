jest.mock('../../theme/ThemeContext', () => ({ useTheme: () => ({ colors: require('../../theme/colors').lightColors, isDarkMode: false }) }));
jest.mock('../../services/useTransactions', () => ({ useTransactions: jest.fn() }));
jest.mock('../../services/accounts', () => ({ listAccounts: jest.fn(async () => []), saveAccount: jest.fn() }));
jest.mock('../../services/smsScan', () => ({ getDetectedAccounts: jest.fn(async () => []) }));
jest.mock('../../services/firebase', () => ({ auth: { currentUser: { uid: 'u1', displayName: 'J K' } }, flushPendingWrites: jest.fn() }));
jest.mock('../../services/networkMonitor', () => ({ useNetworkStatus: () => ({ isOnline: true }) }));
jest.mock('../../components/SmsRefresh', () => ({ SmsRefreshButton: () => null }));
import React from 'react';
import { render, fireEvent, act } from '@testing-library/react-native';
import MoneyScreen from '../MoneyScreen';
import DashboardScreen from '../DashboardScreen';
import { DialogProvider } from '../../components/Dialog';
import { useTransactions } from '../../services/useTransactions';
import { monthKey } from '../../utils/format';

const now = new Date();
const thisMonth = new Date(now.getFullYear(), now.getMonth(), 2, 12).getTime();
const lastMonth = new Date(now.getFullYear(), now.getMonth() - 1, 10, 12).getTime();
const TXS = [
  { id: 'a', type: 'debit', amount: 400, category: 'Food & Dining', date: thisMonth, merchant: 'Swiggy' },
  { id: 'b', type: 'debit', amount: 7000, category: 'Rent', date: lastMonth, merchant: 'Landlord' },
];
const LAST_KEY = monthKey(lastMonth);
const LAST_NAME = new Date(lastMonth).toLocaleString('en-US', { month: 'long' });

const nav = () => ({ navigate: jest.fn(), goBack: jest.fn(), addListener: () => () => {} });

beforeEach(() => {
  useTransactions.mockReturnValue({ transactions: TXS, pendingCount: 0, syncStatus: { pending: 0 }, refreshing: false, loaded: true, reload: jest.fn() });
});

test('Money → Insights honours a month passed in route params', async () => {
  const r = await render(<DialogProvider><MoneyScreen navigation={nav()} route={{ params: { segment: 'insights', month: LAST_KEY } }} /></DialogProvider>);
  await act(async () => {});
  expect(r.getByText(new RegExp(`^${LAST_NAME}\\.`))).toBeTruthy();
  expect(r.getAllByText(/7,000/).length).toBeGreaterThan(0);
});

test('Money → Insights without a month still shows the latest month', async () => {
  const r = await render(<DialogProvider><MoneyScreen navigation={nav()} route={{ params: { segment: 'insights' } }} /></DialogProvider>);
  await act(async () => {});
  expect(r.getByText(/so far\./)).toBeTruthy();
});

test('Home: picking last month then tapping Insights opens Insights for that month', async () => {
  const navigation = nav();
  const r = await render(<DialogProvider><DashboardScreen navigation={navigation} /></DialogProvider>);
  await act(async () => {});
  await fireEvent.press(r.getByText(LAST_NAME));
  await fireEvent.press(r.getByText('Insights'));
  expect(navigation.navigate).toHaveBeenCalledWith('Money', { segment: 'insights', month: LAST_KEY });
});

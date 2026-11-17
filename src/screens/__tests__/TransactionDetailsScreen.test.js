jest.mock('../../services/firebase', () => ({
  deleteTransaction: jest.fn(),
  getTransaction: jest.fn(),
  ensureSignedIn: jest.fn(async () => ({ uid: 'u1' })),
  auth: { currentUser: { uid: 'u1' } },
}));
jest.mock('../../theme/ThemeContext', () => ({ useTheme: () => ({ colors: new Proxy({}, { get: () => '#000' }), isDarkMode: false }) }));
import React from 'react';
import TransactionDetailsScreen from '../TransactionDetailsScreen';
import { getTransaction, deleteTransaction } from '../../services/firebase';
import { render, fireEvent, act } from '@testing-library/react-native';
import { DialogProvider } from '../../components/Dialog';

test('Task 6 details screen shows the new category after returning from Edit', async () => {
  const tx = { id: 't1', amount: 250, type: 'debit', merchant: 'Swiggy', category: 'Food & Dining', date: 1760000000000, bank: 'HDFC' };
  const listeners = {};
  const navigation = { addListener: (ev, cb) => { listeners[ev] = cb; return () => {}; }, navigate: jest.fn(), goBack: jest.fn() };
  const { getByText } = await render(<TransactionDetailsScreen route={{ params: { transaction: tx } }} navigation={navigation} />);
  expect(getByText('Food & Dining')).toBeTruthy();

  // user edits the category and Save pops back here
  getTransaction.mockResolvedValue({ ...tx, category: 'Health' });
  await act(async () => { await listeners.focus?.(); });
  expect(getByText('Health')).toBeTruthy();
  expect(getTransaction).toHaveBeenCalledWith('t1');
});

test('delete asks through the in-app dialog, then deletes', async () => {
  const tx = { id: 't9', amount: 250, type: 'debit', merchant: 'Swiggy', category: 'Food & Dining', date: 1760000000000, bank: 'HDFC' };
  const navigation = { addListener: () => () => {}, navigate: jest.fn(), goBack: jest.fn() };
  const r = await render(<DialogProvider><TransactionDetailsScreen route={{ params: { transaction: tx } }} navigation={navigation} /></DialogProvider>);
  await act(async () => { fireEvent.press(r.getByText('Delete')); });
  expect(r.getByText('Delete this transaction?')).toBeTruthy();
  await act(async () => { fireEvent.press(r.getByLabelText('Delete')); });
  expect(deleteTransaction).toHaveBeenCalledWith('t9');
});

test('a widget deep link (only an id) loads the transaction from the cache', async () => {
  const tx = { id: 'w1', amount: 99, type: 'debit', merchant: 'Cafe Widget', category: 'Food & Dining', date: 1760000000000 };
  getTransaction.mockResolvedValue(tx);
  const navigation = { addListener: () => () => {}, navigate: jest.fn(), goBack: jest.fn() };
  const r = await render(<TransactionDetailsScreen route={{ params: { id: 'w1' } }} navigation={navigation} />);
  await act(async () => {});
  expect(getTransaction).toHaveBeenCalledWith('w1');
  expect(r.getByText('Cafe Widget')).toBeTruthy();
});

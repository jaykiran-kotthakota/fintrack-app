jest.mock('../../services/firebase', () => ({ deleteTransaction: jest.fn(), getTransaction: jest.fn() }));
jest.mock('../../theme/ThemeContext', () => ({ useTheme: () => ({ colors: new Proxy({}, { get: () => '#000' }), isDarkMode: false }) }));
import React from 'react';
import { create, act } from 'react-test-renderer';
import TransactionDetailsScreen from '../TransactionDetailsScreen';
import { getTransaction } from '../../services/firebase';

test('Task 6 details screen shows the new category after returning from Edit', async () => {
  const tx = { id: 't1', amount: 250, type: 'debit', merchant: 'Swiggy', category: 'Food & Dining', date: 1760000000000, bank: 'HDFC' };
  const listeners = {};
  const navigation = { addListener: (ev, cb) => { listeners[ev] = cb; return () => {}; }, navigate: jest.fn(), goBack: jest.fn() };
  let r;
  await act(async () => { r = create(<TransactionDetailsScreen route={{ params: { transaction: tx } }} navigation={navigation} />); });
  const texts = () => r.root.findAllByType(require('react-native').Text).map((t) => [].concat(t.props.children).join(''));
  expect(texts()).toContain('Food & Dining');

  // user edits the category and Save pops back here
  getTransaction.mockResolvedValue({ ...tx, category: 'Health' });
  await act(async () => { await listeners.focus?.(); });
  expect(texts()).toContain('Health');
  expect(getTransaction).toHaveBeenCalledWith('t1');
});

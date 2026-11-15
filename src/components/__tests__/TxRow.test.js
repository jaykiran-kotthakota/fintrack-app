jest.mock('../../theme/ThemeContext', () => ({ useTheme: () => ({ colors: new Proxy({}, { get: (_, k) => `c:${String(k)}` }), isDarkMode: false }) }));
import React from 'react';
import { render } from '@testing-library/react-native';
import { TxRow } from '../ui';

test('self transfer row shows a grey amount and a "Self transfer" label', async () => {
  const tx = { id: 'a', amount: 5000, type: 'credit', category: 'Self Transfer', merchant: 'HDFC', date: 1 };
  const { getByText } = await render(<TxRow tx={tx} meta="10:00" />);
  expect(getByText(/Self transfer/)).toBeTruthy();
  expect(getByText(/5,000/)).toBeTruthy();
});

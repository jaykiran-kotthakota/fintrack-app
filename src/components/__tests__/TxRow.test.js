jest.mock('../../theme/ThemeContext', () => ({ useTheme: () => ({ colors: new Proxy({}, { get: (_, k) => `c:${String(k)}` }), isDarkMode: false }) }));
import React from 'react';
import { create } from 'react-test-renderer';
import { Text } from 'react-native';
import { TxRow } from '../ui';

test('self transfer row shows a grey amount and a "Self transfer" label', () => {
  const tx = { id: 'a', amount: 5000, type: 'credit', category: 'Self Transfer', merchant: 'HDFC', date: 1 };
  const r = create(<TxRow tx={tx} meta="10:00" />);
  const texts = r.root.findAllByType(Text);
  const meta = texts.find((t) => [].concat(t.props.children).join('').includes('Self transfer'));
  expect(meta).toBeTruthy();
  const amount = texts.find((t) => [].concat(t.props.children).join('').includes('5,000'));
  expect(amount.props.style.flat ? amount.props.style.flat().pop().color : amount.props.style[1].color).toBe('c:textMuted');
});

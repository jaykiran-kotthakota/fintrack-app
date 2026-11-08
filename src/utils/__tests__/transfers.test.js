import { SELF_TRANSFER, isSelfTransfer, spendingTotals } from '../money';
import { categoryBreakdown } from '../format';
import { filteredTotal } from '../filters';
import { CATEGORY_LIST, categoryIcons } from '../../theme/categoryIcons';
import { getAllCategories } from '../../services/categories';

jest.mock('expo-notifications', () => ({ setNotificationHandler: jest.fn() }));
const { summarise } = require('../../services/notifications');

const now = Date.now();
const txs = [
  { id: 'out', type: 'debit', amount: 5000, category: SELF_TRANSFER, date: now },
  { id: 'in', type: 'credit', amount: 5000, category: SELF_TRANSFER, date: now },
  { id: 'upi', type: 'debit', amount: 500, category: 'Transfer', date: now },
  { id: 'sal', type: 'credit', amount: 1000, category: 'Salary', date: now },
];

test('isSelfTransfer only matches the user-chosen category', () => {
  expect(isSelfTransfer(txs[0])).toBe(true);
  expect(isSelfTransfer(txs[2])).toBe(false);
});

test('spendingTotals ignores Self Transfer debits and credits', () => {
  const { spent, income, byCategory } = spendingTotals(txs);
  expect(spent).toBe(500);
  expect(income).toBe(1000);
  expect(byCategory).toEqual({ Transfer: 500 });
  expect(byCategory).not.toHaveProperty(SELF_TRANSFER);
});

test('a single uncategorised credit leg still counts as income', () => {
  const oneLeg = [txs[0], { ...txs[1], category: 'Transfer' }];
  expect(spendingTotals(oneLeg)).toEqual({ spent: 0, income: 5000, byCategory: {} });
});

test('categoryBreakdown and filteredTotal exclude self transfers', () => {
  expect(categoryBreakdown(txs).total).toBe(500);
  expect(categoryBreakdown(txs).items.map((i) => i.name)).toEqual(['Transfer']);
  expect(filteredTotal(txs)).toEqual({ spent: 500, received: 1000, count: 4 });
});

test('weekly digest "spent" excludes self transfers', () => {
  expect(summarise(txs)).toMatch(/You spent ₹500 across 1 payments/);
});

test('category picker lists Self Transfer with swap-horizontal icon', async () => {
  expect(CATEGORY_LIST).toContain(SELF_TRANSFER);
  expect(categoryIcons[SELF_TRANSFER]).toBe('swap-horizontal');
  expect(await getAllCategories()).toContain(SELF_TRANSFER);
});

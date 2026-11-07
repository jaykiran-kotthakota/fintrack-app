import { filterTransactions, monthKey, filterChips, emptyFilterMessage, filteredTotal } from '../filters';

const IST = (iso) => new Date(iso + '+05:30').getTime();
const t = (id, iso, extra) => ({ id, date: IST(iso), amount: 100, type: 'debit', category: 'Food & Dining', ...extra });
const txs = [
  t('oct-last', '2026-10-31T23:59:00'),
  t('nov-first', '2026-11-01T00:00:00'),
  t('oct-travel', '2026-10-10T12:00:00', { category: 'Transport', amount: 50 }),
  t('oct-income', '2026-10-05T09:00:00', { type: 'credit', category: 'Food & Dining', amount: 999 }),
];

test('monthKey splits months at local midnight IST, not UTC', () => {
  expect(monthKey(IST('2026-10-31T23:59:00'))).toBe('2026-10');
  expect(monthKey(IST('2026-11-01T00:00:00'))).toBe('2026-11'); // still 31 Oct in UTC
});
test('month filter', () => {
  expect(filterTransactions(txs, { month: '2026-11' }).map((x) => x.id)).toEqual(['nov-first']);
});
test('category filter matches exactly', () => {
  expect(filterTransactions(txs, { category: 'Transport' }).map((x) => x.id)).toEqual(['oct-travel']);
});
test('combined category + month + type', () => {
  expect(filterTransactions(txs, { category: 'Food & Dining', month: '2026-10', type: 'debit' }).map((x) => x.id)).toEqual(['oct-last']);
});
test('no filter returns everything; type "all" is ignored', () => {
  expect(filterTransactions(txs, {})).toHaveLength(4);
  expect(filterTransactions(txs, { type: 'all' })).toHaveLength(4);
});
test('chips name each filter with a full month and year', () => {
  expect(filterChips({ category: 'Food & Dining', month: '2026-10' })).toEqual([
    { key: 'category', label: 'Food & Dining' },
    { key: 'month', label: 'Oct 2026' },
  ]);
});
test('specific empty state', () => {
  expect(emptyFilterMessage({ category: 'Food & Dining', month: '2026-10', type: 'debit' })).toBe('No Food & Dining spending in Oct 2026');
  expect(emptyFilterMessage({ month: '2026-10' })).toBe('No transactions in Oct 2026');
  expect(emptyFilterMessage({ category: 'Rent', type: 'credit' })).toBe('No Rent income yet');
  expect(emptyFilterMessage({})).toBe('No transactions yet');
});
test('filtered total: spent minus received', () => {
  expect(filteredTotal(filterTransactions(txs, { month: '2026-10' }))).toEqual({ spent: 150, received: 999, count: 3 });
});

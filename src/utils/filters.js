import { monthKey } from './format';

export { monthKey };

/** filterTransactions(txs, { category, month: 'YYYY-MM' (local time), type: 'debit'|'credit'|'all' }) */
export function filterTransactions(txs, { category, month, type } = {}) {
  return txs.filter((t) =>
    (!month || monthKey(t.date) === month) &&
    (!category || t.category === category) &&
    (!type || type === 'all' || t.type === type));
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** '2026-10' → 'Oct 2026' (always with the year, so a chip is unambiguous) */
export function monthLabel(key) {
  const [y, m] = key.split('-').map(Number);
  return `${MONTHS[m - 1]} ${y}`;
}

/** Removable chips for the active filter, in display order. */
export function filterChips({ category, month } = {}) {
  return [
    category && { key: 'category', label: category },
    month && { key: 'month', label: monthLabel(month) },
  ].filter(Boolean);
}

/** "No Food & Dining spending in Oct 2026" */
export function emptyFilterMessage({ category, month, type } = {}) {
  const kind = type === 'debit' ? 'spending' : type === 'credit' ? 'income' : 'transactions';
  const what = category ? `${category} ${kind === 'transactions' ? 'transactions' : kind}` : kind;
  return `No ${what} ${month ? `in ${monthLabel(month)}` : 'yet'}`;
}

export function filteredTotal(txs) {
  let spent = 0;
  let received = 0;
  txs.forEach((t) => { if (t.type === 'credit') received += t.amount; else spent += t.amount; });
  return { spent, received, count: txs.length };
}

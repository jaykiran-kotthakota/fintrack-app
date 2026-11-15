import { spendingTotals } from './money';
import { monthKey, formatINR } from './format';

export { monthKey };

/** Matches transactions against text, merchant, category, notes, bank, last4 and amount. */
export function matchesSearch(t, query) {
  const q = (query || '').trim().toLowerCase();
  if (!q) return true;

  // Text matches
  if ((t.merchant || '').toLowerCase().includes(q)) return true;
  if ((t.category || '').toLowerCase().includes(q)) return true;
  if ((t.bank || '').toLowerCase().includes(q)) return true;
  if ((t.notes || '').toLowerCase().includes(q)) return true;
  if ((t.last4 || '').includes(q)) return true;
  if ((t.account || '').toLowerCase().includes(q)) return true;

  // Amount matches
  if (t.amount != null) {
    const amtStr = String(t.amount);
    const amtFixed = t.amount.toFixed(2);
    const amtFormatted = formatINR(t.amount).toLowerCase();

    if (amtStr.includes(q) || amtFixed.includes(q) || amtFormatted.includes(q)) {
      return true;
    }

    // Support searches like "₹500", "Rs 500", "Rs. 500", "1,500"
    const numQ = q.replace(/^[₹\s]+|^(?:rs\.?|inr)\s*/i, '').replace(/,/g, '').trim();
    if (numQ && /^\d+(\.\d*)?$/.test(numQ)) {
      if (amtStr.includes(numQ) || amtFixed.includes(numQ)) {
        return true;
      }
    }
  }

  return false;
}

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
  const { spent, income } = spendingTotals(txs);
  return { spent, received: income, count: txs.length };
}

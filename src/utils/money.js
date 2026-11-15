// Pure money logic. Amounts are numbers in rupees; sums are rounded to paise to avoid float drift.
// eslint-disable-next-line import/no-cycle
import { portfolioSummary } from './investments';

export const SELF_TRANSFER = 'Self Transfer';

export const isSelfTransfer = (tx) => tx?.category === SELF_TRANSFER;

export const round2 = (n) => Math.round(n * 100) / 100;

/**
 * Spending and income totals; transactions the user categorised as Self Transfer never count.
 * With `accounts`, a payment linked (accountId) to a loan is a transfer to that loan, not spending,
 * unless the loan says interestCountsAsSpending.
 */
export function spendingTotals(txs = [], accounts = []) {
  let spent = 0;
  let income = 0;
  const byCategory = {};
  const loanIds = new Set(accounts.filter((a) => a.kind === 'loan' && !a.interestCountsAsSpending).map((a) => a.id));
  txs.forEach((t) => {
    if (isSelfTransfer(t) || t.isSplitParent) return;
    if (t.accountId && loanIds.has(t.accountId)) return;
    if (t.type === 'credit') income += t.amount;
    else {
      spent += t.amount;
      byCategory[t.category] = round2((byCategory[t.category] || 0) + t.amount);
    }
  });
  return { spent: round2(spent), income: round2(income), byCategory };
}

export const ASSET_KINDS = ['bank', 'savings', 'lent'];
export const LIABILITY_KINDS = ['loan', 'card', 'borrowed'];
export const isLiability = (acc) => LIABILITY_KINDS.includes(acc.kind);

const ms = (v) => (v == null ? null : typeof v === 'number' ? v : new Date(v).getTime());

/**
 * +1/-1/0: how a transaction moves this account's balance (owed amount for liabilities).
 * A last4 match is the account's own movement (bank/card SMS). An accountId link on a bank or card
 * is also its own movement; on savings/loan/lent/borrowed it is a payment *to* it from elsewhere,
 * so the sign flips (a debit from the bank deposits into savings, repays a loan, lends more).
 */
function effect(acc, tx) {
  if (tx.isSplitParent) return 0;
  const matchByName = !tx.accountId && !acc.last4 && !tx.last4 && acc.kind === 'bank' && tx.bank && acc.name && tx.bank.toLowerCase() === acc.name.toLowerCase();
  const own = (tx.last4 && acc.last4 && tx.last4 === acc.last4) || (tx.accountId === acc.id && (acc.kind === 'bank' || acc.kind === 'card')) || matchByName;
  const counterpart = !own && tx.accountId === acc.id;
  if (!own && !counterpart) return 0;
  const credit = tx.type === 'credit';
  const ownSign = isLiability(acc) ? (credit ? -1 : 1) : (credit ? 1 : -1);
  return own ? ownSign : -ownSign;
}

/** True when the transaction belongs to this account (by last4 or accountId). */
export const isLinked = (acc, tx) => effect(acc, tx) !== 0;

/** Present balance (amount owed for loans, cards and borrowed). */
export function accountBalance(acc, txs = []) {
  const reportedAt = ms(acc.reportedAt);
  const openingAt = ms(acc.openingAt) ?? 0;
  const useReported = acc.reportedBalance != null && reportedAt != null && reportedAt >= openingAt;
  const base = useReported ? acc.reportedBalance : (acc.openingBalance || 0);
  const after = (d) => (useReported ? d > reportedAt : d >= openingAt);
  let total = base;
  txs.forEach((t) => {
    if (!after(t.date)) return;
    total += effect(acc, t) * t.amount;
  });
  return round2(total);
}

/** Net worth; open investments (valued as of `today`) count as assets. */
export function netWorth(accounts = [], txs = [], investments = [], today = undefined) {
  let assets = 0;
  let liabilities = 0;
  let cashOnHand = 0;
  accounts.filter((a) => !a.closed).forEach((a) => {
    const b = accountBalance(a, txs);
    if (isLiability(a)) liabilities += b;
    else if (ASSET_KINDS.includes(a.kind)) {
      assets += b;
      if (a.kind === 'bank') cashOnHand += b;
    }
  });
  const invested = investments.length ? portfolioSummary(investments, today).current : 0;
  assets += invested;
  return { assets: round2(assets), liabilities: round2(liabilities), net: round2(assets - liabilities), cashOnHand: round2(cashOnHand), investments: round2(invested) };
}

/** Next date (ms) falling on day-of-month `dueDay`, today or later. */
export function nextDueDate(dueDay, now = Date.now()) {
  if (!dueDay) return null;
  const d = new Date(now);
  const today = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  let due = new Date(d.getFullYear(), d.getMonth(), dueDay);
  if (due < today) due = new Date(d.getFullYear(), d.getMonth() + 1, dueDay);
  return due.getTime();
}

export function loanSummary(loan, txs = [], now = Date.now()) {
  const outstanding = accountBalance(loan, txs);
  const principal = loan.principal ?? loan.openingBalance ?? 0;
  return {
    outstanding,
    paidSoFar: round2(Math.max(0, principal - outstanding)),
    nextDueDate: nextDueDate(loan.dueDay, now),
    monthsLeft: loan.emi ? Math.ceil(Math.max(0, outstanding) / loan.emi) : null,
  };
}

export function savingsProgress(acc, txs = []) {
  const saved = accountBalance(acc, txs);
  const target = acc.target || null;
  return { saved, target, percent: target ? Math.min(100, Math.round((saved / target) * 100)) : null };
}

/**
 * Balances from SMS → account updates. For each account matched on last4 take the newest SMS
 * balance, and update only when it is newer than the account's reportedAt (a newer manual edit wins).
 */
export function applyReportedBalances(accounts = [], balances = []) {
  const updates = [];
  accounts.forEach((acc) => {
    if (!acc.last4 || acc.closed) return;
    const newest = balances.filter((b) => b.last4 === acc.last4).sort((a, b) => b.at - a.at)[0];
    if (!newest) return;
    const current = ms(acc.reportedAt) ?? ms(acc.openingAt) ?? -Infinity;
    if (newest.at <= current) return;
    updates.push({ id: acc.id, reportedBalance: newest.balance, reportedAt: new Date(newest.at).toISOString(), reportedSource: 'sms' });
  });
  return updates;
}

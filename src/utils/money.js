// Pure money logic. Amounts are numbers in rupees; sums are rounded to paise to avoid float drift.
export const SELF_TRANSFER = 'Self Transfer';

export const isSelfTransfer = (tx) => tx?.category === SELF_TRANSFER;

export const round2 = (n) => Math.round(n * 100) / 100;

/** Spending and income totals; transactions the user categorised as Self Transfer never count. */
export function spendingTotals(txs = []) {
  let spent = 0;
  let income = 0;
  const byCategory = {};
  txs.forEach((t) => {
    if (isSelfTransfer(t)) return;
    if (t.type === 'credit') income += t.amount;
    else {
      spent += t.amount;
      byCategory[t.category] = round2((byCategory[t.category] || 0) + t.amount);
    }
  });
  return { spent: round2(spent), income: round2(income), byCategory };
}

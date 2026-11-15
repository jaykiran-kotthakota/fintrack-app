import { accountBalance, netWorth, loanSummary, savingsProgress, spendingTotals } from '../money';

const D = (iso) => new Date(iso + 'T12:00:00+05:30').getTime();
const OPEN = '2026-10-01T00:00:00.000Z';

const bank = { id: 'b1', kind: 'bank', name: 'HDFC', last4: '1234', openingBalance: 10000, openingAt: OPEN, closed: false };
const bankTxs = [
  { id: 't1', type: 'debit', amount: 2000, last4: '1234', date: D('2026-10-05') },
  { id: 't2', type: 'credit', amount: 500, last4: '1234', date: D('2026-10-06') },
  { id: 'old', type: 'debit', amount: 999, last4: '1234', date: D('2026-09-20') }, // before opening
  { id: 'other', type: 'debit', amount: 50, last4: '9999', date: D('2026-10-07') },
];

test('opening ₹10,000 with a ₹2,000 debit and a ₹500 credit → ₹8,500', () => {
  expect(accountBalance(bank, bankTxs)).toBe(8500);
});

test('links by accountId as well as last4', () => {
  const tx = { id: 'm', type: 'debit', amount: 100, accountId: 'b1', date: D('2026-10-08') };
  expect(accountBalance(bank, [...bankTxs, tx])).toBe(8400);
});

test('a reported balance at a later date wins, plus movements after it', () => {
  const acc = { ...bank, reportedBalance: 20000, reportedAt: new Date(D('2026-10-10')).toISOString() };
  const later = { id: 't3', type: 'debit', amount: 300, last4: '1234', date: D('2026-10-11') };
  expect(accountBalance(acc, [...bankTxs, later])).toBe(19700);
});

test('loan ₹100,000, ₹9,000 EMI, 3 payments → ₹73,000 outstanding, 9 months left', () => {
  const loan = { id: 'l1', kind: 'loan', name: 'Car loan', principal: 100000, openingBalance: 100000, openingAt: OPEN, emi: 9000, dueDay: 5, closed: false };
  const pays = [1, 2, 3].map((i) => ({ id: `p${i}`, type: 'debit', amount: 9000, accountId: 'l1', date: D(`2026-1${i - 1 === 0 ? 0 : i - 1}-05`) }));
  expect(accountBalance(loan, pays)).toBe(73000);
  const s = loanSummary(loan, pays, D('2026-11-08'));
  expect(s).toMatchObject({ outstanding: 73000, paidSoFar: 27000, monthsLeft: 9 });
  expect(new Date(s.nextDueDate).getDate()).toBe(5);
  expect(new Date(s.nextDueDate).getMonth()).toBe(11); // 5 Dec
});

test('loan payments are transfers, not spending, unless the user says interest counts', () => {
  const loan = { id: 'l1', kind: 'loan' };
  const pay = { id: 'p', type: 'debit', amount: 9000, accountId: 'l1', category: 'Bills & Utilities' };
  expect(spendingTotals([pay], [loan]).spent).toBe(0);
  expect(spendingTotals([pay], [{ ...loan, interestCountsAsSpending: true }]).spent).toBe(9000);
});

test('lent ₹2,000 to Ravi with ₹500 returned → ₹1,500', () => {
  const lent = { id: 'r', kind: 'lent', name: 'Ravi', person: 'Ravi', openingBalance: 2000, openingAt: OPEN, closed: false };
  expect(accountBalance(lent, [{ id: 'x', type: 'credit', amount: 500, accountId: 'r', date: D('2026-10-09') }])).toBe(1500);
});

test('card spends raise what is owed, payments lower it', () => {
  const card = { id: 'c', kind: 'card', last4: '5011', openingBalance: 0, openingAt: OPEN };
  const txs = [
    { id: 'a', type: 'debit', amount: 600, last4: '5011', date: D('2026-10-03') },
    { id: 'b', type: 'credit', amount: 100, last4: '5011', date: D('2026-10-04') },
  ];
  expect(accountBalance(card, txs)).toBe(500);
});

test('net worth sums assets and liabilities, skipping closed accounts', () => {
  const accounts = [
    bank,
    { id: 's', kind: 'savings', openingBalance: 5000, openingAt: OPEN, target: 10000 },
    { id: 'r', kind: 'lent', openingBalance: 1500, openingAt: OPEN },
    { id: 'l', kind: 'loan', openingBalance: 73000, openingAt: OPEN },
    { id: 'c', kind: 'card', openingBalance: 500, openingAt: OPEN },
    { id: 'o', kind: 'borrowed', openingBalance: 200, openingAt: OPEN },
    { id: 'z', kind: 'bank', openingBalance: 99999, openingAt: OPEN, closed: true },
  ];
  expect(netWorth(accounts, bankTxs)).toEqual({ assets: 15000, liabilities: 73700, net: -58700, cashOnHand: 8500, investments: 0 });
});

test('savings progress toward target', () => {
  const s = { id: 's', kind: 'savings', openingBalance: 2500, openingAt: OPEN, target: 10000 };
  expect(savingsProgress(s, [])).toEqual({ saved: 2500, target: 10000, percent: 25 });
  expect(savingsProgress({ ...s, target: undefined }, [])).toEqual({ saved: 2500, target: null, percent: null });
});

test('net worth adds open investments to assets', () => {
  const invs = [
    { id: 'i1', type: 'stock', qty: 10, avgPrice: 1500, currentPrice: 1650 },
    { id: 'i2', type: 'gold', grams: 1, buyPricePerGram: 6000, closed: true },
  ];
  const w = netWorth([bank], bankTxs, invs, '2026-11-15');
  expect(w).toEqual({ assets: 25000, liabilities: 0, net: 25000, cashOnHand: 8500, investments: 16500 });
  expect(netWorth([bank], bankTxs).investments).toBe(0);
});

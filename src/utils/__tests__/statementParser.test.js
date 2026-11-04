import { fromText, fromRows, findDate } from '../statementParser';

const ymd = (ms) => { const d = new Date(ms); return [d.getFullYear(), d.getMonth() + 1, d.getDate()]; };

test('C4 dd.mm.yyyy date is not read as money', () => {
  const [t] = fromText('20.10.2026 UPI SWIGGY 250.00');
  expect(t.amount).toBe(250);
  expect(t.merchant).toBe('Swiggy');
  expect(ymd(t.date)).toEqual([2026, 10, 20]);
});

test('I6 time is not read as a year', () => {
  jest.useFakeTimers({ now: new Date(2026, 10, 4, 12) });
  try {
    expect(ymd(findDate('20 Oct 10:30 AM').date)).toEqual([2026, 10, 20]);
  } finally { jest.useRealTimers(); }
});

describe('I7 single amount column', () => {
  const rows = (desc) => [['Date', 'Narration', 'Amount'], ['20/10/2026', desc, 500]];
  test("I7 'ACH D- MICROSOFT' is a debit", () => {
    expect(fromRows(rows('ACH D- MICROSOFT'))[0].type).toBe('debit');
  });
  test("I7 '... CR' is a credit", () => {
    expect(fromRows(rows('NEFT ACME PAYROLL CR'))[0].type).toBe('credit');
  });
  test('I7 type column "DR" is debit even though header has words', () => {
    const r = fromRows([['Date', 'Narration', 'Amount', 'Dr/Cr'], ['20/10/2026', 'MICROSOFT', 500, 'DR']]);
    expect(r[0].type).toBe('debit');
  });
});

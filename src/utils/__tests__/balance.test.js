import { parseSms, parseBalance, extractLast4, detectAccounts } from '../smsParser';
import { applyReportedBalances } from '../money';
import samples from '../__fixtures__/sms.json';

const AT = 1762000000000;

describe('last4 from the four bank fixtures', () => {
  test.each([['HDFC', '1234'], ['ICICI', '123'], ['SBI', '4483'], ['AXIS', '1234']])('%s', (bank, last4) => {
    const { body } = samples.find((s) => s.bank === bank);
    expect(extractLast4(body)).toBe(last4);
    expect(parseSms({ address: bank, body, date: AT }).last4).toBe(last4);
  });
});

describe('parseBalance formats', () => {
  test('HDFC "Avl Bal Rs 12,345.67" on a debit alert', () => {
    const body = `${samples[0].body.split('\nNot You?')[0]}\nAvl Bal Rs 12,345.67`;
    expect(parseBalance({ body, date: AT })).toEqual({ last4: '1234', balance: 12345.67, at: AT });
  });
  test('ICICI "Available balance: INR 5,000"', () => {
    const body = 'ICICI Bank Acct XX123 debited for Rs 250.00 on 20-Oct-26; SWIGGY credited. Available balance: INR 5,000.';
    expect(parseBalance({ body, date: AT })).toEqual({ last4: '123', balance: 5000, at: AT });
  });
  test('SBI "Bal: Rs.1,234"', () => {
    const body = 'Dear UPI user A/C X4483 debited by 250.00 on date 20Oct26 trf to SWIGGY Refno 629312345678. Bal: Rs.1,234 -SBI';
    expect(parseBalance({ body, date: AT })).toEqual({ last4: '4483', balance: 1234, at: AT });
  });
  test('AXIS balance-only alert (skipped as a transaction) still gives a balance', () => {
    const body = 'Available Bal in A/c XX1234 is Rs.1,200.00 as on 20-10-26. Axis Bank';
    expect(parseSms({ address: 'AXIS', body, date: AT })).toBeNull();
    expect(parseBalance({ body, date: AT })).toEqual({ last4: '1234', balance: 1200, at: AT });
  });
  test('no balance quoted → null', () => {
    expect(parseBalance({ body: samples[2].body, date: AT })).toBeNull();
  });
});

describe('applyReportedBalances', () => {
  const acc = { id: 'a', kind: 'bank', last4: '1234', reportedBalance: 900, reportedAt: new Date(AT).toISOString() };

  test('an older SMS does not overwrite a newer manual balance', () => {
    expect(applyReportedBalances([acc], [{ last4: '1234', balance: 500, at: AT - 1000 }])).toEqual([]);
  });
  test('takes the newest SMS balance when newer than reportedAt', () => {
    const updates = applyReportedBalances([acc], [
      { last4: '1234', balance: 700, at: AT + 1000 },
      { last4: '1234', balance: 800, at: AT + 5000 },
      { last4: '9999', balance: 1, at: AT + 9000 },
    ]);
    expect(updates).toEqual([{ id: 'a', reportedBalance: 800, reportedAt: new Date(AT + 5000).toISOString(), reportedSource: 'sms' }]);
  });
});

test('detectAccounts lists last4s seen in SMS with no account yet', () => {
  const smsList = samples.map((s) => ({ address: s.bank, body: s.body, date: AT }));
  expect(detectAccounts(smsList, [{ last4: '4483' }])).toEqual([
    { bankName: 'HDFC', last4: '1234' },
    { bankName: 'ICICI', last4: '123' },
    { bankName: 'AXIS', last4: '1234' },
  ]);
});

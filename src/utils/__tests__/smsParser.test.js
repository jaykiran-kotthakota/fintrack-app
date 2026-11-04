import { parseSms } from '../smsParser';
import samples from '../__fixtures__/sms.json';

const p = (body) => parseSms({ address: 'VM-HDFCBK', body, date: 1 });

describe('I5 sms formats', () => {
  test('I5 merchant VPA at end of message', () => {
    const r = p('Rs.500.00 debited from A/c XX1234 on 09-08-26 to VPA merchant@ybl');
    expect(r).toMatchObject({ amount: 500, type: 'debit', merchant: 'merchant@ybl' });
  });
  test("I5 'JOHN ONEILL' stays whole", () => {
    const r = p('Rs.500.00 debited from A/c XX1234 to JOHN ONEILL on 09-08-26. Ref 1234');
    expect(r.merchant).toBe('JOHN ONEILL');
  });
  test('I5 debit alert with Available Bal is kept', () => {
    const r = p('Rs.500.00 debited from A/c XX1234 to SWIGGY on 09-08-26. Available Bal Rs.1,200.00');
    expect(r).toMatchObject({ amount: 500, type: 'debit', merchant: 'SWIGGY' });
  });
  test('I5 pure balance message is dropped', () => {
    expect(p('Available Bal in A/c XX1234 is Rs.1,200.00 as on yesterday. Credit card offers inside')).toBeNull();
  });
});

describe('real bank formats', () => {
  test.each(samples)('$bank sample parses', ({ body, amount, type, merchant }) => {
    expect(p(body)).toMatchObject({ amount, type, merchant });
  });
});

describe('existing documented formats still parse', () => {
  test.each([
    ['You have received Rs 2000.00 credited to A/c XXXXXX1234 from ACME LTD on 09-08-26', 'credit', 2000, 'ACME LTD'],
    ['INR 1234.00 spent on your HDFC Bank Card XX1234 at AMAZON on 09-08-26', 'debit', 1234, 'AMAZON'],
    ['Received! INR 1.00 in HDFC Bank A/c xx3127 On 09-08-26 For IMPS -Kotthakota Jaykiran- 622110554772', 'credit', 1, 'Kotthakota Jaykiran'],
    ['Credit Alert!\nRs.6000.00 credited to HDFC Bank A/c XX3127 on 08-08-26 from VPA name@okaxis (UPI 123)', 'credit', 6000, 'name@okaxis'],
    ['Spent Rs.600 On HDFC Bank Card 5011 At Raz*TITAN COMPANY LIMI On 2026-08-03:10:11:12', 'debit', 600, 'Raz*TITAN COMPANY LIMI'],
  ])('%s', (body, type, amount, merchant) => {
    expect(p(body)).toMatchObject({ type, amount, merchant });
  });
});

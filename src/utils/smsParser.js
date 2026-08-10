/**
 * Parses raw SMS bodies from Indian banks/UPI apps into structured transactions.
 * Covers the common formats used by HDFC, ICICI, SBI, Axis, Kotak, Paytm,
 * PhonePe and GPay. Add more patterns as you encounter new SMS formats —
 * just push a new entry into PATTERNS.
 */

const AMOUNT_RE = '(?:INR|Rs\\.?|₹)\\s?([\\d,]+(?:\\.\\d{1,2})?)';

const PATTERNS = [
  {
    // "Rs.500.00 debited from A/c XX1234 on 09-08-26 to VPA merchant@ybl"
    type: 'debit',
    regex: new RegExp(`${AMOUNT_RE}\\s+(?:has been )?debited.*?(?:to|at|towards)\\s+([A-Za-z0-9@.\\-_ ]+?)(?:\\s+(?:on|UPI|Ref|\\.|$))`, 'i'),
  },
  {
    // "You have received Rs 2000.00 in your A/c XXXXXX1234 from merchant"
    type: 'credit',
    regex: new RegExp(`${AMOUNT_RE}\\s+(?:has been )?credited.*?(?:from|by)\\s+([A-Za-z0-9@.\\-_ ]+?)(?:\\s+(?:on|UPI|Ref|\\.|$))`, 'i'),
  },
  {
    // "INR 1234.00 spent on your HDFC Bank Card XX1234 at AMAZON on 09-08-26"
    type: 'debit',
    regex: new RegExp(`${AMOUNT_RE}\\s+spent.*?at\\s+([A-Za-z0-9@.\\-_ ]+?)(?:\\s+(?:on|\\.|$))`, 'i'),
  },
  {
    // Generic fallback: "paid Rs.500 to merchant"
    type: 'debit',
    regex: new RegExp(`paid\\s+${AMOUNT_RE}\\s+to\\s+([A-Za-z0-9@.\\-_ ]+)`, 'i'),
  },
  {
    // "Received! INR 1.00 in HDFC Bank A/c xx3127 On 09-08-26 For IMPS -Kotthakota Jaykiran- 622110554772"
    type: 'credit',
    regex: new RegExp(`Received!?\\s*${AMOUNT_RE}\\s+in.*?For\\s+(\\S+)\\s*-([^-]+)-`, 'i'),
    merchantGroup: 3,
  },
  {
    // "Alert! Rs. 258 refunded by Flipkart Minutes    Bangalore    IN on 04/AUG/2026 & adjusted against..."
    // Merchant name is followed by 2+ spaces then a city/country tail before "on DATE" — cut at the first double-space.
    type: 'credit',
    regex: new RegExp(`${AMOUNT_RE}\\s+refunded by\\s+([^\\s].*?)\\s{2,}`, 'i'),
  },
  {
    // "Dear UPI user A/C X4483 debited by 10.00 on date 06Aug26 trf to Indian Clearing Refno 658426834565"
    type: 'debit',
    regex: new RegExp(`debited by\\s?([\\d,]+(?:\\.\\d{1,2})?)\\s+on date.*?trf to\\s+([A-Za-z0-9 ]+?)\\s+Refno`, 'i'),
  },
  {
    // "Sent Rs.10000.00\nFrom HDFC Bank A/C *3127\nTo Curie\nOn 09/08/26\nRef ..."
    type: 'debit',
    regex: new RegExp(`Sent\\s+${AMOUNT_RE}[\\s\\S]*?\\nTo\\s+(.+?)\\n`, 'i'),
  },
  {
    // "Credit Alert!\nRs.6000.00 credited to HDFC Bank A/c XX3127 on 08-08-26 from VPA name@bank (UPI ...)"
    type: 'credit',
    regex: new RegExp(`Credit Alert!?[\\s\\S]*?${AMOUNT_RE}\\s+credited.*?from\\s+VPA\\s+([A-Za-z0-9@.\\-_]+)`, 'i'),
  },
  {
    // "Spent Rs.600 On HDFC Bank Card 5011 At Raz*TITAN COMPANY LIMI On 2026-08-03..." (amount comes after "Spent")
    type: 'debit',
    regex: new RegExp(`Spent\\s+${AMOUNT_RE}\\s+(?:On|From)\\s+HDFC Bank Card.*?At\\s+([A-Za-z0-9*.\\-_ ]+?)\\s+On\\s+\\d`, 'i'),
  },
];

const BANK_HINTS = ['HDFC', 'ICICI', 'SBI', 'AXIS', 'KOTAK', 'PAYTM', 'PHONEPE', 'GPAY', 'YESBANK', 'IDFC'];

function guessBank(sender, body) {
  const haystack = `${sender} ${body}`.toUpperCase();
  return BANK_HINTS.find((b) => haystack.includes(b)) || 'Unknown';
}

/**
 * @param {{ address: string, body: string, date: number }} sms
 * @returns {{ amount: number, type: 'debit'|'credit', merchant: string, bank: string, raw: string, date: number } | null}
 */
export function parseSms(sms) {
  const body = sms.body || '';

  // Quick reject: skip SMS that clearly aren't transaction alerts (OTPs, promos)
  if (/OTP|one time password/i.test(body)) return null;
  if (!/(debit|credit|spent|paid|received|withdrawn|refunded|sent)/i.test(body)) return null;

  // Balance-only notifications ("Available Bal ... as on yesterday") aren't transactions
  if (/available\s+bal/i.test(body)) return null;

  // Future-dated scheduled autopay/mandate isn't an actual transaction yet
  if (/is scheduled/i.test(body)) return null;

  // Statement summaries and account-service notices aren't transactions either
  if (/statement generated|nomination updation/i.test(body)) return null;

  for (const pattern of PATTERNS) {
    const match = body.match(pattern.regex);
    if (match) {
      const amount = parseFloat(match[1].replace(/,/g, ''));
      const merchantRaw = match[pattern.merchantGroup || 2] || 'Unknown';
      const merchant = merchantRaw.trim().replace(/\s+/g, ' ');
      return {
        amount,
        type: pattern.type,
        merchant,
        bank: guessBank(sms.address, body),
        raw: body,
        date: sms.date,
      };
    }
  }
  return null;
}

/**
 * Parses a batch of raw SMS objects (as returned by react-native-get-sms-android)
 * and returns only the ones that look like transactions.
 */
export function parseSmsBatch(smsList) {
  return smsList
    .map(parseSms)
    .filter(Boolean)
    .sort((a, b) => b.date - a.date);
}

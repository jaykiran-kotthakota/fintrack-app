/**
 * Parses raw SMS bodies from Indian banks/UPI apps into structured transactions.
 * Covers the common formats used by HDFC, ICICI, SBI, Axis, Kotak, Paytm,
 * PhonePe and GPay. Add more patterns as you encounter new SMS formats —
 * just push a new entry into PATTERNS.
 */

const AMOUNT_RE = '(?:INR|Rs\\.?|₹)\\s?([\\d,]+(?:\\.\\d{1,2})?)';

// Merchant ends at a whole word on/UPI/Ref, a sentence-ending dot, or the end of the message (I5)
const END = '(?=\\s+(?:on|UPI|Ref)\\b|\\s*\\.(?:\\s|$)|\\s*$)';

const PATTERNS = [
  {
    // Axis: "INR 250.00 debited\nA/c no. XX1234\n20-10-26, 10:30:12\nUPI/P2M/629312345678/SWIGGY\n..."
    type: 'debit',
    regex: new RegExp(`${AMOUNT_RE}\\s+debited\\s*\\n[\\s\\S]*?\\nUPI\\/[A-Z0-9]+\\/\\d+\\/([^\\n\\/]+)`, 'i'),
  },
  {
    // ICICI: "ICICI Bank Acct XX123 debited for Rs 250.00 on 20-Oct-26; SWIGGY credited. UPI:..."
    type: 'debit',
    regex: new RegExp(`debited for\\s+${AMOUNT_RE}[^;]*;\\s*(.+?)\\s+credited`, 'i'),
  },
  {
    // "Rs.500.00 debited from A/c XX1234 on 09-08-26 to VPA merchant@ybl"
    type: 'debit',
    regex: new RegExp(`${AMOUNT_RE}\\s+(?:has been )?debited.*?\\b(?:to|at|towards)\\s+(?:VPA\\s+)?([A-Za-z0-9@.\\-_ ]+?)${END}`, 'i'),
  },
  {
    // "You have received Rs 2000.00 in your A/c XXXXXX1234 from merchant"
    type: 'credit',
    regex: new RegExp(`${AMOUNT_RE}\\s+(?:has been )?credited.*?\\b(?:from|by)\\s+(?:VPA\\s+)?([A-Za-z0-9@.\\-_ ]+?)${END}`, 'i'),
  },
  {
    // "INR 1234.00 spent on your HDFC Bank Card XX1234 at AMAZON on 09-08-26"
    type: 'debit',
    regex: new RegExp(`${AMOUNT_RE}\\s+spent.*?\\bat\\s+([A-Za-z0-9@.\\-_ ]+?)${END}`, 'i'),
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
  // ...but a debit/credit alert that also quotes the balance is still a transaction (I5)
  if (/available\s+bal/i.test(body) && !/(debited|credited|spent|paid|sent|received|withdrawn|refunded)/i.test(body)) return null;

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
        ...(extractLast4(body) && { last4: extractLast4(body) }),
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

// "A/C *1234", "Acct XX123", "A/C X4483", "A/c no. XX1234", "Card XX1234", "Card 5011"
const LAST4_RE = /\b(?:A\/c|Acct|Account|Card)(?:\s*no\.?)?\s*(?:ending\s*(?:in\s*)?)?[*xX]*\s*(\d{3,4})\b/i;

/** The masked account/card digits a bank SMS quotes (3 or 4 digits, as the bank prints them). */
export function extractLast4(body = '') {
  const m = body.match(LAST4_RE);
  return m ? m[1] : null;
}

// "Avl Bal Rs 12,345.67", "Available balance: INR 5,000", "Bal: Rs.1,234", "Available Bal in A/c XX1234 is Rs.1,200.00"
const BALANCE_RE = /(?:Avl\.?\s*Bal(?:ance)?|Available\s+Bal(?:ance)?|\bBal)\b(?:\s+in\s+A\/c\s+\S+)?(?:\s+is)?\s*[:\-]?\s*(?:INR|Rs\.?|₹)\s?([\d,]+(?:\.\d{1,2})?)/i;

/** Balance quoted in a bank SMS, including balance-only alerts. null when none. */
export function parseBalance(sms) {
  const body = sms?.body || '';
  const m = body.match(BALANCE_RE);
  const last4 = extractLast4(body);
  if (!m || !last4) return null;
  return { last4, balance: parseFloat(m[1].replace(/,/g, '')), at: sms.date };
}

export const parseBalances = (smsList = []) => smsList.map(parseBalance).filter(Boolean);

/** Bank accounts seen in SMS that the user hasn't added yet: [{ bankName, last4 }], first seen first. */
export function detectAccounts(smsList = [], accounts = []) {
  const known = new Set(accounts.map((a) => a.last4).filter(Boolean));
  const seen = new Set();
  const out = [];
  smsList.forEach((sms) => {
    const body = sms.body || '';
    if (/OTP|one time password/i.test(body)) return;
    const last4 = extractLast4(body);
    if (!last4 || known.has(last4)) return;
    const bankName = guessBank(sms.address || '', body);
    const key = `${bankName}:${last4}`;
    if (seen.has(key)) return;
    seen.add(key);
    out.push({ bankName, last4 });
  });
  return out;
}

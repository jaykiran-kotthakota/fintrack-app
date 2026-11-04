/**
 * Turns bank / UPI-app statements into transactions. Three entry points:
 *  - fromRows(rows)      spreadsheet rows (CSV / Excel), header row auto-detected
 *  - fromText(text)      text pulled out of a statement PDF
 *  - fromOcrLines(lines) text + positions recognised in a screenshot
 * Every result has the same shape as smsParser output: { amount, type, merchant, date, raw, bank }.
 * Formats vary a lot between banks, so this is heuristic — the import screen lets the user review.
 */

const MONTHS = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, sept: 8, oct: 9, nov: 10, dec: 11 };
const MON = '(jan|feb|mar|apr|may|jun|jul|aug|sept?|oct|nov|dec)[a-z]*';

const DATE_PATTERNS = [
  // 20/10/2026, 20-10-26, 20.10.2026
  { re: /\b(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{2,4})\b/, f: (m) => [m[3], m[2] - 1, m[1]] },
  // 2026-10-20
  { re: /\b(\d{4})-(\d{1,2})-(\d{1,2})\b/, f: (m) => [m[1], m[2] - 1, m[3]] },
  // 20 Oct 2026, 20-Oct-26, 20 October, 2026
  { re: new RegExp(`\\b(\\d{1,2})[\\s\\-/]${MON}[,\\s\\-/']*(\\d{2,4})?\\b(?!:)`, 'i'), f: (m) => [m[3], MONTHS[m[2].toLowerCase().slice(0, 3)], m[1]] },
  // Oct 20, 2026 (Google Pay / PhonePe)
  { re: new RegExp(`\\b${MON}\\s+(\\d{1,2})(?:st|nd|rd|th)?,?\\s*(\\d{4})?\\b(?!:)`, 'i'), f: (m) => [m[3], MONTHS[m[1].toLowerCase().slice(0, 3)], m[2]] },
];

function makeDate(year, month, day) {
  const now = new Date();
  let y = year ? Number(year) : now.getFullYear();
  if (y < 100) y += 2000;
  const d = new Date(y, Number(month), Number(day));
  if (isNaN(d) || d.getDate() !== Number(day)) return null;
  // A yearless date in the future (e.g. "28 Dec" seen in January) belongs to last year
  if (!year && d.getTime() > now.getTime() + 86400000) d.setFullYear(y - 1);
  return d;
}

// Returns { date: ms, match: string } or null
export function findDate(text) {
  if (text instanceof Date) return isNaN(text) ? null : { date: text.getTime(), match: '' };
  const s = String(text ?? '');
  if (/^\s*today\b/i.test(s)) return { date: new Date().setHours(0, 0, 0, 0), match: 'Today' };
  if (/^\s*yesterday\b/i.test(s)) return { date: new Date().setHours(0, 0, 0, 0) - 86400000, match: 'Yesterday' };
  for (const p of DATE_PATTERNS) {
    const m = s.match(p.re);
    if (m) {
      const d = makeDate(...p.f(m));
      if (d) return { date: d.getTime(), match: m[0] };
    }
  }
  return null;
}

// "₹1,19,224.16" / "1,234.00 Dr" / "(500.00)" -> number. Returns NaN when it isn't money.
export function parseAmount(value) {
  if (typeof value === 'number') return Math.abs(value);
  const s = String(value ?? '').replace(/INR|Rs\.?|₹|\s|cr|dr|[(),+\-]/gi, '');
  if (!/^\d+(\.\d+)?$/.test(s)) return NaN;
  return Number(s);
}

// Money-looking tokens: needs a currency prefix or exactly two decimals, so ref numbers are ignored
const MONEY_RE = /(?:(?:₹|Rs\.?|INR)\s?[+\-]?\d[\d,]*(?:\.\d{1,2})?|[+\-]?\d{1,3}(?:,\d{2,3})*\.\d{2}|[+\-]?\d+\.\d{2})(?:\s?(?:Cr|Dr)\b)?/gi;

function moneyTokens(text) {
  // "20.10.2026" would otherwise read as ₹20.10 (C4)
  return (stripDates(String(text)).match(MONEY_RE) || []).map((tok) => ({ tok, value: parseAmount(tok) })).filter((t) => t.value > 0);
}

const CREDIT_WORDS = /\b(credit(ed)?|cr|received|deposit|refund|cashback|salary|interest|paid in)\b/i;
const DEBIT_WORDS = /\b(debit(ed)?|dr|paid( to)?|sent|withdrawal|purchase|spent|paid out|bill)\b/i;

const BANKS = [
  ['HDFC', /hdfc/i], ['ICICI', /icici/i], ['SBI', /\bsbi\b|state bank/i], ['Axis', /axis/i], ['Kotak', /kotak/i],
  ['Yes Bank', /yes bank/i], ['IDFC', /idfc/i], ['PhonePe', /phonepe/i], ['Google Pay', /google pay|gpay/i], ['Paytm', /paytm/i],
];

export function detectBank(text, fallback) {
  const hit = BANKS.find(([, re]) => re.test(text));
  return hit ? hit[0] : fallback;
}

/**
 * "UPI-ANOWAR HUSSAIN-anowar@ybl-HDFC0001-6221105547-PAYMENT" -> "Anowar Hussain"
 * "Paid to Shadowfax Technologies" -> "Shadowfax Technologies"
 */
function stripDates(text) {
  let s = text;
  for (const p of DATE_PATTERNS) s = s.replace(new RegExp(p.re.source, 'gi'), ' ');
  return s;
}

export function cleanMerchant(text) {
  let s = stripDates(String(text ?? ''))
    .replace(MONEY_RE, ' ')
    .replace(/\b(paid to|received from|sent to|payment to|payment from|transfer to|transfer from|money sent to|by|to|from)\b\s*/gi, ' ')
    .replace(/\b(UPI|IMPS|NEFT|RTGS|POS|ATM|ACH|NACH|ECS|MMT|BIL|ONL|INF|IFT|TPT)\b[\/\-:]?/g, ' ')
    .replace(/\b(debit(ed)?|credit(ed)?|dr|cr|payment|successful|completed|transaction id|txn id|utr|ref(erence)?( no)?)\b[:.]?/gi, ' ')
    .replace(/[\/\-_|*#+]+/g, ' ')
    .replace(/\S+@\S+/g, ' ')          // VPAs / emails
    .replace(/\b[A-Z]{4}0[A-Z0-9]{6}\b/g, ' ') // IFSC codes
    .replace(/\b\d{5,}\b/g, ' ')       // ref / account numbers
    .replace(/\b\d{1,2}:\d{2}(\s?[ap]m)?\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  s = stripDates(s).replace(/\s+/g, ' ').trim();
  if (!s) return 'Unknown';
  // Title-case shouty bank narrations
  if (s === s.toUpperCase()) s = s.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());
  return s.slice(0, 60);
}

// ---------- Spreadsheets ----------

const COLS = {
  date: /^(txn |transaction |value |posting )?date|^date/i,
  desc: /narration|description|particulars|remarks|details|merchant|payee|transaction$/i,
  type: /^(dr ?\/ ?cr|cr ?\/ ?dr|type|txn type|transaction type)$/i,
  debit: /withdraw|debit|^dr\b|paid out|amount out/i,
  credit: /deposit|credit|^cr\b|paid in|amount in/i,
  amount: /^(txn |transaction )?amount|^amt/i,
  balance: /balance/i,
};

function findColumns(row) {
  const cols = {};
  row.forEach((cell, i) => {
    const h = String(cell ?? '').trim();
    if (!h || h.length > 40) return;
    for (const [key, re] of Object.entries(COLS)) {
      // balance must win over credit/debit for headers like "Closing Balance"
      if (cols[key] === undefined && re.test(h) && !(key !== 'balance' && COLS.balance.test(h))) {
        cols[key] = i;
        break;
      }
    }
  });
  return cols;
}

export function fromRows(rows, sourceLabel = 'Statement') {
  const headerIdx = rows.slice(0, 40).findIndex((r) => {
    const c = findColumns(r || []);
    return c.date !== undefined && (c.debit !== undefined || c.credit !== undefined || c.amount !== undefined);
  });
  if (headerIdx === -1) return fromText(rows.map((r) => (r || []).join('  ')).join('\n'), sourceLabel);

  const cols = findColumns(rows[headerIdx]);
  const bank = detectBank(rows.slice(0, headerIdx).flat().join(' '), sourceLabel);
  const out = [];
  for (const row of rows.slice(headerIdx + 1)) {
    if (!row || row.every((c) => c === '' || c == null)) continue;
    const d = findDate(row[cols.date]);
    if (!d) continue;
    const desc = cols.desc !== undefined ? String(row[cols.desc] ?? '') : row.filter((c, i) => i !== cols.date).join(' ');
    let amount, type;
    const debit = cols.debit !== undefined ? parseAmount(row[cols.debit]) : NaN;
    const credit = cols.credit !== undefined ? parseAmount(row[cols.credit]) : NaN;
    if (debit > 0) { amount = debit; type = 'debit'; }
    else if (credit > 0) { amount = credit; type = 'credit'; }
    else if (cols.amount !== undefined) {
      const raw = row[cols.amount];
      amount = parseAmount(raw);
      const typeCell = cols.type !== undefined ? String(row[cols.type]) : String(raw);
      type = /\bcr\b|credit/i.test(typeCell) || (typeof raw === 'number' && raw > 0 && cols.type === undefined && /\bcr\b/i.test(desc))
        ? 'credit'
        : (typeof raw === 'number' && raw < 0) || /\bdr\b|debit/i.test(typeCell) ? 'debit'
        : CREDIT_WORDS.test(desc) ? 'credit' : 'debit';
    }
    if (!(amount > 0)) continue;
    out.push({ amount, type, merchant: cleanMerchant(desc), date: d.date, raw: desc.trim(), bank });
  }
  return out;
}

// ---------- Free text (PDF) ----------

export function fromText(text, sourceLabel = 'Statement') {
  const bank = detectBank(text.slice(0, 2000), sourceLabel);
  const lines = text.split(/\n/).map((l) => l.trim()).filter(Boolean);

  // A record starts at a line with a date and runs until the next dated line
  const records = [];
  for (const line of lines) {
    const d = findDate(line);
    if (d && line.indexOf(d.match) < 12) records.push({ date: d.date, text: line });
    else if (records.length) records[records.length - 1].text += ' ' + line;
  }

  const out = [];
  let prevBalance = null;
  for (const r of records) {
    if (r.text.length > 400) continue; // a paragraph of terms, not a transaction
    const money = moneyTokens(r.text);
    if (!money.length) continue;
    const amount = money[0].value;
    const balance = money.length >= 2 ? money[money.length - 1].value : null;

    let type;
    if (/\bCr\b/i.test(money[0].tok) || /^\+/.test(money[0].tok)) type = 'credit';
    else if (/\bDr\b/i.test(money[0].tok) || /^-/.test(money[0].tok)) type = 'debit';
    else if (prevBalance != null && balance != null && Math.abs(Math.abs(balance - prevBalance) - amount) < 0.01) type = balance > prevBalance ? 'credit' : 'debit';
    else if (CREDIT_WORDS.test(r.text) && !/\bpaid to\b/i.test(r.text)) type = 'credit';
    else type = 'debit';
    if (balance != null) prevBalance = balance;

    out.push({ amount, type, merchant: cleanMerchant(r.text), date: r.date, raw: r.text, bank });
  }
  return out;
}

// ---------- Screenshot OCR ----------

/**
 * lines: [{ text, top, height }] from ML Kit. Lines at the same height form a row;
 * a row holding an amount is a transaction, and the latest date seen above it applies.
 */
export function fromOcrLines(lines, sourceLabel = 'Screenshot') {
  const sorted = [...lines].sort((a, b) => a.top - b.top);
  const rows = [];
  for (const l of sorted) {
    const last = rows[rows.length - 1];
    if (last && Math.abs(l.top - last.top) < Math.max(l.height, last.height) * 0.6) last.items.push(l);
    else rows.push({ top: l.top, height: l.height, items: [l] });
  }

  const text = lines.map((l) => l.text).join(' ');
  const bank = detectBank(text, sourceLabel);
  const out = [];
  let currentDate = null;
  let pendingName = null;
  for (const row of rows) {
    const rowText = row.items.map((i) => i.text).join('  ');
    const d = findDate(rowText);
    const money = moneyTokens(rowText).concat(
      // Screenshots often drop the ₹, leaving a bare "294" alone on the right
      row.items.filter((i) => /^[+\-]?\s?\d[\d,]*$/.test(i.text.trim()) && !d).map((i) => ({ tok: i.text, value: parseAmount(i.text) }))
    ).filter((m) => m.value > 0);

    if (!money.length) {
      if (d) currentDate = d.date;
      const name = cleanMerchant(rowText);
      if (!d && name !== 'Unknown') pendingName = rowText;
      continue;
    }
    if (d) currentDate = d.date;
    const tok = money[0].tok;
    const nameSource = cleanMerchant(rowText) !== 'Unknown' ? rowText : pendingName || rowText;
    const type = /^\s*\+/.test(tok) || /\+\s?(₹|Rs|INR)?\s?\d/.test(rowText) || /received|credited|cr\b/i.test(rowText) ? 'credit' : 'debit';
    out.push({
      amount: money[0].value,
      type,
      merchant: cleanMerchant(nameSource),
      date: currentDate ?? new Date().setHours(0, 0, 0, 0),
      raw: [pendingName, rowText].filter(Boolean).join(' · '),
      bank,
    });
    pendingName = null;
  }
  return out;
}

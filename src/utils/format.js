export function monthKey(date) {
  const d = new Date(date);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

// "October", or "October 2025" when not the current year
export function monthName(key, short = false) {
  const [year, month] = key.split('-').map(Number);
  const d = new Date(year, month - 1, 1);
  const name = d.toLocaleDateString('en-IN', { month: short ? 'short' : 'long' });
  return year === new Date().getFullYear() ? name : `${name} ${year}`;
}

export const CURRENCIES = [
  { code: 'INR', symbol: '₹', locale: 'en-IN' },
  { code: 'USD', symbol: '$', locale: 'en-US' },
  { code: 'EUR', symbol: '€', locale: 'en-IE' },
  { code: 'GBP', symbol: '£', locale: 'en-GB' },
  { code: 'AED', symbol: 'AED ', locale: 'en-AE' },
  { code: 'SGD', symbol: 'S$', locale: 'en-SG' },
];

// The picked currency only applies to new manual entries: amounts are never converted,
// so each one shows the symbol it was recorded in, and anything without one is ₹ (I13).
let entryCurrency = 'INR';
export function setDisplayCurrency(code) {
  entryCurrency = CURRENCIES.some((c) => c.code === code) ? code : 'INR';
}
export function getEntryCurrency() {
  return entryCurrency;
}

export function formatINR(amount, decimals = 0, code = 'INR') {
  const currency = CURRENCIES.find((c) => c.code === code) || CURRENCIES[0];
  return currency.symbol + Math.abs(amount).toLocaleString(currency.locale, {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

// "-₹60" / "+₹10,600"
export function signedINR(tx, decimals = 0) {
  return (tx.type === 'credit' ? '+' : '−') + formatINR(tx.amount, decimals, tx.currency);
}

// Splits 119224.16 into ["₹1,19,224", ".16"] for the big hero number
export function splitINR(amount) {
  const [whole, frac] = Math.abs(amount).toFixed(2).split('.');
  return [formatINR(Number(whole)), '.' + frac];
}

function startOfDay(date) {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

function daysAgo(date) {
  return Math.round((startOfDay(Date.now()) - startOfDay(date)) / 86400000);
}

// "Today" / "Yesterday" / "20 Oct"
export function dayLabel(date) {
  const n = daysAgo(date);
  if (n === 0) return 'Today';
  if (n === 1) return 'Yesterday';
  return new Date(date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}

// "TODAY" / "YESTERDAY" / "TUE, 20 OCT"
export function dayHeader(date) {
  const n = daysAgo(date);
  if (n === 0) return 'TODAY';
  if (n === 1) return 'YESTERDAY';
  const d = new Date(date);
  const wd = d.toLocaleDateString('en-IN', { weekday: 'short' });
  const dm = d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
  return `${wd}, ${dm}`.toUpperCase();
}

export function dayKey(date) {
  return String(startOfDay(date));
}

export function initials(name = '') {
  const words = name.replace(/^(mr|mrs|ms|dr)\.?\s+/i, '').trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return '?';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (words[0][0] + words[1][0]).toUpperCase();
}

// Debit totals per category, largest first: [{ name, amount, pct }]
export function categoryBreakdown(transactions) {
  const map = {};
  let total = 0;
  transactions.filter((t) => t.type === 'debit').forEach((t) => {
    map[t.category] = (map[t.category] || 0) + t.amount;
    total += t.amount;
  });
  return {
    total,
    items: Object.entries(map)
      .map(([name, amount]) => ({ name, amount, pct: total ? amount / total : 0 }))
      .sort((a, b) => b.amount - a.amount),
  };
}

// "Transfer" -> "transfers", for use inside sentences
export function categoryPhrase(name = '') {
  if (name === 'Transfer') return 'transfers';
  return name.toLowerCase();
}

// yyyy-MM-dd in local time; toISOString() is UTC and shifts IST midnight to the previous day (I14)
function localYmd(date) {
  const d = new Date(date);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

// CSV of transactions for "Export my data"
export function exportCsv(transactions) {
  const rows = [['date', 'type', 'amount', 'merchant', 'category', 'bank', 'notes']];
  transactions.forEach((t) => {
    rows.push([localYmd(t.date), t.type, t.amount, t.merchant || '', t.category, t.bank || 'Manual', t.notes || '']);
  });
  return rows.map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n');
}

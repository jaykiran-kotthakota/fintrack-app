// Pure investment valuation maths. Dates are local calendar days as 'YYYY-MM-DD' strings;
// all day arithmetic is done in UTC so DST/timezone never shifts a day.
import { round2 } from './money';

export const INVESTMENT_TYPES = [
  { key: 'stock', label: 'Stocks', icon: 'trending-up' },
  { key: 'mf', label: 'Mutual funds & SIPs', icon: 'pie-chart' },
  { key: 'fd', label: 'Fixed deposits', icon: 'lock-closed' },
  { key: 'rd', label: 'Recurring deposits', icon: 'repeat' },
  { key: 'gold', label: 'Gold', icon: 'diamond' },
  { key: 'retirement', label: 'PPF / EPF / NPS', icon: 'umbrella' },
  { key: 'other', label: 'Other', icon: 'ellipsis-horizontal' },
];
// Allocation-bar / icon colours per type (readable white icon on each).
export const INVESTMENT_COLORS = {
  stock: '#2F6FB0', mf: '#7A4FB5', fd: '#1F7A5C', rd: '#3E8E8A', gold: '#B08A1F', retirement: '#B4612F', other: '#6B6B6B',
};
export const typeInfo = (key) => INVESTMENT_TYPES.find((t) => t.key === key) || INVESTMENT_TYPES[6];

const DAY = 86400000;
// Missing or malformed dates (old/imported data) count as "today" so valuation never throws.
const parse = (s) => {
  const [y, m, d] = String(s || '').split('-').map(Number);
  if (!y || !m || !d) { const t = new Date(); return { y: t.getFullYear(), m: t.getMonth(), d: t.getDate() }; }
  return { y, m: m - 1, d };
};
const toMs = (s) => { const { y, m, d } = parse(s); return Date.UTC(y, m, d); };
const fmt = (y, m, d) => { const t = new Date(Date.UTC(y, m, d)); return t.toISOString().slice(0, 10); };
const lastDay = (y, m) => new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
const daysBetween = (a, b) => Math.round((toMs(b) - toMs(a)) / DAY);

/** Local 'YYYY-MM-DD' for a Date (defaults to now). */
export function todayStr(date = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${p(date.getMonth() + 1)}-${p(date.getDate())}`;
}

/** Date `months` after `start`, clamped to the month's last day. */
export function addMonths(start, months) {
  const { y, m, d } = parse(start);
  const total = m + months;
  const ny = y + Math.floor(total / 12);
  const nm = ((total % 12) + 12) % 12;
  return fmt(ny, nm, Math.min(d, lastDay(ny, nm)));
}

/** SIP date in month offset k from startDate's month (day clamped to month end). */
function sipDateAt(startDate, sipDay, k) {
  const { y, m } = parse(startDate);
  const total = m + k;
  const ny = y + Math.floor(total / 12);
  const nm = total % 12;
  return fmt(ny, nm, Math.min(sipDay, lastDay(ny, nm)));
}

function firstSipIndex(startDate, sipDay) {
  return sipDateAt(startDate, sipDay, 0) < startDate ? 1 : 0;
}

/** Number of SIP instalment dates on or before today. */
export function sipInstallments(startDate, sipDay, today) {
  if (!startDate || !sipDay) return 0;
  let n = 0;
  for (let k = firstSipIndex(startDate, sipDay); ; k += 1) {
    if (sipDateAt(startDate, sipDay, k) > today) return n;
    n += 1;
  }
}

function nextSip(startDate, sipDay, today) {
  for (let k = firstSipIndex(startDate, sipDay); ; k += 1) {
    const d = sipDateAt(startDate, sipDay, k);
    if (d >= today) return d;
  }
}

const num = (v) => (v == null || v === '' || Number.isNaN(Number(v)) ? null : Number(v));
const N = { quarterly: 4, monthly: 12, yearly: 1 };

function withGain(invested, current) {
  if (current == null) return { invested: round2(invested), current: round2(invested), gain: null, gainPct: null };
  const gain = current - invested;
  return { invested: round2(invested), current: round2(current), gain: round2(gain), gainPct: invested ? round2((gain / invested) * 100) : null };
}

export function valuation(inv, today = todayStr()) {
  switch (inv.type) {
    case 'stock': {
      const qty = num(inv.qty) || 0;
      const avg = num(inv.avgPrice) || 0;
      const invested = num(inv.invested) != null ? num(inv.invested) : qty * avg;
      const price = num(inv.currentPrice);
      const current = price != null ? qty * price : num(inv.currentValue);
      return withGain(invested, current);
    }
    case 'mf': {
      const sip = inv.mode !== 'lumpsum' && num(inv.sipAmount) && num(inv.sipDay) && inv.startDate;
      const count = sip ? sipInstallments(inv.startDate, Number(inv.sipDay), today) : 0;
      const invested = (inv.mode !== 'sip' ? num(inv.lumpsum) || 0 : 0) + (sip ? Number(inv.sipAmount) * count : 0);
      const out = { ...withGain(invested, num(inv.currentValue)), installments: count };
      if (sip) out.nextSipDate = nextSip(inv.startDate, Number(inv.sipDay), today);
      return out;
    }
    case 'fd': {
      const principal = num(inv.principal) || 0;
      const r = (num(inv.ratePct) || 0) / 100;
      const n = N[inv.compounding] || 4;
      const maturityDate = addMonths(inv.startDate, num(inv.tenureMonths) || 0);
      const grow = (end) => principal * (1 + r / n) ** (n * (daysBetween(inv.startDate, end) / 365));
      const matured = today >= maturityDate;
      const maturityValue = round2(grow(maturityDate));
      const current = matured ? maturityValue : today < inv.startDate ? principal : grow(today);
      return { ...withGain(principal, current), maturityDate, maturityValue, matured };
    }
    case 'rd': {
      const amt = num(inv.monthlyAmount) || 0;
      const q = (num(inv.ratePct) || 0) / 400;
      const tenure = num(inv.tenureMonths) || 0;
      const maturityDate = addMonths(inv.startDate, tenure);
      const matured = today >= maturityDate;
      let maturityValue = 0;
      for (let k = 0; k < tenure; k += 1) maturityValue += amt * (1 + q) ** ((tenure - k) / 3);
      maturityValue = round2(maturityValue);
      let paid = 0;
      let current = 0;
      for (let k = 0; k < tenure; k += 1) {
        const d = addMonths(inv.startDate, k);
        if (d > today) break;
        paid += 1;
        current += amt * (1 + q) ** (4 * (daysBetween(d, today) / 365));
      }
      return { ...withGain(paid * amt, matured ? maturityValue : current), maturityDate, maturityValue, matured, installments: paid };
    }
    case 'gold': {
      const grams = num(inv.grams) || 0;
      const price = num(inv.currentPricePerGram);
      return withGain(grams * (num(inv.buyPricePerGram) || 0), price == null ? null : grams * price);
    }
    default:
      return withGain(num(inv.invested) || 0, num(inv.currentValue));
  }
}

export function portfolioSummary(investments = [], today = todayStr()) {
  const horizon = (() => { const { y, m, d } = parse(today); return fmt(y, m, d + 30); })();
  let invested = 0;
  let current = 0;
  let gain = 0;
  let gainBase = 0;
  const byType = new Map();
  const upcoming = [];
  investments.filter((i) => !i.closed).forEach((inv) => {
    const v = valuation(inv, today);
    invested += v.invested;
    current += v.current;
    if (v.gain != null) { gain += v.gain; gainBase += v.invested; }
    const t = byType.get(inv.type) || { type: inv.type, invested: 0, current: 0, count: 0, items: [] };
    t.invested += v.invested; t.current += v.current; t.count += 1;
    t.items.push({ ...inv, val: v });
    byType.set(inv.type, t);
    if (v.nextSipDate && v.nextSipDate <= horizon) upcoming.push({ id: inv.id, name: inv.name, kind: 'sip', date: v.nextSipDate });
    if (v.maturityDate && !v.matured && v.maturityDate <= horizon) upcoming.push({ id: inv.id, name: inv.name, kind: 'maturity', date: v.maturityDate });
  });
  upcoming.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  return {
    invested: round2(invested),
    current: round2(current),
    gain: round2(gain),
    gainPct: gainBase ? round2((gain / gainBase) * 100) : null,
    byType: [...byType.values()].map((t) => ({ ...t, invested: round2(t.invested), current: round2(t.current) })),
    upcoming,
  };
}

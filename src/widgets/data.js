// Pure view models for the home-screen widgets, plus a cache-only loader. Never touches the network.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { spendingTotals, netWorth } from '../utils/money';
import { portfolioSummary } from '../utils/investments';
import { dayLabel } from '../utils/format';

export const WIDGET_UID_KEY = 'widget_uid';
const RECENT_MAX = 5;

const ms = (v) => (typeof v === 'number' ? v : new Date(v).getTime());
const localDay = (t) => {
  const d = new Date(t);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

export function spendWidgetData(txs, now = Date.now(), accounts = []) {
  const n = new Date(now);
  const inMonth = (txs || []).filter((t) => {
    const d = new Date(ms(t.date));
    return d.getFullYear() === n.getFullYear() && d.getMonth() === n.getMonth();
  });
  const { spent, income, byCategory } = spendingTotals(inMonth, accounts);
  const top = Object.entries(byCategory).sort((a, b) => b[1] - a[1])[0];
  return {
    spent,
    received: income,
    monthLabel: n.toLocaleDateString('en-IN', { month: 'long' }),
    topCategory: top && spent > 0 ? { name: top[0], pct: Math.round((top[1] / spent) * 100) } : null,
    empty: !txs || txs.length === 0,
  };
}

export function recentTxWidgetData(txs) {
  const sorted = (txs || []).filter((t) => !t.isSplitParent).sort((a, b) => ms(b.date) - ms(a.date));
  return {
    items: sorted.slice(0, RECENT_MAX).map((t) => ({
      id: t.id,
      title: t.merchant || t.category || 'Transaction',
      amount: t.amount,
      type: t.type,
      dateLabel: dayLabel(ms(t.date)),
      category: t.category,
    })),
    more: Math.max(0, sorted.length - RECENT_MAX),
    empty: sorted.length === 0,
  };
}

export function snapshotWidgetData(accounts, txs, investments, now = Date.now()) {
  const accs = accounts || [];
  const invs = investments || [];
  const today = localDay(now);
  const nw = netWorth(accs, txs || [], invs, today);
  return {
    netWorth: nw.net,
    cash: nw.cashOnHand,
    owed: nw.liabilities,
    invested: invs.length ? portfolioSummary(invs, today).current : 0,
    empty: accs.length === 0 && invs.length === 0,
  };
}

const readJson = async (key) => {
  try { const v = JSON.parse((await AsyncStorage.getItem(key)) || '[]'); return Array.isArray(v) ? v : []; } catch { return []; }
};

/** Cached data for the signed-in user (uid recorded by the app); empty arrays when signed out. */
export async function loadWidgetState() {
  const uid = await AsyncStorage.getItem(WIDGET_UID_KEY).catch(() => null);
  if (!uid) return { signedIn: false, txs: [], accounts: [], investments: [] };
  const [txs, accounts, investments] = await Promise.all([
    readJson(`cached_transactions:${uid}`), readJson(`cached_accounts:${uid}`), readJson(`investments:${uid}`),
  ]);
  return { signedIn: true, txs, accounts, investments };
}

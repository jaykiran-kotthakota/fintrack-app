import AsyncStorage from '@react-native-async-storage/async-storage';
import { spendWidgetData, recentTxWidgetData, snapshotWidgetData, loadWidgetState, WIDGET_UID_KEY } from '../data';

const now = new Date(2026, 10, 17, 12).getTime();
const tx = (o) => ({ id: o.id || Math.random().toString(36), amount: 100, type: 'debit', category: 'Food', date: now, ...o });

describe('spendWidgetData', () => {
  it('excludes Self Transfer from spent', () => {
    const d = spendWidgetData([tx({ amount: 5000, category: 'Self Transfer' }), tx({ amount: 500 })], now);
    expect(d.spent).toBe(500);
    expect(d.topCategory).toEqual({ name: 'Food', pct: 100 });
    expect(d.empty).toBe(false);
  });
  it('only counts the current local month', () => {
    const d = spendWidgetData([tx({ amount: 300, date: new Date(2026, 9, 30).getTime() }), tx({ amount: 50, type: 'credit' })], now);
    expect(d.spent).toBe(0);
    expect(d.received).toBe(50);
    expect(d.topCategory).toBeNull();
  });
  it('is empty with no transactions', () => {
    expect(spendWidgetData(null, now).empty).toBe(true);
  });
});

describe('recentTxWidgetData', () => {
  it('caps at 5 rows newest first with a more count', () => {
    const txs = Array.from({ length: 8 }, (_, i) => tx({ id: `t${i}`, date: now - i * 1000, merchant: `M${i}` }));
    const d = recentTxWidgetData([...txs].reverse());
    expect(d.items).toHaveLength(5);
    expect(d.items[0]).toMatchObject({ id: 't0', title: 'M0', amount: 100, type: 'debit', category: 'Food' });
    expect(d.more).toBe(3);
    expect(d.empty).toBe(false);
  });
  it('is empty with no transactions', () => {
    expect(recentTxWidgetData([])).toMatchObject({ items: [], more: 0, empty: true });
  });
});

describe('snapshotWidgetData', () => {
  it('sums net worth including investments', () => {
    const accounts = [{ id: 'b', kind: 'bank', openingBalance: 10000 }, { id: 'c', kind: 'card', openingBalance: 2000 }];
    const investments = [{ id: 'i', type: 'other', invested: 4000, currentValue: 5000 }];
    const d = snapshotWidgetData(accounts, [], investments, now);
    expect(d).toEqual({ netWorth: 13000, cash: 10000, owed: 2000, invested: 5000, empty: false });
  });
  it('is empty with no accounts or investments', () => {
    expect(snapshotWidgetData([], [], [], now).empty).toBe(true);
  });
});

describe('loadWidgetState', () => {
  beforeEach(() => AsyncStorage.clear());
  it('gives empty widgets when no uid is stored', async () => {
    await AsyncStorage.setItem('cached_transactions:u1', JSON.stringify([tx({})]));
    const s = await loadWidgetState();
    expect(s.signedIn).toBe(false);
    expect(spendWidgetData(s.txs, now).empty).toBe(true);
    expect(recentTxWidgetData(s.txs).empty).toBe(true);
    expect(snapshotWidgetData(s.accounts, s.txs, s.investments, now).empty).toBe(true);
  });
  it('reads the cached data for the stored uid', async () => {
    await AsyncStorage.setItem(WIDGET_UID_KEY, 'u1');
    await AsyncStorage.setItem('cached_transactions:u1', JSON.stringify([tx({ id: 'a' })]));
    await AsyncStorage.setItem('cached_accounts:u1', JSON.stringify([{ id: 'b', kind: 'bank' }]));
    await AsyncStorage.setItem('investments:u1', 'not json');
    const s = await loadWidgetState();
    expect(s).toMatchObject({ signedIn: true, txs: [{ id: 'a' }], accounts: [{ id: 'b' }], investments: [] });
  });
});

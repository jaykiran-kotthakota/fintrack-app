import { INVESTMENT_TYPES, valuation, sipInstallments, portfolioSummary } from '../investments';

describe('INVESTMENT_TYPES', () => {
  it('lists the seven types with labels and icons', () => {
    expect(INVESTMENT_TYPES.map((t) => t.key)).toEqual(['stock', 'mf', 'fd', 'rd', 'gold', 'retirement', 'other']);
    expect(INVESTMENT_TYPES.find((t) => t.key === 'mf')).toMatchObject({ label: 'Mutual funds & SIPs', icon: 'pie-chart' });
  });
});

describe('valuation', () => {
  it('stock with a current price', () => {
    expect(valuation({ type: 'stock', qty: 10, avgPrice: 1500, currentPrice: 1650 }, '2026-11-15'))
      .toMatchObject({ invested: 15000, current: 16500, gain: 1500, gainPct: 10 });
  });

  it('stock with no current price has a null gain', () => {
    const v = valuation({ type: 'stock', qty: 10, avgPrice: 1500 }, '2026-11-15');
    expect(v).toMatchObject({ invested: 15000, current: 15000, gain: null, gainPct: null });
  });

  it('MF SIP counts instalments and the next SIP date', () => {
    const v = valuation({ type: 'mf', mode: 'sip', sipAmount: 5000, sipDay: 5, startDate: '2026-08-05' }, '2026-11-15');
    expect(v).toMatchObject({ invested: 20000, current: 20000, gain: null, nextSipDate: '2026-12-05' });
  });

  it('SIP on day 31 falls on the last day of short months', () => {
    expect(sipInstallments('2026-01-31', 31, '2026-03-15')).toBe(2);
    expect(sipInstallments('2026-01-31', 31, '2026-03-31')).toBe(3);
    expect(sipInstallments('2026-08-05', 5, '2026-11-15')).toBe(4);
  });

  const fd = { type: 'fd', principal: 100000, ratePct: 7, startDate: '2025-11-15', tenureMonths: 12, compounding: 'quarterly' };
  it('FD matures to the paisa and stops there', () => {
    const v = valuation(fd, '2026-11-15');
    expect(v.maturityValue).toBe(107185.9);
    expect(v.maturityDate).toBe('2026-11-15');
    expect(v.matured).toBe(true);
    expect(v.current).toBe(107185.9);
    expect(valuation(fd, '2027-06-01').current).toBe(107185.9);
  });

  it('FD part way through (181 days)', () => {
    const v = valuation(fd, '2026-05-15');
    expect(Math.abs(v.current - 103501.10)).toBeLessThanOrEqual(0.5);
    expect(v.matured).toBe(false);
    expect(v.invested).toBe(100000);
  });

  it('FD defaults to quarterly compounding', () => {
    const { compounding, ...noComp } = fd;
    expect(valuation(noComp, '2026-11-15').maturityValue).toBe(107185.9);
  });

  it('RD maturity compounds each instalment quarterly', () => {
    const v = valuation({ type: 'rd', monthlyAmount: 2000, ratePct: 6.5, startDate: '2025-11-15', tenureMonths: 12 }, '2026-01-20');
    expect(Math.abs(v.maturityValue - 24857.29)).toBeLessThanOrEqual(1);
    expect(v.invested).toBe(6000);
    expect(v.maturityDate).toBe('2026-11-15');
  });

  it('gold', () => {
    expect(valuation({ type: 'gold', grams: 10, buyPricePerGram: 6000, currentPricePerGram: 7200 }, '2026-11-15'))
      .toMatchObject({ invested: 60000, current: 72000, gain: 12000, gainPct: 20 });
  });

  it('stock uses explicit invested override when present', () => {
    expect(valuation({ type: 'stock', qty: 10, invested: 14000, currentPrice: 1600 }, '2026-11-15'))
      .toMatchObject({ invested: 14000, current: 16000, gain: 2000 });
  });

  it('retirement and other use stored values', () => {
    expect(valuation({ type: 'retirement', kind: 'PPF', invested: 100, currentValue: 120 }, '2026-11-15')).toMatchObject({ invested: 100, current: 120, gain: 20 });
    expect(valuation({ type: 'other', invested: 100 }, '2026-11-15')).toMatchObject({ current: 100, gain: null });
  });
});

describe('portfolioSummary', () => {
  const list = [
    { id: 's', name: 'Infy', type: 'stock', qty: 10, avgPrice: 1500, currentPrice: 1650 },
    { id: 'm', name: 'Index SIP', type: 'mf', mode: 'sip', sipAmount: 5000, sipDay: 5, startDate: '2026-08-05' },
    { id: 'f', name: 'SBI FD', type: 'fd', principal: 100000, ratePct: 7, startDate: '2025-12-01', tenureMonths: 12 },
    { id: 'x', name: 'Old', type: 'stock', qty: 1, avgPrice: 999, closed: true },
  ];
  it('totals, excludes closed, populates items per type, and lists upcoming in date order', () => {
    const today = '2026-11-15';
    const p = portfolioSummary(list, today);
    const vs = list.slice(0, 3).map((i) => valuation(i, today));
    expect(p.invested).toBeCloseTo(vs.reduce((s, v) => s + v.invested, 0), 2);
    expect(p.current).toBeCloseTo(vs.reduce((s, v) => s + v.current, 0), 2);
    expect(p.gain).toBeCloseTo(1500 + vs[2].gain, 2);
    expect(p.byType.map((b) => b.type).sort()).toEqual(['fd', 'mf', 'stock']);
    expect(p.byType.find((b) => b.type === 'stock').items).toHaveLength(1);
    expect(p.byType.find((b) => b.type === 'stock').items[0].name).toBe('Infy');
    expect(p.upcoming).toEqual([
      { id: 'f', name: 'SBI FD', kind: 'maturity', date: '2026-12-01' },
      { id: 'm', name: 'Index SIP', kind: 'sip', date: '2026-12-05' },
    ]);
  });
});

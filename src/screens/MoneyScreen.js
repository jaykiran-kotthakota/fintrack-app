import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, RefreshControl, Pressable } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../theme/ThemeContext';
import { fonts } from '../theme/fonts';
import { useTransactions } from '../services/useTransactions';
import { useAccounts, updatedLabel } from '../services/useAccounts';
import { Card, Chip, ProgressBar, ScreenTitle, Segmented } from '../components/ui';
import { MoneySkeleton } from '../components/Skeleton';
import { InsightsContent } from './InsightsScreen';
import { formatINR } from '../utils/format';
import { accountBalance, netWorth, loanSummary, savingsProgress } from '../utils/money';
import { listInvestments } from '../services/investments';
import { INVESTMENT_COLORS, portfolioSummary, todayStr, typeInfo } from '../utils/investments';

const SEGMENTS = [
  { value: 'overview', label: 'Overview' },
  { value: 'insights', label: 'Insights' },
];

const SECTIONS = [
  { title: 'Bank accounts', kinds: ['bank'] },
  { title: 'Savings & investments', kinds: ['savings'], investments: true },
  { title: 'Loans & cards', kinds: ['loan', 'card'] },
  { title: 'Money lent / borrowed', kinds: ['lent', 'borrowed'] },
];

const shortDate = (ms) => new Date(ms).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });

export default function MoneyScreen({ navigation, route }) {
  const { colors } = useTheme();
  const { transactions, refreshing, loaded, reload, pullRefresh } = useTransactions(navigation);
  const { accounts, detected, loaded: accountsLoaded, reload: reloadAccounts } = useAccounts(navigation, transactions);
  const [segment, setSegment] = useState(route?.params?.segment || 'overview');

  useEffect(() => {
    if (route?.params?.segment) setSegment(route.params.segment);
  }, [route?.params?.segment]);

  const refresh = () => { (pullRefresh || reload)(); reloadAccounts(); };

  return (
    <SafeAreaView edges={['top']} style={[styles.container, { backgroundColor: colors.bg }]}>
      <ScrollView
        contentContainerStyle={styles.scroll}
        refreshControl={<RefreshControl refreshing={refreshing && accountsLoaded} onRefresh={refresh} tintColor={colors.primary} />}
      >
        <ScreenTitle style={styles.screenTitle}>Money</ScreenTitle>
        <View style={styles.segmentWrap}>
          <Segmented options={SEGMENTS} value={segment} onChange={setSegment} />
        </View>
        {segment === 'insights' ? (
          <InsightsContent navigation={navigation} transactions={transactions} loaded={loaded} month={route?.params?.month} />
        ) : (
          <Overview navigation={navigation} accounts={accounts} detected={detected} transactions={transactions} loaded={accountsLoaded} />
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

function useInvestments(navigation) {
  const [investments, setInvestments] = useState([]);
  const load = useCallback(async () => {
    try { setInvestments(await listInvestments()); } catch { /* keep what we have; the list is cached on the phone */ }
  }, []);
  useEffect(() => {
    load();
    return navigation?.addListener?.('focus', load);
  }, [navigation, load]);
  return investments;
}

function Overview({ navigation, accounts, detected, transactions, loaded }) {
  const { colors } = useTheme();
  const open = accounts.filter((a) => !a.closed);
  const investments = useInvestments(navigation);
  const today = todayStr();
  const portfolio = useMemo(() => portfolioSummary(investments, today), [investments, today]);
  const worth = useMemo(() => netWorth(open, transactions, investments, today), [open, transactions, investments, today]);
  const owedToYou = useMemo(
    () => open.filter((a) => a.kind === 'lent').reduce((s, a) => s + accountBalance(a, transactions), 0),
    [open, transactions],
  );
  const addAccount = (params = {}) => navigation.navigate('AccountForm', params);

  if (!loaded) return <MoneySkeleton />;

  const investSection = (savings = null) => (
    <SavingsInvestments key="invest" primary={savings !== null} navigation={navigation} portfolio={portfolio} investments={investments} savings={savings || []} transactions={transactions} />
  );

  if (open.length === 0) {
    return (
      <View>
      <Card style={styles.empty}>
        <Ionicons name="wallet-outline" size={32} color={colors.primary} />
        <Text style={[styles.emptyTitle, { color: colors.text }]}>See all your money in one place</Text>
        <Text style={[styles.emptyBody, { color: colors.textMuted }]}>
          Add your bank accounts, savings, loans and money you've lent. Bank SMS keep balances up to date.
        </Text>
        <Pressable
          accessibilityRole="button"
          onPress={() => addAccount()}
          style={({ pressed }) => [styles.primaryBtn, { backgroundColor: colors.primary }, pressed && { opacity: 0.85 }]}
        >
          <Text style={[styles.primaryText, { color: colors.onPrimary }]}>Add your first account</Text>
        </Pressable>
        {detected.length > 0 && (
          <View style={styles.detectedSection}>
            <Text style={[styles.detectedLabel, { color: colors.textMuted }]}>Detected from your SMS</Text>
            <View style={styles.chipWrap}>
              {detected.map((d) => (
                <View key={`${d.bankName}:${d.last4 || ''}`} style={styles.chipCell}>
                  <Chip
                    label={`${d.bankName}${d.last4 ? ` ••${d.last4}` : ''}`}
                    onPress={() => addAccount({ prefill: { kind: 'bank', name: d.bankName, last4: d.last4 } })}
                  />
                </View>
              ))}
            </View>
          </View>
        )}
      </Card>
      {investSection(null)}
      </View>
    );
  }

  return (
    <View>
      <View style={[styles.worth, { backgroundColor: colors.ink }]}>
        <Text style={[styles.worthLabel, { color: colors.textFaint }]}>Net worth</Text>
        <Text style={[styles.worthValue, { color: colors.onInk }]}>{worth.net < 0 ? '−' : ''}{formatINR(worth.net)}</Text>
        <View style={styles.worthRow}>
          <WorthStat label="Cash in bank" value={worth.cashOnHand} />
          <WorthStat label="Owed by you" value={worth.liabilities} />
          <WorthStat label="Owed to you" value={owedToYou} />
        </View>
      </View>

      {SECTIONS.map((section) => {
        const list = open.filter((a) => section.kinds.includes(a.kind));
        if (section.investments) return investSection(list);
        if (!list.length) return null;
        return (
          <View key={section.title}>
            <Text style={[styles.sectionTitle, { color: colors.textMuted }]}>{section.title}</Text>
            <Card style={styles.sectionCard}>
              {list.map((a, i) => (
                <AccountRow key={a.id} account={a} transactions={transactions} last={i === list.length - 1}
                  onPress={() => navigation.navigate('AccountDetails', { accountId: a.id })} />
              ))}
            </Card>
          </View>
        );
      })}

      {detected.length > 0 && (
        <View style={styles.detectedSection}>
          <Text style={[styles.sectionTitle, { color: colors.textMuted }]}>Detected from SMS & transactions</Text>
          <Card style={styles.sectionCard}>
            <View style={styles.chipWrap}>
              {detected.map((d) => (
                <View key={`${d.bankName}:${d.last4 || ''}`} style={styles.chipCell}>
                  <Chip
                    label={`+ Link ${d.bankName}${d.last4 ? ` ••${d.last4}` : ''}`}
                    onPress={() => addAccount({ prefill: { kind: 'bank', name: d.bankName, last4: d.last4 } })}
                  />
                </View>
              ))}
            </View>
          </Card>
        </View>
      )}

      <Pressable accessibilityRole="button" onPress={() => addAccount()} style={styles.addLink} hitSlop={6}>
        <Ionicons name="add" size={18} color={colors.primary} />
        <Text style={[styles.addLinkText, { color: colors.primary }]}>Add an account</Text>
      </Pressable>
    </View>
  );
}

const pctLabel = (pct) => (pct == null ? '' : `${pct >= 0 ? '▲' : '▼'} ${Math.abs(pct).toFixed(1)}%`);
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

function holdingSubMeta(item, val) {
  if (item.type === 'stock') {
    const qty = Number(item.qty) || 0;
    const unitLabel = qty === 1 ? 'stock' : 'stocks';
    const pricePart = item.currentPrice != null ? ` · Now ${formatINR(item.currentPrice)}` : '';
    return `${qty} ${unitLabel} · Inv ${formatINR(val.invested)}${pricePart}`;
  }
  if (item.type === 'mf') {
    const sipPart = item.mode !== 'lumpsum' && item.sipAmount ? `SIP ${formatINR(item.sipAmount)}/mo` : 'Lump sum';
    return `${sipPart} · Inv ${formatINR(val.invested)}`;
  }
  return `Inv ${formatINR(val.invested)}`;
}

function SavingsInvestments({ primary, navigation, portfolio, investments, savings, transactions }) {
  const { colors } = useTheme();
  const [expanded, setExpanded] = useState({ stock: true, mf: true });
  const ts = useMemo(() => StyleSheet.create({
    text: { color: colors.text },
    muted: { color: colors.textMuted },
    success: { color: colors.success },
    danger: { color: colors.danger },
    primaryText: { color: colors.primary },
    onPrimaryText: { color: colors.onPrimary },
    primaryFill: { backgroundColor: colors.primary },
    primaryBorder: { borderColor: colors.primary },
    borderBg: { backgroundColor: colors.border },
    borderLine: { borderColor: colors.border, borderBottomColor: colors.border },
  }), [colors]);

  const has = investments.some((i) => !i.closed);
  const addInvestment = (type) => navigation.navigate('InvestmentForm', type ? { type } : {});
  const toggleGroup = (type) => setExpanded((prev) => ({ ...prev, [type]: !prev[type] }));

  return (
    <View>
      <Text style={[styles.sectionTitle, ts.muted]}>Savings & investments</Text>
      {has ? (
        <Card style={styles.investCard}>
          <View style={styles.worthRow}>
            <InvestStat label="Invested" value={formatINR(portfolio.invested)} />
            <InvestStat label="Current value" value={formatINR(portfolio.current)} />
            <InvestStat
              label="Gain"
              value={`${portfolio.gain < 0 ? '−' : ''}${formatINR(Math.abs(portfolio.gain))}`}
              sub={pctLabel(portfolio.gainPct)}
              color={portfolio.gain >= 0 ? colors.success : colors.danger}
            />
          </View>
          {portfolio.current > 0 && (
            <View style={[styles.allocBar, ts.borderBg]}>
              {portfolio.byType.map((t) => (
                <View key={t.type} style={{ flex: t.current, backgroundColor: INVESTMENT_COLORS[t.type] }} />
              ))}
            </View>
          )}
          {portfolio.byType.map((t, i) => {
            const pct = t.invested ? ((t.current - t.invested) / t.invested) * 100 : null;
            const isOpen = !!expanded[t.type];
            const items = t.items || [];
            return (
              <View
                key={t.type}
                style={[styles.groupWrap, i < portfolio.byType.length - 1 && [styles.dividerBorder, ts.borderLine]]}
              >
                <View style={styles.groupHeaderRow}>
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => navigation.navigate('InvestmentDetails', { type: t.type })}
                    style={({ pressed }) => [styles.groupTitlePressable, pressed && styles.pressed]}
                  >
                    <View style={[styles.typeDot, { backgroundColor: INVESTMENT_COLORS[t.type] }]}>
                      <Ionicons name={typeInfo(t.type).icon} size={16} color="#fff" />
                    </View>
                    <Text style={[styles.rowName, styles.flex, ts.text]} numberOfLines={1}>
                      {`${typeInfo(t.type).label} · ${plural(t.count, 'holding')}`}
                    </Text>
                    <View style={styles.alignEnd}>
                      <Text style={[styles.rowAmount, ts.text]}>{formatINR(t.current)}</Text>
                      {pct ? <Text style={[styles.rowMeta, pct >= 0 ? ts.success : ts.danger]}>{pctLabel(pct)}</Text> : null}
                    </View>
                  </Pressable>
                  <View style={styles.groupActions}>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Add ${typeInfo(t.type).label}`}
                      onPress={() => addInvestment(t.type)}
                      style={({ pressed }) => [styles.miniAddBtn, ts.primaryBorder, pressed && styles.pressed]}
                    >
                      <Ionicons name="add" size={14} color={colors.primary} />
                      <Text style={[styles.miniAddText, ts.primaryText]}>Add</Text>
                    </Pressable>
                    {items.length > 0 && (
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`${isOpen ? 'Collapse' : 'Expand'} ${typeInfo(t.type).label}`}
                        onPress={() => toggleGroup(t.type)}
                        style={({ pressed }) => [styles.chevronBtn, pressed && styles.pressed]}
                      >
                        <Ionicons name={isOpen ? 'chevron-up' : 'chevron-down'} size={16} color={colors.textMuted} />
                      </Pressable>
                    )}
                  </View>
                </View>

                {isOpen && items.length > 0 && (
                  <View style={styles.subList}>
                    {items.map((item) => {
                      const v = item.val;
                      const subGainColor = v.gain == null ? ts.muted : v.gain >= 0 ? ts.success : ts.danger;
                      const gainSign = v.gain != null && v.gain < 0 ? '−' : '+';
                      return (
                        <Pressable
                          key={item.id}
                          accessibilityRole="button"
                          onPress={() => navigation.navigate('InvestmentForm', { investment: item })}
                          style={({ pressed }) => [styles.subRow, ts.borderLine, pressed && styles.pressed]}
                        >
                          <View style={styles.flex}>
                            <Text style={[styles.subRowName, ts.text]} numberOfLines={1}>{item.name}</Text>
                            <Text style={[styles.subRowMeta, ts.muted]} numberOfLines={1}>
                              {holdingSubMeta(item, v)}
                            </Text>
                          </View>
                          <View style={styles.alignEnd}>
                            <Text style={[styles.subRowAmount, ts.text]}>{formatINR(v.current)}</Text>
                            {v.gain != null && (
                              <Text style={[styles.subRowMeta, subGainColor]}>
                                {`${gainSign}${formatINR(Math.abs(v.gain))}${v.gainPct != null ? ` (${pctLabel(v.gainPct)})` : ''}`}
                              </Text>
                            )}
                          </View>
                        </Pressable>
                      );
                    })}
                  </View>
                )}
              </View>
            );
          })}
        </Card>
      ) : (
        <Card style={styles.investEmpty}>
          <Ionicons name="trending-up" size={28} color={colors.primary} />
          <Text style={[styles.investEmptyText, ts.text]}>Track your stocks, SIPs and FDs in one place</Text>
        </Card>
      )}

      {savings.length > 0 && (
        <Card style={[styles.sectionCard, styles.stackGap]}>
          {savings.map((a, i) => (
            <AccountRow key={a.id} account={a} transactions={transactions} last={i === savings.length - 1}
              onPress={() => navigation.navigate('AccountDetails', { accountId: a.id })} />
          ))}
        </Card>
      )}

      {portfolio.upcoming.length > 0 && (
        <>
          <Text style={[styles.subTitle, ts.muted]}>Coming up</Text>
          <Card style={styles.sectionCard}>
            {portfolio.upcoming.map((u, i) => (
              <View key={`${u.id}:${u.kind}`} style={[styles.row, styles.rowTop, i < portfolio.upcoming.length - 1 && [styles.dividerBorder, ts.borderLine]]}>
                <Text style={[styles.rowName, styles.flex, ts.text]} numberOfLines={1}>{u.name}</Text>
                <Text style={[styles.rowMeta, ts.muted]}>
                  {`${u.kind === 'sip' ? 'SIP' : 'Matures'} ${shortDate(new Date(`${u.date}T00:00:00`).getTime())}`}
                </Text>
              </View>
            ))}
          </Card>
        </>
      )}

      <View style={styles.quickAddRow}>
        <Pressable
          accessibilityRole="button"
          onPress={() => addInvestment('stock')}
          style={({ pressed }) => [styles.quickAddChip, ts.primaryBorder, pressed && styles.pressed]}
        >
          <Ionicons name="add" size={16} color={colors.primary} />
          <Text style={[styles.quickAddText, ts.primaryText]}>Stock</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          onPress={() => addInvestment('mf')}
          style={({ pressed }) => [styles.quickAddChip, ts.primaryBorder, pressed && styles.pressed]}
        >
          <Ionicons name="add" size={16} color={colors.primary} />
          <Text style={[styles.quickAddText, ts.primaryText]}>Mutual fund / SIP</Text>
        </Pressable>
      </View>

      <Pressable accessibilityRole="button" onPress={() => addInvestment()}
        style={({ pressed }) => [styles.secondaryBtn, ts.primaryBorder, primary && ts.primaryFill, pressed && styles.pressedBtn]}>
        <Ionicons name="add" size={18} color={primary ? colors.onPrimary : colors.primary} />
        <Text style={[styles.addLinkText, primary ? ts.onPrimaryText : ts.primaryText]}>Add investment</Text>
      </Pressable>
    </View>
  );
}

function InvestStat({ label, value, sub, color }) {
  const { colors } = useTheme();
  return (
    <View style={styles.flex}>
      <Text style={[styles.statLabel, { color: colors.textMuted }]}>{label}</Text>
      <Text style={[styles.statValue, { color: color || colors.text }]}>{value}</Text>
      {sub ? <Text style={[styles.rowMeta, { color }]}>{sub}</Text> : null}
    </View>
  );
}

function WorthStat({ label, value }) {
  const { colors } = useTheme();
  return (
    <View style={styles.flex}>
      <Text style={[styles.statLabel, { color: colors.textFaint }]}>{label}</Text>
      <Text style={[styles.statValue, { color: colors.onInk }]}>{formatINR(value)}</Text>
    </View>
  );
}

export function AccountRow({ account: a, transactions, onPress, last }) {
  const { colors } = useTheme();
  const balance = accountBalance(a, transactions);
  let extra = null;
  let sub = updatedLabel(a);
  if (a.kind === 'loan') {
    const s = loanSummary(a, transactions);
    const principal = a.principal || a.openingBalance || 0;
    extra = principal ? <ProgressBar pct={Math.min(1, s.paidSoFar / principal)} color={colors.primary} /> : null;
    if (s.nextDueDate) sub = `Next EMI ${shortDate(s.nextDueDate)}${a.emi ? ` · ${formatINR(a.emi)}` : ''}`;
  } else if (a.kind === 'savings') {
    const p = savingsProgress(a, transactions);
    if (p.target) {
      extra = <ProgressBar pct={p.percent / 100} color={colors.primary} />;
      sub = `${p.percent}% of ${formatINR(p.target)}`;
    }
  } else if (a.kind === 'lent' || a.kind === 'borrowed') {
    sub = `${a.kind === 'lent' ? 'You lent' : 'You owe'}${a.dueDate ? ` · due ${a.dueDate}` : ''}`;
  }
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [styles.row, !last && { borderBottomWidth: 1, borderBottomColor: colors.border }, pressed && { opacity: 0.6 }]}
    >
      <View style={styles.rowTop}>
        <View style={styles.flex}>
          <Text style={[styles.rowName, { color: colors.text }]} numberOfLines={1}>{a.name}</Text>
          <Text style={[styles.rowMeta, { color: colors.textMuted }]} numberOfLines={1}>
            {a.last4 ? `••${a.last4} · ` : ''}{sub}
          </Text>
        </View>
        <Text style={[styles.rowAmount, { color: colors.text }]}>{balance < 0 ? '−' : ''}{formatINR(balance)}</Text>
      </View>
      {extra ? <View style={styles.extraWrap}>{extra}</View> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scroll: { paddingHorizontal: 24, paddingTop: 16, paddingBottom: 32, maxWidth: 720, width: '100%', alignSelf: 'center' },
  flex: { flex: 1 },
  screenTitle: { marginBottom: 16 },
  segmentWrap: { marginBottom: 20 },
  detectedSection: { marginTop: 20, alignSelf: 'stretch' },
  extraWrap: { marginTop: 10 },
  empty: { alignItems: 'center', paddingVertical: 28 },
  emptyTitle: { fontFamily: fonts.serif, fontSize: 24, textAlign: 'center', marginTop: 12 },
  emptyBody: { fontFamily: fonts.sans, fontSize: 15, lineHeight: 22, textAlign: 'center', marginTop: 8 },
  primaryBtn: { borderRadius: 18, paddingVertical: 16, paddingHorizontal: 24, marginTop: 20, alignSelf: 'stretch', alignItems: 'center' },
  primaryText: { fontFamily: fonts.sansBold, fontSize: 16 },
  detectedLabel: { fontFamily: fonts.sansSemi, fontSize: 13, marginBottom: 8 },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap' },
  chipCell: { marginBottom: 8 },
  worth: { borderRadius: 24, padding: 24 },
  worthLabel: { fontFamily: fonts.sansSemi, fontSize: 13, letterSpacing: 1 },
  worthValue: { fontFamily: fonts.serif, fontSize: 40, marginTop: 4 },
  worthRow: { flexDirection: 'row', marginTop: 18, gap: 12 },
  statLabel: { fontFamily: fonts.sans, fontSize: 13 },
  statValue: { fontFamily: fonts.sansSemi, fontSize: 16, marginTop: 2 },
  sectionTitle: { fontFamily: fonts.sansSemi, fontSize: 13, marginTop: 24, marginBottom: 8 },
  sectionCard: { paddingVertical: 4 },
  row: { paddingVertical: 14, minHeight: 56 },
  rowTop: { flexDirection: 'row', alignItems: 'center' },
  rowName: { fontFamily: fonts.sansMedium, fontSize: 16 },
  rowMeta: { fontFamily: fonts.sans, fontSize: 13, marginTop: 2 },
  rowAmount: { fontFamily: fonts.sansMedium, fontSize: 16, marginLeft: 12 },
  addLink: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', marginTop: 20, minHeight: 44, gap: 6 },
  investCard: { paddingVertical: 16 },
  investEmpty: { alignItems: 'center', paddingVertical: 20, gap: 8 },
  investEmptyText: { fontFamily: fonts.sansMedium, fontSize: 15, textAlign: 'center' },
  allocBar: { flexDirection: 'row', height: 8, borderRadius: 4, overflow: 'hidden', marginTop: 16, marginBottom: 4 },
  typeDot: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center', marginRight: 12 },
  alignEnd: { alignItems: 'flex-end' },
  stackGap: { marginTop: 12 },
  subTitle: { fontFamily: fonts.sansSemi, fontSize: 13, marginTop: 16, marginBottom: 8 },
  secondaryBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderRadius: 18, minHeight: 48, marginTop: 10, gap: 6 },
  addLinkText: { fontFamily: fonts.sansSemi, fontSize: 15 },
  groupWrap: { paddingVertical: 8 },
  groupHeaderRow: { flexDirection: 'row', alignItems: 'center', minHeight: 52, paddingVertical: 6 },
  groupTitlePressable: { flex: 1, flexDirection: 'row', alignItems: 'center' },
  groupActions: { flexDirection: 'row', alignItems: 'center', gap: 6, marginLeft: 8 },
  miniAddBtn: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 12, borderWidth: 1, gap: 2 },
  miniAddText: { fontFamily: fonts.sansSemi, fontSize: 12 },
  chevronBtn: { padding: 6 },
  subList: { paddingLeft: 40, paddingBottom: 6 },
  subRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10, borderTopWidth: StyleSheet.hairlineWidth },
  subRowName: { fontFamily: fonts.sansMedium, fontSize: 14 },
  subRowMeta: { fontFamily: fonts.sans, fontSize: 12, marginTop: 2 },
  subRowAmount: { fontFamily: fonts.sansMedium, fontSize: 14, marginLeft: 12 },
  quickAddRow: { flexDirection: 'row', gap: 8, marginTop: 12 },
  quickAddChip: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderRadius: 14, minHeight: 40, gap: 4 },
  quickAddText: { fontFamily: fonts.sansSemi, fontSize: 13 },
  dividerBorder: { borderBottomWidth: 1 },
  pressed: { opacity: 0.6 },
  pressedBtn: { opacity: 0.85 },
});

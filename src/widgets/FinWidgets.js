// JSX views for the three FinTrack widgets: thin layers over the view models in ./data.
import React from 'react';
import { FlexWidget, TextWidget, ListWidget } from 'react-native-android-widget';
import { lightColors, darkColors } from '../theme/colors';
import { formatINR } from '../utils/format';

const REG = 'Inter_400Regular';
const SEMI = 'Inter_600SemiBold';
const pal = (dark) => (dark ? darkColors : lightColors);

function Shell({ dark, children, clickAction = 'OPEN_APP', clickActionData }) {
  const c = pal(dark);
  return (
    <FlexWidget
      clickAction={clickAction}
      clickActionData={clickActionData}
      style={{ height: 'match_parent', width: 'match_parent', backgroundColor: c.bg, borderRadius: 20, padding: 14, flexDirection: 'column' }}
    >
      {children}
    </FlexWidget>
  );
}

const Label = ({ text, dark, size = 13, muted, bold, color }) => (
  <TextWidget
    text={text}
    maxLines={1}
    truncate="END"
    style={{ fontSize: size, fontFamily: bold ? SEMI : REG, color: color || (muted ? pal(dark).textMuted : pal(dark).text) }}
  />
);

function Empty({ dark, title }) {
  const c = pal(dark);
  return (
    <Shell dark={dark}>
      <Label text={title} dark={dark} muted />
      <Label text="Nothing to show yet" dark={dark} size={15} bold />
      <FlexWidget clickAction="OPEN_APP" style={{ marginTop: 8, backgroundColor: c.primary, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 6 }}>
        <TextWidget text="Open RupeeTrail" style={{ fontSize: 13, fontFamily: SEMI, color: c.onPrimary }} />
      </FlexWidget>
    </Shell>
  );
}

export function FinSpendWidget({ data, dark }) {
  if (data.empty) return <Empty dark={dark} title="Spent this month" />;
  const c = pal(dark);
  return (
    <Shell dark={dark}>
      <FlexWidget style={{ width: 'match_parent', flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <Label text={`Spent in ${data.monthLabel}`} dark={dark} muted />
        <FlexWidget clickAction="OPEN_URI" clickActionData={{ uri: 'fintrack://add' }} accessibilityLabel="Add transaction" style={{ backgroundColor: c.primary, borderRadius: 14, width: 28, height: 28, justifyContent: 'center', alignItems: 'center' }}>
          <TextWidget text="+" style={{ fontSize: 15, fontFamily: SEMI, color: c.onPrimary }} />
        </FlexWidget>
      </FlexWidget>
      <Label text={formatINR(data.spent)} dark={dark} size={15} bold />
      <Label text={`In ${formatINR(data.received)}`} dark={dark} muted />
      {data.topCategory ? <Label text={`Top: ${data.topCategory.name} · ${data.topCategory.pct}%`} dark={dark} muted /> : null}
    </Shell>
  );
}

export function FinRecentWidget({ data, dark }) {
  if (data.empty) return <Empty dark={dark} title="Recent" />;
  const c = pal(dark);
  return (
    <Shell dark={dark}>
      <Label text="Recent" dark={dark} muted />
      <ListWidget style={{ height: 'match_parent', width: 'match_parent' }}>
        {data.items.map((t) => (
          <FlexWidget
            key={t.id}
            clickAction="OPEN_URI"
            clickActionData={{ uri: `fintrack://tx/${encodeURIComponent(t.id)}` }}
            style={{ width: 'match_parent', flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 4 }}
          >
            <FlexWidget style={{ flex: 1, flexDirection: 'column' }}>
              <Label text={t.title} dark={dark} size={14} />
              <Label text={t.dateLabel} dark={dark} muted />
            </FlexWidget>
            <Label text={(t.type === 'credit' ? '+' : '−') + formatINR(t.amount)} dark={dark} size={14} bold color={t.type === 'credit' ? c.success : c.text} />
          </FlexWidget>
        ))}
        {data.more > 0 ? (
          <FlexWidget clickAction="OPEN_URI" clickActionData={{ uri: 'fintrack://activity' }} style={{ paddingVertical: 4 }}>
            <Label text={`+${data.more} more`} dark={dark} muted />
          </FlexWidget>
        ) : null}
      </ListWidget>
    </Shell>
  );
}

export function FinSnapshotWidget({ data, dark }) {
  if (data.empty) return <Empty dark={dark} title="Money" />;
  const col = (label, value) => (
    <FlexWidget style={{ flex: 1, flexDirection: 'column' }}>
      <Label text={label} dark={dark} muted />
      <Label text={formatINR(value)} dark={dark} size={14} bold />
    </FlexWidget>
  );
  return (
    <Shell dark={dark} clickAction="OPEN_URI" clickActionData={{ uri: 'fintrack://money' }}>
      <Label text="Net worth" dark={dark} muted />
      <Label text={(data.netWorth < 0 ? '−' : '') + formatINR(data.netWorth)} dark={dark} size={15} bold />
      <FlexWidget style={{ width: 'match_parent', flexDirection: 'row', marginTop: 6 }}>
        {col('Cash', data.cash)}
        {col('Owed', data.owed)}
        {col('Invested', data.invested)}
      </FlexWidget>
    </Shell>
  );
}

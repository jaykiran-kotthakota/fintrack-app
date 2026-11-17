// Builds the light/dark representation for a widget by name from cached data.
import React from 'react';
import { loadWidgetState, spendWidgetData, recentTxWidgetData, snapshotWidgetData } from './data';
import { FinSpendWidget, FinRecentWidget, FinSnapshotWidget } from './FinWidgets';

export async function renderFor(widgetName, now = Date.now()) {
  const s = await loadWidgetState();
  let View;
  let data;
  if (widgetName === 'FinSpend') { View = FinSpendWidget; data = spendWidgetData(s.txs, now, s.accounts); }
  else if (widgetName === 'FinRecent') { View = FinRecentWidget; data = recentTxWidgetData(s.txs); }
  else if (widgetName === 'FinSnapshot') { View = FinSnapshotWidget; data = snapshotWidgetData(s.accounts, s.txs, s.investments, now); }
  else return null;
  return { light: <View data={data} dark={false} />, dark: <View data={data} dark /> };
}

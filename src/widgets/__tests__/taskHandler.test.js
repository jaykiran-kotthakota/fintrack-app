import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import { requestWidgetUpdate } from 'react-native-android-widget';
import { widgetTaskHandler } from '../taskHandler';
import { refreshWidgets, WIDGET_NAMES } from '../refresh';
import { FinSpendWidget } from '../FinWidgets';
import { spendWidgetData } from '../data';

jest.mock('react-native-android-widget', () => {
  const React = require('react');
  const el = (name) => (props) => React.createElement(name, props);
  return {
    FlexWidget: el('FlexWidget'), TextWidget: el('TextWidget'), ListWidget: el('ListWidget'),
    requestWidgetUpdate: jest.fn(async () => {}),
  };
});

const info = (widgetName) => ({ widgetName, widgetId: 1, width: 250, height: 180 });

// Walk a rendered element tree (function components expanded).
function flatten(node, out = []) {
  if (!node || typeof node !== 'object') return out;
  if (Array.isArray(node)) { node.forEach((n) => flatten(n, out)); return out; }
  if (typeof node.type === 'function') return flatten(node.type(node.props), out);
  out.push(node);
  flatten(node.props?.children, out);
  return out;
}

beforeEach(() => { AsyncStorage.clear(); requestWidgetUpdate.mockClear(); });

describe('widgetTaskHandler', () => {
  it.each(WIDGET_NAMES)('renders %s once on update, light and dark', async (name) => {
    const renderWidget = jest.fn();
    await widgetTaskHandler({ widgetInfo: info(name), widgetAction: 'WIDGET_UPDATE', renderWidget });
    expect(renderWidget).toHaveBeenCalledTimes(1);
    const arg = renderWidget.mock.calls[0][0];
    expect(arg.light).toBeTruthy();
    expect(arg.dark).toBeTruthy();
  });

  it('shows an Open RupeeTrail button when signed out', async () => {
    const renderWidget = jest.fn();
    await widgetTaskHandler({ widgetInfo: info('FinRecent'), widgetAction: 'WIDGET_ADDED', renderWidget });
    const nodes = flatten(renderWidget.mock.calls[0][0].light);
    expect(nodes.some((n) => n.props.text === 'Open RupeeTrail')).toBe(true);
    expect(nodes.some((n) => n.props.clickAction === 'OPEN_APP')).toBe(true);
  });

  it('does nothing on delete or unknown click and does not throw', async () => {
    const renderWidget = jest.fn();
    await widgetTaskHandler({ widgetInfo: info('FinSpend'), widgetAction: 'WIDGET_DELETED', renderWidget });
    await widgetTaskHandler({ widgetInfo: info('FinSpend'), widgetAction: 'WIDGET_CLICK', clickAction: 'BOGUS', renderWidget });
    expect(renderWidget).not.toHaveBeenCalled();
  });
});

describe('views', () => {
  it('Spend "+" opens fintrack://add via OPEN_URI', () => {
    const nodes = flatten(FinSpendWidget({ data: spendWidgetData([{ id: 'a', amount: 5, type: 'debit', category: 'Food', date: Date.now() }], Date.now()), dark: false }));
    expect(nodes.some((n) => n.props.clickAction === 'OPEN_URI' && n.props.clickActionData?.uri === 'fintrack://add')).toBe(true);
  });
  it('Recent rows open fintrack://tx/<id>', async () => {
    await AsyncStorage.setItem('widget_uid', 'u1');
    await AsyncStorage.setItem('cached_transactions:u1', JSON.stringify([{ id: 'x1', amount: 5, type: 'debit', merchant: 'Cafe', category: 'Food', date: Date.now() }]));
    const renderWidget = jest.fn();
    await widgetTaskHandler({ widgetInfo: info('FinRecent'), widgetAction: 'WIDGET_UPDATE', renderWidget });
    const nodes = flatten(renderWidget.mock.calls[0][0].light);
    expect(nodes.some((n) => n.props.clickActionData?.uri === 'fintrack://tx/x1')).toBe(true);
    expect(nodes.find((n) => n.props.text === 'Cafe').props.maxLines).toBe(1);
  });
});

describe('refreshWidgets', () => {
  it('requests an update for all 3 widgets on Android', async () => {
    Platform.OS = 'android';
    await refreshWidgets();
    expect(requestWidgetUpdate.mock.calls.map((c) => c[0].widgetName).sort()).toEqual([...WIDGET_NAMES].sort());
  });
  it('is a no-op on web', async () => {
    Platform.OS = 'web';
    await refreshWidgets();
    expect(requestWidgetUpdate).not.toHaveBeenCalled();
    Platform.OS = 'ios';
  });
});

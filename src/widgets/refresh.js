// Redraws every FinTrack widget on the home screen. No-op off Android.
import { Platform } from 'react-native';

export const WIDGET_NAMES = ['FinSpend', 'FinRecent', 'FinSnapshot'];

export async function refreshWidgets() {
  if (Platform.OS !== 'android') return;
  try {
    const { requestWidgetUpdate } = require('react-native-android-widget');
    const { renderFor } = require('./render');
    await Promise.all(WIDGET_NAMES.map((widgetName) => requestWidgetUpdate({ widgetName, renderWidget: () => renderFor(widgetName) })));
  } catch (e) {
    console.log('refreshWidgets failed', e?.message);
  }
}

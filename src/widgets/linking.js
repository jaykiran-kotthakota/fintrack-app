// Deep links used by the widgets (fintrack://add, fintrack://tx/<id>, fintrack://money, fintrack://activity).
import AsyncStorage from '@react-native-async-storage/async-storage';
import { WIDGET_UID_KEY } from './data';
import { refreshWidgets } from './refresh';

export const linking = {
  prefixes: ['fintrack://', 'com.jaykiran.fintrack://'],
  config: {
    screens: {
      Main: { screens: { Dashboard: '', Transactions: 'activity', Money: 'money', Profile: 'profile' } },
      AddTransaction: 'add',
      TransactionDetails: 'tx/:id',
    },
  },
};

/** Records which user's cache the widgets should read (null when signed out), then redraws them. */
export async function trackWidgetUser(uid) {
  try {
    if (uid) await AsyncStorage.setItem(WIDGET_UID_KEY, uid);
    else await AsyncStorage.removeItem(WIDGET_UID_KEY);
  } catch { /* widgets just show the empty state */ }
  await refreshWidgets();
}

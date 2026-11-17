jest.mock('firebase/firestore', () => require('../../test/fakeFirebase').firestore);
jest.mock('firebase/auth', () => require('../../test/fakeFirebase').auth);
jest.mock('firebase/app', () => require('../../test/fakeFirebase').app);
jest.mock('firebase/analytics', () => require('../../test/fakeFirebase').analytics);
jest.mock('../../widgets/refresh', () => ({ refreshWidgets: jest.fn(async () => {}) }));
jest.mock('../smsReader', () => ({ readRecentSms: jest.fn(async () => []), requestSmsPermission: jest.fn(), hasSmsPermission: jest.fn() }));
import AsyncStorage from '@react-native-async-storage/async-storage';
import { reset } from '../../test/fakeFirebase';
import { refreshWidgets } from '../../widgets/refresh';
import { saveAccount } from '../accounts';
import { saveInvestment } from '../investments';
import { fetchTransactions, logout } from '../firebase';
import { runSmsScan } from '../smsScan';

beforeEach(async () => { reset(); await AsyncStorage.clear(); refreshWidgets.mockClear(); });

test('widgets redraw after an account save', async () => {
  await saveAccount({ kind: 'bank', name: 'HDFC', openingBalance: 1 });
  expect(refreshWidgets).toHaveBeenCalled();
});
test('widgets redraw after an investment save', async () => {
  await saveInvestment({ type: 'gold', name: 'Coins', grams: 1, buyPricePerGram: 6000 });
  expect(refreshWidgets).toHaveBeenCalled();
});
test('widgets redraw after transactions load', async () => {
  await fetchTransactions();
  expect(refreshWidgets).toHaveBeenCalled();
});
test('widgets redraw after an SMS scan', async () => {
  await runSmsScan('u1');
  expect(refreshWidgets).toHaveBeenCalled();
});
test('logout clears the widget uid', async () => {
  await AsyncStorage.setItem('widget_uid', 'u1');
  await logout();
  expect(await AsyncStorage.getItem('widget_uid')).toBeNull();
});

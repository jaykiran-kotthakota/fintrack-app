// Task 6: user-reported "category edits don't stick". Reproduces the real flow:
// SMS scan -> edit category -> next launch's scan (PermissionScreen) -> reload.
jest.mock('firebase/firestore', () => require('../../test/fakeFirebase').firestore);
jest.mock('firebase/auth', () => require('../../test/fakeFirebase').auth);
jest.mock('firebase/app', () => require('../../test/fakeFirebase').app);
jest.mock('firebase/analytics', () => require('../../test/fakeFirebase').analytics);
import AsyncStorage from '@react-native-async-storage/async-storage';
import { reset } from '../../test/fakeFirebase';
import { syncTransactions, updateTransaction, fetchTransactions } from '../firebase';
import { parseSmsBatch } from '../../utils/smsParser';
import { categorizeBatch } from '../../utils/categorizer';

const inbox = [{ address: 'VM-HDFCBK', date: 1760000000000, body: 'Sent Rs.250.00\nFrom HDFC Bank A/C *1234\nTo SWIGGY\nOn 20/10/26\nRef 629312345678\n' }];
const scan = () => syncTransactions(categorizeBatch(parseSmsBatch(inbox)));

beforeEach(async () => { reset(); await AsyncStorage.clear(); });

test('edit the category -> rescan on next launch -> reload: the category is the new one', async () => {
  await scan();
  const [tx] = await fetchTransactions();
  expect(tx.category).not.toBe('Health');
  // exactly what AddTransactionScreen.handleSave sends
  await updateTransaction(tx.id, { amount: tx.amount, type: tx.type, merchant: tx.merchant, category: 'Health', notes: '', bank: tx.bank, raw: tx.raw, date: tx.date });
  await scan();
  const [after] = await fetchTransactions();
  expect(after.category).toBe('Health');
});

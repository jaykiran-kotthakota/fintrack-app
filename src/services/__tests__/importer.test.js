jest.mock('@react-native-ml-kit/text-recognition', () => ({ recognize: jest.fn() }));
jest.mock('expo-document-picker', () => ({}));
jest.mock('expo-image-picker', () => ({}));
jest.mock('expo-file-system', () => ({}));
import { rowsFromSheet } from '../importer';
import { fromRows } from '../../utils/statementParser';

test('C1 csv dd/mm dates', () => {
  const csv = 'Date,Narration,Withdrawal,Deposit\n05/10/2026,UPI SWIGGY,250.00,\n';
  const b64 = Buffer.from(csv).toString('base64');
  const [t] = fromRows(rowsFromSheet(b64));
  const d = new Date(t.date);
  expect([d.getFullYear(), d.getMonth() + 1, d.getDate()]).toEqual([2026, 10, 5]);
  expect(t.amount).toBe(250);
});

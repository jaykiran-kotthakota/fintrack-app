const mockList = jest.fn();
jest.mock('../../../modules/sms-inbox', () => ({ __esModule: true, default: { list: (...a) => mockList(...a) } }));
import { Platform } from 'react-native';
import { readRecentSms } from '../smsReader';

beforeEach(() => { Platform.OS = 'android'; mockList.mockReset(); });

test('reads inbox since N days ago, newest first, capped at 2000, normalised', async () => {
  mockList.mockResolvedValue([{ address: 'VM-HDFCBK', body: 'Rs 500 debited', date: 1794763843750 }]);
  const now = Date.now();
  const list = await readRecentSms(90);
  const [minDate, maxCount] = mockList.mock.calls[0];
  expect(Math.abs(minDate - (now - 90 * 86400000))).toBeLessThan(5000);
  expect(maxCount).toBe(2000);
  expect(list).toEqual([{ address: 'VM-HDFCBK', body: 'Rs 500 debited', date: 1794763843750 }]);
});

test('a native failure rejects with a readable error', async () => {
  mockList.mockRejectedValue(new Error('Permission denial: READ_SMS'));
  await expect(readRecentSms(90)).rejects.toThrow('READ_SMS');
});

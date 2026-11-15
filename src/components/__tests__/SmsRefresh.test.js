jest.mock('../../services/smsScan', () => ({
  ...jest.requireActual('../../services/smsScan'),
  runSmsScan: jest.fn(),
  autoScanIfDue: jest.fn(async () => null),
}));
jest.mock('../../services/smsReader', () => ({ requestSmsPermission: jest.fn(async () => true), hasSmsPermission: jest.fn(), readRecentSms: jest.fn() }));
jest.mock('../../services/firebase', () => ({ auth: { currentUser: { uid: 'u1' } }, syncTransactions: jest.fn() }));
jest.mock('../../theme/ThemeContext', () => ({ useTheme: () => ({ colors: new Proxy({}, { get: () => '#000' }) }) }));
import React from 'react';
import { Platform, ToastAndroid } from 'react-native';
import { render, fireEvent, act } from '@testing-library/react-native';
import { SmsRefreshButton } from '../SmsRefresh';
import { runSmsScan } from '../../services/smsScan';

beforeEach(() => {
  jest.clearAllMocks();
  Platform.OS = 'android';
  jest.spyOn(ToastAndroid, 'show').mockImplementation(() => {});
});

afterAll(() => {
  Platform.OS = 'ios';
});

test('Home header refresh icon runs the scan in place and toasts the result', async () => {
  runSmsScan.mockResolvedValue({ added: 2, found: 5 });
  const onDone = jest.fn();
  const { getByLabelText } = await render(<SmsRefreshButton onDone={onDone} />);
  const btn = getByLabelText('Refresh from SMS');
  await act(async () => {
    fireEvent.press(btn);
  });
  expect(runSmsScan).toHaveBeenCalledWith('u1');
  expect(ToastAndroid.show).toHaveBeenCalledWith('Added 2 new transactions', ToastAndroid.SHORT);
  expect(onDone).toHaveBeenCalled();
});

test('hidden on iOS and web', async () => {
  for (const os of ['ios', 'web']) {
    Platform.OS = os;
    const { toJSON } = await render(<SmsRefreshButton onDone={() => {}} />);
    expect(toJSON()).toBeNull();
  }
});

jest.mock('../../services/smsScan', () => ({
  ...jest.requireActual('../../services/smsScan'),
  runSmsScan: jest.fn(),
  autoScanIfDue: jest.fn(async () => null),
}));
jest.mock('../../services/smsReader', () => ({ requestSmsPermission: jest.fn(async () => true), hasSmsPermission: jest.fn(), readRecentSms: jest.fn() }));
jest.mock('../../services/firebase', () => ({ auth: { currentUser: { uid: 'u1' } }, syncTransactions: jest.fn() }));
jest.mock('../../theme/ThemeContext', () => ({ useTheme: () => ({ colors: new Proxy({}, { get: () => '#000' }) }) }));
import React from 'react';
import { Platform, ToastAndroid, Pressable } from 'react-native';
import { create, act } from 'react-test-renderer';
import { SmsRefreshButton } from '../SmsRefresh';
import { runSmsScan } from '../../services/smsScan';

const icons = (r) => r.root.findAll((n) => typeof n.props.children === 'string' && n.props.children.startsWith('icon:')).map((n) => n.props.children);

beforeEach(() => { jest.clearAllMocks(); Platform.OS = 'android'; jest.spyOn(ToastAndroid, 'show').mockImplementation(() => {}); });
afterAll(() => { Platform.OS = 'ios'; });

test('Home header refresh icon runs the scan in place and toasts the result', async () => {
  runSmsScan.mockResolvedValue({ added: 2, found: 5 });
  const onDone = jest.fn();
  let r;
  await act(async () => { r = create(<SmsRefreshButton onDone={onDone} />); });
  expect(icons(r)).toContain('icon:refresh');
  await act(async () => { r.root.findByType(Pressable).props.onPress(); });
  expect(runSmsScan).toHaveBeenCalledWith('u1');
  expect(ToastAndroid.show).toHaveBeenCalledWith('Added 2 new transactions', ToastAndroid.SHORT);
  expect(onDone).toHaveBeenCalled();
});

test('hidden on iOS and web', async () => {
  for (const os of ['ios', 'web']) {
    Platform.OS = os;
    let r;
    await act(async () => { r = create(<SmsRefreshButton onDone={() => {}} />); });
    expect(r.toJSON()).toBeNull();
  }
});

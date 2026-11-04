jest.mock('@react-native-community/netinfo', () => ({ addEventListener: jest.fn(() => () => {}) }));
jest.mock('../firebase', () => ({ flushPendingWrites: jest.fn(async () => {}) }));
import React from 'react';
import { create, act } from 'react-test-renderer';
import { NetworkProvider } from '../networkMonitor';
import { flushPendingWrites } from '../firebase';

test('I8 the offline queue flushes on app start', async () => {
  await act(async () => { create(<NetworkProvider>{null}</NetworkProvider>); });
  expect(flushPendingWrites).toHaveBeenCalled();
});

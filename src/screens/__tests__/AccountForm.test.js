jest.mock('../../services/accounts', () => ({ saveAccount: jest.fn(async (a) => ({ id: 'new', ...a })) }));
jest.mock('../../theme/ThemeContext', () => ({ useTheme: () => ({ colors: new Proxy({}, { get: () => '#000' }), isDarkMode: false }) }));
import React from 'react';
import { render, fireEvent, act } from '@testing-library/react-native';
import AccountFormScreen from '../AccountFormScreen';
import { saveAccount } from '../../services/accounts';

const nav = () => ({ goBack: jest.fn(), navigate: jest.fn() });

test('groups the form into Type, Details and Balance with one primary Save', async () => {
  const { getByText } = await render(<AccountFormScreen route={{ params: {} }} navigation={nav()} />);
  expect(getByText('Type')).toBeTruthy();
  expect(getByText('Details')).toBeTruthy();
  expect(getByText('Balance')).toBeTruthy();
  expect(getByText('Save')).toBeTruthy();
});

test('pre-fills from a detected account and saves numbers', async () => {
  const navigation = nav();
  const { getByPlaceholderText, getByText } = await render(
    <AccountFormScreen route={{ params: { prefill: { kind: 'bank', name: 'HDFC', last4: '1234' } } }} navigation={navigation} />
  );
  expect(getByPlaceholderText('Last 4 digits').props.value).toBe('1234');
  await act(async () => {
    fireEvent.changeText(getByPlaceholderText('0'), '12,345.50');
  });
  await act(async () => {
    fireEvent.press(getByText('Save'));
  });
  expect(saveAccount).toHaveBeenCalledWith(expect.objectContaining({ kind: 'bank', name: 'HDFC', last4: '1234', openingBalance: 12345.5 }));
  expect(navigation.goBack).toHaveBeenCalled();
});

test('requires a name', async () => {
  saveAccount.mockClear();
  const { getByText, findByText } = await render(<AccountFormScreen route={{ params: {} }} navigation={nav()} />);
  const saveBtn = getByText('Save');
  await act(async () => {
    fireEvent.press(saveBtn);
  });
  expect(saveAccount).not.toHaveBeenCalled();
  expect(await findByText(/Enter a name/)).toBeTruthy();
});

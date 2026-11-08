jest.mock('../../services/accounts', () => ({ saveAccount: jest.fn(async (a) => ({ id: 'new', ...a })) }));
jest.mock('../../theme/ThemeContext', () => ({ useTheme: () => ({ colors: new Proxy({}, { get: () => '#000' }), isDarkMode: false }) }));
import React from 'react';
import { create, act } from 'react-test-renderer';
import { Text, TextInput } from 'react-native';
import AccountFormScreen from '../AccountFormScreen';
import { saveAccount } from '../../services/accounts';

const nav = () => ({ goBack: jest.fn(), navigate: jest.fn() });
const press = (r, label) => {
  const t = r.root.findAllByType(Text).find((x) => [].concat(x.props.children).join('') === label);
  let n = t; while (n && !n.props.onPress) n = n.parent;
  return act(async () => { await n.props.onPress(); });
};
const input = (r, placeholder) => r.root.findAllByType(TextInput).find((i) => i.props.placeholder === placeholder);

test('groups the form into Type, Details and Balance with one primary Save', async () => {
  let r;
  await act(async () => { r = create(<AccountFormScreen route={{ params: {} }} navigation={nav()} />); });
  const texts = r.root.findAllByType(Text).map((t) => [].concat(t.props.children).join(''));
  expect(texts).toEqual(expect.arrayContaining(['Type', 'Details', 'Balance', 'Save']));
});

test('pre-fills from a detected account and saves numbers', async () => {
  const navigation = nav();
  let r;
  await act(async () => { r = create(<AccountFormScreen route={{ params: { prefill: { kind: 'bank', name: 'HDFC', last4: '1234' } } }} navigation={navigation} />); });
  expect(input(r, 'Last 4 digits').props.value).toBe('1234');
  await act(async () => { input(r, '0').props.onChangeText('12,345.50'); });
  await press(r, 'Save');
  expect(saveAccount).toHaveBeenCalledWith(expect.objectContaining({ kind: 'bank', name: 'HDFC', last4: '1234', openingBalance: 12345.5 }));
  expect(navigation.goBack).toHaveBeenCalled();
});

test('requires a name', async () => {
  saveAccount.mockClear();
  let r;
  await act(async () => { r = create(<AccountFormScreen route={{ params: {} }} navigation={nav()} />); });
  await press(r, 'Save');
  expect(saveAccount).not.toHaveBeenCalled();
  expect(r.root.findAllByType(Text).some((t) => /Enter a name/.test([].concat(t.props.children).join('')))).toBe(true);
});

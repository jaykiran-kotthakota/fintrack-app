jest.mock('../../services/investments', () => ({
  listInvestments: jest.fn(),
  saveInvestment: jest.fn(async (i) => ({ id: 'new', ...i })),
  deleteInvestment: jest.fn(async () => {}),
  updateInvestmentValue: jest.fn(async (id, f) => ({ id, ...f })),
}));
jest.mock('../../theme/ThemeContext', () => ({ useTheme: () => ({ colors: require('../../theme/colors').lightColors, isDarkMode: false }) }));
import React from 'react';
import { render, fireEvent, act } from '@testing-library/react-native';
import InvestmentFormScreen from '../InvestmentFormScreen';
import InvestmentDetailsScreen from '../InvestmentDetailsScreen';
import { DialogProvider } from '../../components/Dialog';
import { listInvestments, saveInvestment, updateInvestmentValue } from '../../services/investments';

const focusListeners = [];
const nav = () => ({
  goBack: jest.fn(),
  navigate: jest.fn(),
  addListener: (ev, cb) => { if (ev === 'focus') focusListeners.push(cb); return () => {}; },
});
beforeEach(() => { jest.clearAllMocks(); focusListeners.length = 0; });

const mountForm = (params = {}, navigation = nav()) =>
  render(<DialogProvider><InvestmentFormScreen route={{ params }} navigation={navigation} /></DialogProvider>);

describe('InvestmentForm', () => {
  test('picking Stocks shows only stock fields grouped in cards', async () => {
    const { getByText, queryByText } = await mountForm();
    ['Stocks', 'Mutual funds & SIPs', 'Fixed deposits', 'Recurring deposits', 'Gold', 'PPF / EPF / NPS', 'Other'].forEach((l) => expect(getByText(l)).toBeTruthy());
    await act(async () => { fireEvent.press(getByText('Stocks')); });
    expect(getByText('Quantity')).toBeTruthy();
    expect(getByText('Average price')).toBeTruthy();
    expect(getByText('Current price (optional)')).toBeTruthy();
    expect(getByText('What')).toBeTruthy();
    expect(getByText('Amount')).toBeTruthy();
    expect(queryByText('Interest rate')).toBeNull();
  });

  test('an empty quantity shows an inline error and does not save', async () => {
    const { getByText, getByPlaceholderText, findByText } = await mountForm();
    await act(async () => { fireEvent.press(getByText('Stocks')); });
    await act(async () => { fireEvent.changeText(getByPlaceholderText('e.g. Infosys'), 'Infosys'); });
    await act(async () => { fireEvent.press(getByText('Save')); });
    expect(await findByText('Enter how many shares you hold')).toBeTruthy();
    expect(saveInvestment).not.toHaveBeenCalled();
  });

  test('valid stock input saves with type stock', async () => {
    const navigation = nav();
    const { getByText, getByPlaceholderText } = await mountForm({}, navigation);
    await act(async () => { fireEvent.press(getByText('Stocks')); });
    await act(async () => {
      fireEvent.changeText(getByPlaceholderText('e.g. Infosys'), 'Infosys');
      fireEvent.changeText(getByPlaceholderText('Number of shares'), '10');
      fireEvent.changeText(getByPlaceholderText('Price per share'), '1,500');
    });
    await act(async () => { fireEvent.press(getByText('Save')); });
    expect(saveInvestment).toHaveBeenCalledWith(expect.objectContaining({ type: 'stock', name: 'Infosys', qty: 10, avgPrice: 1500 }));
    expect(navigation.goBack).toHaveBeenCalled();
  });

  test('Save & add another accepts invested amount directly and keeps stock form open', async () => {
    const navigation = nav();
    const { getByText, getByPlaceholderText, findByText } = await mountForm({ type: 'stock' }, navigation);
    await act(async () => {
      fireEvent.changeText(getByPlaceholderText('e.g. Infosys'), 'TCS');
      fireEvent.changeText(getByPlaceholderText('Number of shares'), '5');
      fireEvent.changeText(getByPlaceholderText('Total invested amount'), '18000');
      fireEvent.changeText(getByPlaceholderText("Today's price per share"), '4000');
    });
    await act(async () => { fireEvent.press(getByText('Save & add another')); });
    expect(saveInvestment).toHaveBeenCalledWith(expect.objectContaining({
      type: 'stock',
      name: 'TCS',
      qty: 5,
      invested: 18000,
      currentPrice: 4000,
    }));
    expect(navigation.goBack).not.toHaveBeenCalled();
    expect(await findByText(/TCS saved/)).toBeTruthy();
    expect(getByPlaceholderText('e.g. Infosys').props.value).toBe('');
  });
});

describe('InvestmentDetails', () => {
  test('"Update value" saves through updateInvestmentValue and shows share details', async () => {
    listInvestments.mockResolvedValue([
      { id: 'i1', type: 'stock', name: 'Infosys', qty: 10, avgPrice: 1500, currentPrice: 1600, valueUpdatedAt: new Date(Date.now() - 3 * 86400000).toISOString() },
      { id: 'g', type: 'gold', name: 'Coins', grams: 1, buyPricePerGram: 1 },
    ]);
    const navigation = nav();
    const r = await render(<DialogProvider><InvestmentDetailsScreen route={{ params: { type: 'stock' } }} navigation={navigation} /></DialogProvider>);
    await act(async () => { for (const fn of focusListeners) await fn(); });
    expect(await r.findByText('Infosys')).toBeTruthy();
    expect(r.queryByText('Coins')).toBeNull();
    expect(r.getByText(/10 stocks · Avg/)).toBeTruthy();
    expect(r.getByText(/Present/)).toBeTruthy();
    expect(r.getByText(/Value updated 3 days ago/)).toBeTruthy();
    await act(async () => { fireEvent.press(r.getByText('Update value')); });
    await act(async () => { fireEvent.changeText(r.getByPlaceholderText('Current price per share'), '1650'); });
    await act(async () => { fireEvent.press(r.getByText('Save value')); });
    expect(updateInvestmentValue).toHaveBeenCalledWith('i1', { currentPrice: 1650 });
  });

  test('FD shows maturity and a Matured badge', async () => {
    listInvestments.mockResolvedValue([{ id: 'f', type: 'fd', name: 'SBI FD', principal: 100000, ratePct: 7, startDate: '2020-01-01', tenureMonths: 12 }]);
    const r = await render(<DialogProvider><InvestmentDetailsScreen route={{ params: { type: 'fd' } }} navigation={nav()} /></DialogProvider>);
    await act(async () => { for (const fn of focusListeners) await fn(); });
    expect(await r.findByText('Matured')).toBeTruthy();
    expect(r.getByText(/Matures|Matured on/)).toBeTruthy();
  });
});

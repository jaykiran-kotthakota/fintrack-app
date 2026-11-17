import AsyncStorage from '@react-native-async-storage/async-storage';
import { getStateFromPath } from '@react-navigation/native';
import { linking, trackWidgetUser } from '../linking';
import { WIDGET_UID_KEY } from '../data';

jest.mock('../refresh', () => ({ refreshWidgets: jest.fn(async () => {}) }));
const { refreshWidgets } = require('../refresh');

const leaf = (path) => {
  let s = getStateFromPath(path, linking.config);
  let r = s.routes[s.routes.length - 1];
  while (r.state) r = r.state.routes[r.state.routes.length - 1];
  return r;
};

describe('linking', () => {
  it('accepts the fintrack scheme', () => expect(linking.prefixes).toContain('fintrack://'));
  it('add opens AddTransaction', () => expect(leaf('add').name).toBe('AddTransaction'));
  it('tx/<id> opens TransactionDetails with the id', () => expect(leaf('tx/abc_1')).toMatchObject({ name: 'TransactionDetails', params: { id: 'abc_1' } }));
  it('money opens the Money tab', () => expect(leaf('money').name).toBe('Money'));
  it('activity opens the Transactions tab', () => expect(leaf('activity').name).toBe('Transactions'));
});

describe('trackWidgetUser', () => {
  beforeEach(() => AsyncStorage.clear());
  it('stores the uid and refreshes widgets', async () => {
    await trackWidgetUser('u1');
    expect(await AsyncStorage.getItem(WIDGET_UID_KEY)).toBe('u1');
    expect(refreshWidgets).toHaveBeenCalled();
  });
  it('clears the uid when signed out', async () => {
    await trackWidgetUser('u1');
    await trackWidgetUser(null);
    expect(await AsyncStorage.getItem(WIDGET_UID_KEY)).toBeNull();
  });
});

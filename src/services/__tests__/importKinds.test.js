jest.mock('@react-native-ml-kit/text-recognition', () => ({ recognize: jest.fn() }));
import { availableImportKinds } from '../importer';

test('I15 on web no PDF, Sheet or Screenshot import rows are offered', () => {
  expect(availableImportKinds('web')).toEqual([]);
});
test('I15 on Android all three import kinds are offered', () => {
  expect(availableImportKinds('android')).toEqual(['sheet', 'pdf', 'screenshot']);
});

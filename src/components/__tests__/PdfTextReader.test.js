jest.mock('react-native-webview', () => ({ WebView: () => null }));
import { PDF_HTML } from '../PdfTextReader';

test('M21 pdf.js runs with eval disabled (CVE-2024-4367)', () => {
  expect(PDF_HTML).toMatch(/getDocument\(\{[^}]*isEvalSupported: false/);
});
test('M21 pdf.js is a patched version (>= 4.2.67)', () => {
  const v = PDF_HTML.match(/pdf\.js\/(\d+)\.(\d+)\.(\d+)/).slice(1).map(Number);
  expect(v[0] > 4 || (v[0] === 4 && v[1] >= 2)).toBe(true);
});

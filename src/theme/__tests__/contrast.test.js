import { lightColors, darkColors } from '../colors';

const lum = (hex) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

test.each([['light', lightColors], ['dark', darkColors]])('%s textMuted reaches 4.5:1 on bg and surface', (_, c) => {
  expect(ratio(c.textMuted, c.bg)).toBeGreaterThanOrEqual(4.5);
  expect(ratio(c.textMuted, c.surface)).toBeGreaterThanOrEqual(4.5);
});
test('spec values', () => {
  expect(lightColors.textMuted).toBe('#5F5A51');
  expect(darkColors.textMuted).toBe('#B0AB9F');
});

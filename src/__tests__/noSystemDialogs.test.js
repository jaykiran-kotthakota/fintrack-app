// Suite spec §8: no system dialogs anywhere in src/ or App.js; use useDialog instead.
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..', '..');
const files = [];
(function walk(dir) {
  fs.readdirSync(dir, { withFileTypes: true }).forEach((e) => {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) { if (e.name !== '__tests__') walk(p); } else if (/\.js$/.test(e.name)) files.push(p);
  });
})(path.join(root, 'src'));
files.push(path.join(root, 'App.js'));

test('no Alert.alert, window.confirm or window.alert in app code', () => {
  const offenders = files.filter((f) => /Alert\.alert\(|window\.confirm\(|window\.alert\(|\balert\(/.test(fs.readFileSync(f, 'utf8')));
  expect(offenders.map((f) => path.relative(root, f))).toEqual([]);
});

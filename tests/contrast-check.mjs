// WCAG 2.x contrast ratios from the CSS variables in index.html (light, dark, high contrast).
//   node tests/contrast-check.mjs            prints a markdown table (this is what docs/contrast-check.md holds)
// Exits with code 1 if any pair is below AA. Not part of `node --test`, but tests/contrast.test.js runs the same check.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const css = readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'index.html'), 'utf8');
function block(start) {
  const i = css.indexOf(start); if (i < 0) throw new Error('missing ' + start);
  const j = css.indexOf('}', i); const vars = {};
  for (const m of css.slice(i, j).matchAll(/(--[\w-]+):\s*(#[0-9A-Fa-f]{3,6})/g)) vars[m[1]] = m[2];
  return vars;
}
const light = block(':root{');
const dark = Object.assign({}, light, block(':root[data-theme="dark"]{'));
const high = Object.assign({}, dark, block('html:root[data-contrast="high"]{'));
const lum = (hex) => { let h = hex.replace('#', ''); if (h.length === 3) h = h.split('').map((c) => c + c).join(''); const c = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((v) => v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
const rows = [];
function check(theme, V, label, fg, bg, need) {
  const r = ratio(V[fg], V[bg]);
  rows.push([theme, label, fg + ' ' + V[fg], bg + ' ' + V[bg], r.toFixed(2) + ':1', need + ':1', r >= need ? 'pass' : 'FAIL']);
}
for (const [theme, V] of [['light', light], ['dark', dark], ['high contrast', high]]) {
  check(theme, V, 'text on the new default notice (calm blue)', '--ink', '--accent-soft', 4.5);
  check(theme, V, 'notice left border vs notice background (non-text)', '--accent', '--accent-soft', 3);
  check(theme, V, 'notice left border vs page background (non-text)', '--accent', '--bg', 3);
  check(theme, V, 'text on the old yellow notice (for comparison)', '--ink', '--gold-soft', 4.5);
  check(theme, V, 'text on yellow-tinted "Gather if you can" tag', '--ink', '--warn-soft', 4.5);
  check(theme, V, 'text on gold (countdown middle state, skip link)', '--on-gold', '--gold', 4.5);
  check(theme, V, 'gold nav underline / focus outline on navy (non-text)', '--gold', '--navy', 3);
  check(theme, V, 'focus outline on page background (non-text)', '--focus', '--bg', 3);
  check(theme, V, 'focus outline on the new notice (non-text)', '--focus', '--accent-soft', 3);
}
console.log('| Theme | Pair | Foreground | Background | Ratio | Needs (AA) | Result |');
console.log('| --- | --- | --- | --- | --- | --- | --- |');
rows.forEach((r) => console.log('| ' + r.join(' | ') + ' |'));
if (rows.some((r) => r[6] !== 'pass')) process.exitCode = 1;

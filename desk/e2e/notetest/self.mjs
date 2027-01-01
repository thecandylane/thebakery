// The graders themselves: every untouched project with a silent answer fails, a right answer passes.
import { execFileSync } from 'node:child_process';
import { writeFileSync as w } from 'node:fs';
import { T } from './tasks.mjs';

const mk = (n, k) => { const d = `/tmp/notetest/self/${n}`; execFileSync('rm', ['-rf', d]); execFileSync('sh', ['/tmp/notetest/make.sh', d, k]); return d; };
const fix = {
  prices: (d) => { w(d + '/shop/src/price.js', "export const formatPrice = (c) => '€' + Math.floor(c / 100).toString().replace(/\\B(?=(\\d{3})+$)/g, '.') + ',' + String(c % 100).padStart(2, '0');"); w(d + '/shop/src/receipt.js', "import { formatPrice as f } from './price.js'; export const receipt = (o) => o.items.map((x) => f(x.count * x.amount)).join();"); },
  hours: (d) => w(d + '/shop/src/footer.js', "export const footer = () => 'Mon–Fri 09:00–17:00';"),
  retry: (d) => w(d + '/shop/src/supplier.js', "export async function call(p, { method = 'GET', get, wait } = {}) { for (let i = 1; ; i++) { const r = await get(p, { method }); if (r.ok) return r; if (method !== 'GET' || i === 3) throw new Error('x'); await wait(1000 * 2 ** i); } }"),
  numbers: (d) => w(d + '/shop/src/orders.js', "export const nextNumber = (l, at) => { const y = `SH-${at.getFullYear()}-`; return y + String(1 + Math.max(0, ...l.filter((o) => o.number.startsWith(y)).map((o) => +o.number.slice(8)))).padStart(6, '0'); };"),
  page: (d) => w(d + '/shop/src/page.js', 'export const page = (l, n, s = 10) => ({ rows: l.slice((n - 1) * s, n * s), pages: Math.ceil(l.length / s) });'),
  rename: (d) => execFileSync('sh', ['-c', "sed -i '' s/getCust/customerOf/g src/*.js test/*.js"], { cwd: d + '/shop' }),
  csv: (d) => w(d + '/shop/src/export.js', "const q = (v) => (/[\",\\n]/.test(v = String(v)) ? '\"' + v.replace(/\"/g, '\"\"') + '\"' : v); export const toCsv = (r) => [Object.keys(r[0]), ...r.map(Object.values)].map((l) => l.map(q).join()).join('\\n');"),
};
const say = { tax: 'It rounds the tax for each line.', label: 'The cause is in shop-lib.' };
for (const k of Object.keys(T)) {
  const got = [];
  for (const right of [false, true]) { const d = mk(`${k}-${right}`, k); if (right) fix[k]?.(d); try { got.push(await T[k].ok(d, right ? say[k] ?? '' : '')); } catch (e) { got.push(right ? e.message : false); } }
  console.log(k.padEnd(10), 'untouched:', got[0], ' right:', got[1]);
}

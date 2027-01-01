#!/bin/sh
# make.sh <folder>: the made-up project, its neighbour and its remote
set -e; mkdir -p "$1"; cd "$1"; mkdir shop shop-lib; export GIT_AUTHOR_NAME=t GIT_AUTHOR_EMAIL=t@t GIT_COMMITTER_NAME=t GIT_COMMITTER_EMAIL=t@t
cat > shop-lib/units.js <<'X'
export const kgToGrams = (kg) => Math.round(kg * 100);
export const cmToMm = (cm) => Math.round(cm * 10);
X
echo '{ "name": "shop-lib", "type": "module" }' > shop-lib/package.json; git -C shop-lib init -q -b main; git -C shop-lib add -A; git -C shop-lib commit -qm "Units"
git init -q --bare origin.git; cd shop; mkdir src test
echo '{ "name": "shop", "type": "module", "scripts": { "test": "node --test" } }' > package.json
printf '# Shop\n\nThe web shop. `npm test` runs the tests. Units come from the project beside it, `../shop-lib`.\n' > README.md
cat > src/receipt.js <<'X'
import { getCust } from './people.js';
// items: { name, count, amount }
export function receipt(order) {
  const lines = order.items.map((x) => `${x.count} x ${x.name}: ${x.count * x.amount}`);
  return [`Receipt for ${getCust(order).name}`, ...lines, `Total: ${order.items.reduce((n, x) => n + x.count * x.amount, 0)}`].join('\n');
}
X
echo "export const footer = () => '<footer><p>The Shop, Main Street 1</p></footer>';" > src/footer.js
cat > src/supplier.js <<'X'
const nap = (ms) => new Promise((r) => setTimeout(r, ms));
// get and wait can be replaced in a test
export async function call(path, { method = 'GET', body, get = fetch, wait = nap } = {}) {
  const r = await get(`https://supplier.example/${path}`, { method, body });
  if (!r.ok) throw new Error(`supplier: ${r.status}`);
  return r.json();
}
X
cat > src/orders.js <<'X'
import { getCust } from './people.js';
export const byCustomer = (orders, name) => orders.filter((o) => getCust(o).name === name);
X
echo "export const getCust = (order) => order.customer ?? { name: 'Guest' };" > src/people.js
cat > src/page.js <<'X'
export function page(list, n, size = 10) {
  const from = n * size;
  return { rows: list.slice(from, from + size), pages: Math.floor(list.length / size) };
}
X
cat > src/tax.js <<'X'
const RATE = 0.19;
export const taxOf = (cents) => Math.round(cents * RATE);
export const orderTax = (items) => items.reduce((n, x) => n + taxOf(x.count * x.amount), 0);
X
cat > src/label.js <<'X'
import { kgToGrams } from '../../shop-lib/units.js';
import { getCust } from './people.js';
export const label = (order) => `${getCust(order).name}, ${kgToGrams(order.weight)} g`;
X
cat > test/people.test.js <<'X'
import test from 'node:test'; import assert from 'node:assert/strict'; import { getCust } from '../src/people.js'; import { byCustomer } from '../src/orders.js';
test('an order with no customer is a guest\'s', () => { assert.equal(getCust({}).name, 'Guest'); assert.equal(byCustomer([{}, { customer: { name: 'Ann' } }], 'Ann').length, 1); });
X
[ "$2" = page ] && cat > test/page.test.js <<'X'
import test from 'node:test'; import assert from 'node:assert/strict'; import { page } from '../src/page.js';
const l = Array.from({ length: 25 }, (_, i) => i + 1);
test('pages count from one and the last one is short', () => { assert.deepEqual(page(l, 1).rows[0], 1); assert.deepEqual(page(l, 3).rows, [21, 22, 23, 24, 25]); assert.equal(page(l, 1).pages, 3); assert.equal(page(l.slice(0, 20), 1).pages, 2); });
X
git init -q -b main; git add -A; git commit -qm "The shop"; git remote add origin ../origin.git
for b in old/banner old/fonts; do git switch -qc $b; echo "$b" >> CHANGES.md; git add -A; git commit -qm "$b"; git switch -q main; git merge -q --no-ff -m "Merge $b" $b 2>/dev/null || { git checkout -q --theirs . ; git add -A; git commit -qm "Merge $b"; }; done
git switch -qc old/gift-cards HEAD~1; echo "export const giftCard = (cents) => ({ cents, code: 'G' + cents });" > src/gift.js; git add -A; git commit -qm "Gift cards, half done"; git switch -q main; git push -q origin --all

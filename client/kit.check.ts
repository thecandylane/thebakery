// The kit's parts look the same everywhere: only kit.css draws them, only kit.ts makes a toggle bar or a filter bar. Another place says where a part stands and how wide it is, nothing more.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';

const HERE = new URL('./', import.meta.url), read = (f: string) => readFileSync(new URL(f, HERE), 'utf8');
const files = ['', 'windows/'].flatMap((d) => readdirSync(new URL(d || '.', HERE)).filter((f) => /\.(css|html|ts)$/.test(f) && !/\.check\.ts$/.test(f)).map((f) => d + f)).filter((f) => !/(^|\/)kit\./.test(f));
const PART = /\.(k-[a-z]+|cb-i)(?![\w-])/, LOOK = /(?:^|[;{\s])((?:border|background|font)(?:-[a-z-]+)?|box-shadow)\s*:/;
// file, what the selector holds -> why it may
const MAY: [string, string, string][] = [
  ['agent-pane.css', '.cb-i.rec', 'the microphone while it listens is red and blinks'],
];

// Every rule of a style text, with the selector it stands under. A rule inside @media or @container counts too.
const rules = (css: string) => [...css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => [m[1]!.trim(), m[2]!] as const);
// The last thing a selector names is what it draws: `.k-seg .mark` draws a mark, `.pane .k-btn:hover` a button.
const draws = (sel: string) => sel.split(/,(?![^(]*\))/).some((s) => PART.test(s.trim().split(/\s*[>+~]\s*|\s+(?![^(]*\))/).at(-1)!.replace(/:(not|has)\([^)]*\)/g, '')));
const bent = (css: string) => rules(css).filter(([sel, body]) => draws(sel) && LOOK.test(body)).map(([sel, body]) => `${sel} { ${LOOK.exec(body)![1]} }`);

test('the check sees a bent part, and leaves the rest alone', () => {
  assert.equal(bent('.pane .k-btn:hover { color: red; border: 0 }').length, 1);
  assert.equal(bent('@media (min-width: 1px) { .a, .b > .cb-i.sm { font-size: 9px } }').length, 1);
  assert.equal(bent('.x:is(.k-sel, .y) { background-color: red }').length, 1);
  assert.deepEqual(bent('.pane .k-btn { flex: 1; min-height: 44px } .k-seg .mark { background: red } .row:has(.k-btn) { border: 0 } .k-btn + .z { font: 1px x }'), []);
});

test('no page bends a part of the kit', () => {
  const bad: string[] = [], used = new Set<string>();
  for (const f of files) for (const b of bent(read(f))) {
    const ok = MAY.find(([file, sel]) => file === f && b.includes(sel));
    if (ok) used.add(ok[1]); else bad.push(`${f}: ${b}`);
  }
  assert.deepEqual(bad, [], 'say it in kit.css, for every place');
  assert.deepEqual(MAY.map(([, sel]) => sel).filter((s) => !used.has(s)), [], 'an exception nobody needs any more');
});

test('a toggle bar and a filter bar come from kit.ts', () => {
  assert.deepEqual(files.filter((f) => /class(?:Name)?\s*[:=]\s*[`'"][^`'"]*\bk-(?:seg|fb)\b/.test(read(f))), [], 'toggleBar or filterBar (kit.ts) makes it');
});

test('kit.html shows every part', () => {
  const page = read('windows/kit.html');
  for (const k of ['k-seg', 'k-fb', 'k-chip', 'k-sel', 'k-menu', 'k-mi', 'k-tip', 'k-btn', 'cb-i', 'k-sw', 'k-tabs', 'k-find', 'k-page', 'k-bar', 'k-pick', 'k-tick', 'k-btn main']) assert.ok(page.includes(k), k);
});

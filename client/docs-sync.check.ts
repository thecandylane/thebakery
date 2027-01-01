// node --test client/docs-sync.check.ts: windows, an agent and a bad line on one document of the real store of the desk. Nobody loses a word.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { createContext, runInContext } from 'node:vm';
import { docsIn } from '../desk/docs.ts';
import { clean, text } from './docs-core.ts';
import type { Op } from './docs-core.ts';
import { laid, marked, rescue, sync } from './docs-sync.ts';
import type { Answer, Change, DeltaKind, Draft } from './docs-sync.ts';

// Quill's own Delta, out of the file the page loads. It asks for a page while it is read: any will do.
const any: any = new Proxy(function () { /* stands for all */ }, { get: (_, k) => (k === Symbol.toPrimitive ? () => '' : k === 'prototype' ? {} : any), apply: () => any, construct: () => any });
const box: any = createContext({ document: any, navigator: { userAgent: '', platform: '' }, Node: class {}, HTMLElement: class {}, Text: class {}, setTimeout, clearTimeout, console }); box.window = box.self = box.globalThis = box;
runInContext(readFileSync(new URL('vendor/quill/quill.js', import.meta.url), 'utf8'), box);
const Delta = box.Quill.import('delta') as DeltaKind;

const DIR = mkdtempSync(join(tmpdir(), 'docs-sync-')); after(() => rmSync(DIR, { recursive: true, force: true }));
const store = docsIn(DIR), give = (d: any) => JSON.parse(JSON.stringify(d));
let bad = 0;   // how often the line fails: before the desk heard it, or after
const call = async (b: any): Promise<Answer> => {
  await new Promise((r) => setTimeout(r, Math.random() * 2));
  if (Math.random() < bad) return { ok: false, error: 'x', away: true };
  try { const r = await store.save(give(b)); if (Math.random() < bad) return { ok: false, error: 'x', away: true }; return { ok: true, data: r.stale || r.done ? { ...r, doc: { ...give(r.doc), since: store.since(r.doc, b.rev) } } : { rev: r.doc.rev } }; } catch (e) { return { ok: false, error: (e as Error).message }; }
};
function win(id: string, from: Draft) {
  let doc: Change = new Delta(from.now), draft: Draft | null = null;
  const s = sync({ Delta, id, from, contents: () => doc.ops as Op[], apply: (c) => { doc = doc.compose(c); }, call, store: (d) => { draft = d && give(d); }, said: () => { /* not looked at */ }, came: () => { /* not looked at */ } });
  const did = (c: Change) => { doc = doc.compose(c); s.typed(c); };
  return { s, ops: () => clean(doc.ops), draft: () => draft, type: (at: number, w: string) => did(new Delta([...(at ? [{ retain: at }] : []), { insert: w }])), bold: (at: number, n: number) => did(new Delta([...(at ? [{ retain: at }] : []), { retain: n, attributes: { bold: true } }])) };
}
const told = async (id: string, rev: number) => { const d = await store.one(id); return { ...give(d), since: store.since(d, rev) }; };
const open = async (id: string) => { const d = await store.one(id); return win(id, { win: randomUUID(), n: 0, rev: d.rev, base: give(d.delta), now: give(d.delta) }); };

test('two windows at once: both keep what was typed, and look the same after', async () => {
  const { id } = await store.make({ delta: [{ insert: 'The cat sat.\n' }] }), a = await open(id), b = await open(id);
  a.type(4, 'black '); b.type(11, ' down'); b.bold(0, 3);
  assert.ok(await a.s.save()); assert.ok(await b.s.save()); a.s.take(await told(id, a.s.rev));
  assert.equal(text(b.ops()), 'The black cat sat down.'); assert.deepEqual(a.ops(), b.ops()); assert.deepEqual((await store.one(id)).delta, b.ops()); a.s.stop(); b.s.stop();
});

test('an answer that got lost: the change is there once', async () => {
  const { id } = await store.make({ delta: [{ insert: 'x\n' }] }), a = await open(id); a.type(1, 'yz');
  const now = (await store.one(id)).rev; bad = 0; let lost = true;
  const s = win(id, { win: 'w', n: 1, rev: now, base: [{ insert: 'x\n' }], now: [{ insert: 'xyz\n' }], flight: { doc: [{ insert: 'xyz\n' }], change: [{ retain: 1 }, { insert: 'yz' }], key: 'w.1' } });
  if (lost) { await store.save({ id, rev: now, key: 'w.1', delta: [{ insert: 'xyz\n' }] }); lost = false; }
  const other = await store.one(id); await store.save({ id, rev: other.rev, delta: [{ insert: 'A xyz\n' }] }, 'Baker');
  assert.ok(await s.s.save()); assert.equal(text(s.ops()), 'A xyz'); assert.equal(text((await store.one(id)).delta), 'A xyz'); s.s.stop(); a.s.stop();
});

test('a window that went down: what it left is saved by the next one', async () => {
  const { id } = await store.make({ delta: [{ insert: 'one two\n' }] }), a = await open(id); a.type(7, ' three'); a.s.put(); a.s.stop();
  await store.save({ id, rev: 1, delta: [{ insert: 'zero one two\n' }] }); let left: Draft | null = a.draft(); assert.ok(left);
  assert.ok(await rescue(Delta, id, left, call, (d) => { left = d; })); assert.equal(left, null); assert.equal(text((await store.one(id)).delta), 'zero one two three');
});

test('a refused save keeps the words, and what goes with a save goes with the next', async () => {
  const { id } = await store.make({ delta: [{ insert: 'a\n' }] }), sent: any[] = []; let no = true, doc: Op[] = [{ insert: 'ab\n' }], draft: Draft | null = null;
  const s = sync({ Delta, id, from: { win: 'w', n: 0, rev: 1, base: [{ insert: 'a\n' }], now: doc }, contents: () => doc, apply: () => { /* none */ }, call: async (b) => { sent.push(b); return no ? { ok: false, error: 'too long' } : { ok: true, data: { rev: 2 } }; }, store: (d) => { draft = d; }, said: () => { /* none */ }, came: () => { /* none */ } });
  assert.equal(await s.save({ keep: true }), false); assert.equal((draft as Draft | null)?.extra?.keep, true); doc = [{ insert: 'abc\n' }]; no = false; assert.equal(await s.save(), true);
  assert.deepEqual(sent.map((b) => [b.keep, b.delta[0].insert]), [[true, 'ab\n'], [true, 'abc\n']]); assert.notEqual(sent[0].key, sent[1].key); assert.equal(draft, null); s.stop();
});

test('three windows and an agent, 40 times 60 changes, one in five answers lost: every word is there once, and all look the same', async () => {
  for (let round = 0; round < 40; round++) {
    bad = 0.2; const { id } = await store.make({ delta: [{ insert: 'start\nend\n' }] }), wins = [await open(id), await open(id), await open(id)], all: string[] = []; let n = 0;
    for (let i = 0; i < 60; i++) {
      const w = String.fromCharCode(0x4e00 + n, 0x5e00 + n, 0x6e00 + n++), k = Math.floor(Math.random() * 5); all.push(w);
      if (k < 3) { const x = wins[k]!, long = text(x.ops()).length, spots = [0, ...[...text(x.ops())].flatMap((c, j) => (c >= '\u6e00' || c === '\n' ? [j + 1] : []))].filter((j) => j <= long); x.type(spots[Math.floor(Math.random() * spots.length)]!, w); if (Math.random() < 0.4) void x.s.save(); }
      else if (k === 3) { for (;;) { const d = await store.one(id); if (!(await store.save({ id, rev: d.rev, change: i % 2 ? [{ insert: w }] : undefined, delta: [{ insert: w }, ...give(d.delta)] }, 'Baker')).stale) break; } }
      else { all.pop(); const x = wins[Math.floor(Math.random() * 3)]!; x.s.take(await told(id, x.s.rev)); }
    }
    bad = 0; for (let t = 0; t < 2; t++) for (const x of wins) { assert.ok(await x.s.save()); x.s.take(await told(id, x.s.rev)); } for (const x of wins) x.s.take(await told(id, x.s.rev));
    const end = await store.one(id), s = text(end.delta); for (const w of all) assert.equal(s.split(w).length, 2, `${s.split(w).length - 1} times ${w} in ${s}; by ${all.indexOf(w)} of ${all.length}; ${JSON.stringify(wins.map((x) => text(x.ops()).split(w).length - 1))}`);
    for (const x of wins) { assert.deepEqual(x.ops(), end.delta); assert.equal(x.draft(), null); x.s.stop(); }
  }
});

test('a change of an agent is laid over what the owner did since, and shown before it is taken', () => {
  const t = (s: string): Op[] => [{ insert: s }], now = t('Buy white flour today\nCall Sam\n'), c = laid(Delta, t('Buy flour\nCall Sam\n'), t('Buy flour and oats\nCall Sam at nine\n'), now);
  const got = text(clean(give(new Delta(now).compose(c).ops))); for (const w of ['white', 'today', 'and oats', 'at nine']) assert.ok(got.includes(w), got); assert.equal(got.split('\n').length, 2);
  const seen = marked(Delta, now, c); assert.deepEqual(seen.filter((o) => o.attributes?.background).map((o) => String(o.insert).trim()), ['and oats', 'at nine']);
  const less = marked(Delta, t('one two\nthree\n'), laid(Delta, t('one two\nthree\n'), t('one\n'), t('one two\nthree\n'))); assert.equal(less.filter((o) => o.attributes?.strike).map((o) => o.insert).join('').replace(/\s/g, ''), 'twothree');
});

test('left while its save is out: the paper that is opened next is never saved into it, and words typed meanwhile go too', async () => {
  const { id } = await store.make({ delta: [{ insert: 'one\n' }] }); let shown: Op[] = [{ insert: 'one more\n' }], go = () => { /* set below */ }; const out = new Promise<void>((r) => { go = r; });
  const s = sync({ Delta, id, from: { win: randomUUID(), n: 1, rev: 1, base: [{ insert: 'one\n' }], now: shown }, contents: () => shown, apply: () => { /* not here */ }, call: async (b) => { await out; return call(b); }, store: () => { /* not looked at */ }, said: () => { /* not looked at */ }, came: () => { /* not looked at */ } });
  bad = 0; const saved = s.save(); shown = [{ insert: 'one more word\n' }]; s.stop(); shown = [{ insert: 'another paper\n' }]; go();   // the editor shows another one now
  assert.ok(await saved); assert.equal(text((await store.one(id)).delta), 'one more word');
});

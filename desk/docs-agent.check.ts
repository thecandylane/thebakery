// node --test desk/docs-agent.check.ts: a chat changes words and nothing else, only in its own project, and never over the owner's. Made-up text only.
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { clean, text } from '../client/docs-core.ts';
import type { Op } from '../client/docs-core.ts';
import { agentDo, weave } from './docs-agent.ts';
import { fromMarkdown, toMarkdown } from './docs-md.ts';
import { opensBook } from './docs-open.ts';
import { docsIn } from './docs.ts';

const DIR = mkdtempSync(join(tmpdir(), 'docs-agent-')); after(() => rmSync(DIR, { recursive: true, force: true }));
const PIC = 'a'.repeat(64), T = { font: 'times', size: '11pt' };
const RESUME: Op[] = clean([
  { insert: 'Robin Sample', attributes: { font: 'times', size: '16pt', bold: true } }, { insert: '\n', attributes: { align: 'center' } },
  { insert: 'robin@example.com', attributes: { ...T, link: 'mailto:robin@example.com', color: '#1967d2' } }, { insert: '\n', attributes: { align: 'center' } }, { insert: '\n' },
  { insert: 'Work', attributes: T }, { insert: '\n', attributes: { header: 2, rule: 'under' } },
  { insert: 'Pie Shop', attributes: { ...T, bold: true } }, { insert: ', baker', attributes: T }, { insert: { tab: 'right' } }, { insert: '2024 - 2026', attributes: T }, { insert: '\n', attributes: { before: '4pt' } },
  { insert: 'Baked 40 pies a day * in one oven', attributes: T }, { insert: '\n', attributes: { list: 'bullet', after: '2pt' } }, { insert: 'Kept the ', attributes: T }, { insert: 'books', attributes: { ...T, underline: true } }, { insert: '\n', attributes: { list: 'bullet', after: '2pt' } }, { insert: '\n' },
  { insert: { image: PIC }, attributes: { width: '80', alt: 'A pie' } }, { insert: '\n' }, { insert: 'Tool', attributes: T }, { insert: '\n', attributes: { table: 'r1' } }, { insert: 'Years', attributes: T }, { insert: '\n', attributes: { table: 'r1' } }, { insert: 'Oven', attributes: T }, { insert: '\n', attributes: { table: 'r2' } }, { insert: '9', attributes: { ...T, color: '#c5221f' } }, { insert: '\n', attributes: { table: 'r2' } },
  { insert: { page: true } }, { insert: 'The end', attributes: T }, { insert: '\n' }, { insert: '\n' },
]);
const change = (ops: Op[], find: string, put: string): Op[] => { const md = toMarkdown(ops), l = md.split(find); assert.equal(l.length, 2, `${find} in\n${md}`); return clean(weave(ops, l.join(put))); };
const swap = (ops: Op[], find: string, put: string): Op[] => clean(JSON.parse(JSON.stringify(ops).replace(JSON.stringify(find).slice(1, -1), JSON.stringify(put).slice(1, -1))));

test('a text that comes back as it was changes nothing; one word changes one word', () => {
  assert.deepEqual(clean(weave(RESUME, toMarkdown(RESUME))), RESUME);
  assert.deepEqual(change(RESUME, '40 pies', '60 pies'), swap(RESUME, '40 pies', '60 pies'));
  assert.deepEqual(change(RESUME, '2024 - 2026', '2023 - 2026'), swap(RESUME, '2024 - 2026', '2023 - 2026'), 'the tab to the right stays');
  assert.deepEqual(change(RESUME, '| 9 |', '| 12 |'), RESUME.map((o) => (o.insert === '9' ? { ...o, insert: '12' } : o)), 'a cell keeps its colour');
  assert.deepEqual(change(RESUME, '## Work', '## Jobs'), swap(RESUME, 'Work', 'Jobs'), 'a line written anew keeps its look and its line below');
});

test('new lines look like their neighbours, and stand where they belong', () => {
  const more = change(RESUME, 'Kept the books\n', 'Kept the books\n- Trained **two** people\n'), at = more.findIndex((o) => o.insert === 'Trained ');
  assert.deepEqual(more.slice(at, at + 4), [{ insert: 'Trained ', attributes: T }, { insert: 'two', attributes: { bold: true, ...T } }, { insert: ' people', attributes: T }, { insert: '\n', attributes: { after: '2pt', list: 'bullet' } }].map((o) => clean([o])[0]));
  assert.match(text(more), /Kept the books\nTrained two people\n\n/, 'before the empty line, not after it');
  const gone = change(RESUME, '- Kept the books\n', ''); assert.ok(!text(gone).includes('books')); assert.ok(gone.some((o) => typeof o.insert === 'object' && 'image' in o.insert));
  const row = change(RESUME, '| Oven | 9 |', '| Oven | 9 |\n| Whisk | 3 |'); assert.equal(new Set(row.map((o) => o.attributes?.table).filter(Boolean)).size, 3);
  assert.ok(change(RESUME, '[A pie]', '[A pie] and more').some((o) => typeof o.insert === 'object' && 'image' in o.insert && o.attributes?.width === '80'));
  assert.deepEqual(clean(weave(clean([{ insert: '\n' }]), '# One\n\nTwo\n')), fromMarkdown('# One\n\nTwo\n'));
  assert.equal(text(clean(weave(RESUME, 'All new\n'))).trim(), 'All new');
});

test('bold, links and kinds are as the new text has them', () => {
  assert.ok(change(RESUME, '**Pie Shop**, baker', 'Pie Shop, **baker**').some((o) => o.insert === 'baker' && o.attributes?.bold));
  const n = change(RESUME, '- Baked 40', '1. Baked 40'); assert.ok(n.some((o) => o.attributes?.list === 'ordered' && o.attributes.after === '2pt'));
  assert.ok(!JSON.stringify(change(RESUME, 'The end', '[The end](javascript:alert(1)) <script>x</script>')).includes('javascript'));
  const big = clean(Array.from({ length: 3000 }, (_, i) => [{ insert: `Line ${i} of a long made-up text`, attributes: { color: '#1967d2' } }, { insert: '\n' }]).flat()), t = Date.now(), out = change(big, 'Line 1500 of', 'Row 1500 of'); assert.ok(Date.now() - t < 3000, `${Date.now() - t} ms`); assert.equal(out.length, big.length);
});

test('a chat has its own project only; the owner\'s words are changed by the owner', async () => {
  const docs = docsIn(join(DIR, 'a')), me = { chat: 'c1', by: 'Helper', project: 'shop' }, other = { chat: 'c2', by: 'Other', project: 'yard' }, id = (await agentDo(docs, { do: 'make', title: 'Plan', text: '# Plan\n\nBuy flour\n' }, me)).split('\n')[0]!;
  assert.match(await agentDo(docs, { do: 'list' }, me), new RegExp(`^${id} \\| Plan \\| \\d{4}-\\d\\d-\\d\\d \\d\\d:\\d\\d \\| 3 words$`)); assert.match(await agentDo(docs, { do: 'list' }, other), /^No documents/);
  for (const what of ['read', 'change']) await assert.rejects(agentDo(docs, { do: what, id, text: 'x' }, other), /No such document/);
  assert.equal(await agentDo(docs, { do: 'change', id, edits: [{ find: 'flour', put: 'rye flour' }] }, me), 'Changed'); let d = await docs.one(id); assert.equal(text(d.delta), 'Plan\nBuy rye flour'); assert.equal(d.touched, false); assert.equal(d.by, 'Helper');
  await assert.rejects(agentDo(docs, { do: 'change', id, edits: [{ find: 'l', put: 'x' }] }, me), /found 2 times/); await assert.rejects(agentDo(docs, { do: 'change', id, edits: [{ find: 'no', put: 'x' }] }, me), /found 0 times/);
  await docs.save({ id, rev: d.rev, delta: fromMarkdown('# Plan\n\nBuy rye flour today\n') }); d = await docs.one(id);
  assert.match(await agentDo(docs, { do: 'change', id, note: 'Oats too', edits: [{ find: 'flour', put: 'flour and oats' }] }, me), /waits/);
  let n = await docs.one(id); assert.deepEqual(n.delta, d.delta); assert.equal(n.touched, true); assert.equal(n.asks!.length, 1); assert.equal(n.asks![0]!.note, 'Oats too');
  assert.match(await agentDo(docs, { do: 'read', id }, me), /which waits for the owner[\s\S]*flour and oats today/); assert.match(await agentDo(docs, { do: 'change', id, edits: [{ find: 'oats', put: 'milk' }] }, me), /waits/);
  n = await docs.one(id); assert.equal(n.asks!.length, 1, 'its next change goes on from its first'); assert.equal(text(n.asks![0]!.delta), 'Plan\nBuy rye flour and milk today'); assert.deepEqual(n.asks![0]!.base, d.delta);
  await assert.rejects(agentDo(docs, { do: 'change', id, title: 'Mine' }, me), /The owner gives/);
  const again = await docsIn(join(DIR, 'a')).one(id); assert.deepEqual(again.asks, n.asks, 'on the disk too');
  const r = await docs.save({ id, rev: n.rev, delta: n.asks![0]!.delta, keep: true, settle: n.asks![0]!.id }); assert.deepEqual(r.doc.asks, []); assert.equal(r.doc.by, '');
});

test('a chat brings a document up: its own project only, once, and the answer says whether the owner sees it', async () => {
  const docs = docsIn(join(DIR, 'b')); let seen = false, disk = '[]';
  const book = (wait = 2000) => opensBook({ rows: JSON.parse(disk), save: (r) => { disk = JSON.stringify(r); }, near: () => seen, wait }), who = (b: ReturnType<typeof book>, chat: string, project: string) => ({ chat, by: 'Helper', project, open: (doc: string) => b.ask(chat, doc) });
  let b = book(); const me = who(b, 'c1', 'shop'), id = (await agentDo(docs, { do: 'make', title: 'Plan', text: 'Buy flour\n' }, me)).split('\n')[0]!;
  await assert.rejects(agentDo(docs, { do: 'open', id }, who(b, 'c2', 'yard')), /No such document/); await assert.rejects(agentDo(docs, { do: 'open', id: 'none' }, me), /No such document/); assert.equal(b.list().length, 0);
  assert.match(await agentDo(docs, { do: 'open', id }, me), /^It waits/); assert.match(await agentDo(docs, { do: 'open', id }, me), /^It waits/); assert.equal(b.list().length, 1, 'asked twice, one');
  b = book(); assert.deepEqual(b.list().map((w) => [w.chat, w.doc]), [['c1', id]], 'it waits over a new start');
  // the owner comes: one page takes it, a second one gets nothing
  const w = b.list()[0]!; assert.equal(b.opened(w.id, 'screen'), true); assert.equal(b.opened(w.id, 'screen'), false); assert.equal(disk, '[]');
  seen = true; for (const [at, says] of [['screen', /^It is on the owner's screen/], ['tab', /another tab/]] as const) { const p = agentDo(docs, { do: 'open', id }, who(b, 'c1', 'shop')), p2 = agentDo(docs, { do: 'open', id }, who(b, 'c1', 'shop')); while (!b.list().length) await new Promise((r) => setTimeout(r, 1)); await new Promise((r) => setTimeout(r, 20)); assert.equal(b.list().length, 1); b.opened(b.list()[0]!.id, at); assert.match(await p, says); assert.match(await p2, says); }
  b = book(10); assert.match(await agentDo(docs, { do: 'open', id }, who(b, 'c1', 'shop')), /^It waits/, 'no page took it');
});

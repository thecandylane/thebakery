// What waits above the message box, for Claude and for Grok: every row can be edited and removed, also with a picture or a file, and what Edit brought back goes by the desk's own name for it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { installDom } from './smoke/dom.ts';
import type { BarIo, Chip } from './chat-bar.ts';

const dom = installDom({ html: '<html><body></body></html>', width: 400, height: 300 });
globalThis.fetch = (async () => ({ ok: true, json: async () => ({}) })) as unknown as typeof fetch;
const { chatBar, extrasOf } = await import('./chat-bar.ts');
const { profileIcon } = await import('./space-panel.ts');
const { bake } = await import('./bake-icons.ts');

for (const runtime of ['claude', 'grok']) test(`${runtime}: a waiting message with attachments has Edit and Remove`, () => {
  const pressed: string[][] = [];
  const io = { space: () => '', kinds: () => [], far: false, machine: '', edit: (id: string) => pressed.push(['edit', id]), unqueue: (id: string) => pressed.push(['remove', id]), err: () => {} } as unknown as BarIo;
  const bar = chatBar(`q-${runtime}`, document.createElement('textarea'), document.createElement('div'), io);
  bar.draw({ runtime, model: 'm', effort: '', mode: '', features: [], waiting: false, working: true, ring: null, queue: { held: false, list: [{ id: 'bare', text: 'words', files: 0 }, { id: 'full', text: '', files: 2 }] } });
  const rows = [...bar.el.querySelectorAll('.cb-qr')] as HTMLElement[];
  assert.equal(rows.length, 2);
  for (const r of rows) for (const k of ['q-now', 'q-cut', 'q-edit', 'q-x']) assert.ok(r.querySelector(`[data-k="${k}"]`), `${r.dataset.msg} ${k}`);
  for (const k of ['q-edit', 'q-x']) dom.press(rows[1]!.querySelector(`[data-k="${k}"]`) as never);
  assert.deepEqual(pressed, [['edit', 'full'], ['remove', 'full']]);
});

test('what Edit brought back goes by its id, pictures and issues too', () => {
  const back: Chip[] = [{ kind: 'image', name: 'image.png', id: 'k1', held: true, src: '/live/pic?key=k1' }, { kind: 'issue', name: '#2 t', id: 'k2', held: true }];
  const added: Chip[] = [{ kind: 'image', name: 'new.png', type: 'image/png', data: 'x' }, { kind: 'issue', name: '#3', id: 'url' }];
  assert.deepEqual(extrasOf([...back, ...added]), { images: [{ type: 'image/png', data: 'x' }], files: ['k1', 'k2'], issues: ['url'] });
});

// kit.css hides a cross only in a tab that is not under the mouse; the queue has no tab, so its cross is always seen.
test('the cross of a waiting message is not left hidden', () => assert.deepEqual([...readFileSync(new URL('./kit.css', import.meta.url), 'utf8').matchAll(/^.*\.k-x.*opacity: 0.*$/gm)].map((m) => /\.k-tab:not\(.*\) \.k-x \{/.test(m[0])), [true]));

const art = (s: SVGSVGElement) => [...s.querySelectorAll('rect')].map((r) => ['x', 'y', 'width', 'fill'].map((k) => r.getAttribute(k)).join()).join(' ');
test('a terminal profile of Antigravity has its own icon', () => {
  for (const run of ['agy', 'agy --resume', 'gemini']) assert.equal(art(profileIcon(run)), art(bake('antigravity')), run);
  assert.equal(art(profileIcon('htop')), art(bake('term')));
  assert.notEqual(art(bake('term')), art(bake('antigravity')));
});

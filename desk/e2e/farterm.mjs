// Steps for browser.mjs on the real desk of farterm.e2e.ts (DESK: its address, FAR_DIR: its folder): a terminal opened in the page in a space on another machine runs there, in
// the space's folder; one of this Mac comes only when it is asked for by name. Nothing here is made up in the page.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
const URL_ = process.env.DESK, DIR = process.env.FAR_DIR, sock = join(DIR, 'desk', 'shells.sock');

export default async ({ go, js, click, key, nap, send, shot }) => {
  const has = (sel) => js(`!!document.querySelector(${JSON.stringify(sel)})?.offsetParent`);
  const until = async (f, what, s = 40) => { for (let i = 0; i < s * 4; i++) { if (await f()) return; await nap(250); } throw new Error(`waited for: ${what}`); };
  const type = async (sel, text) => { await click(sel); await send('Input.insertText', { text }); await key('Enter', 13); };
  const mach = (sel) => js(`document.querySelector(${JSON.stringify(sel)})?.textContent ?? ''`);   // the header's machine: the name of where the shell runs
  const made = (h, f) => existsSync(join(DIR, `${h}-files`, 'toy', f));

  // its window's bottom terminal
  await go(`${URL_}?project=toy%40Shed`); await until(() => has('[data-k="rail-term"]'), 'the window of the space there');
  await click('[data-k="rail-term"]'); await until(() => has('.ps-term .tp-view .xterm'), 'its bottom terminal');
  await nap(1500); await type('.ps-term .tp-view', 'echo bottom > bottom.txt');
  await until(() => made('there', 'bottom.txt'), 'typed into the shell there');
  assert.ok(!made('here', 'bottom.txt') && !existsSync(sock), 'never a shell of this Mac');
  assert.equal(await mach('.ps-term .tp-mach'), 'Shed', 'its header names the machine it runs on');
  await shot('farterm-bottom');

  // the +: Terminal runs there; Terminal on this Mac is offered by name, and only that one is of this Mac
  const me = await js(`fetch('/live/state').then((r) => r.json()).then((s) => s.machines[0].title)`);
  await click('[data-k="rail-add"]');
  assert.deepEqual((await js(`[...document.querySelectorAll('.k-menu .k-lb')].map((e) => e.textContent)`)).filter((t) => ['Agent', 'Document'].includes(t) || t.startsWith('Terminal')), ['Agent', 'Terminal', `Terminal on ${me}`, 'Document', 'Terminal profiles']);   // between them the programs of that machine
  const panes = () => js(`document.querySelectorAll('.pane .tp-view .xterm').length`), n = await panes();   // a space with no agent opens on a terminal already: that one is there too
  await click('.k-menu [data-k="m-term"]'); await until(async () => await panes() === n + 1, 'a terminal pane');
  await nap(1500); await type('.pane.foc .tp-view', 'echo pane > pane.txt');
  await until(() => made('there', 'pane.txt'), 'typed into another shell there');
  assert.ok(!made('here', 'pane.txt') && !existsSync(sock), 'still none of this Mac');
  assert.equal(await mach('.pane.foc .tp-mach'), 'Shed', 'so does the pane\'s');
  await click('[data-k="rail-add"]'); await click('.k-menu [data-k="m-term-here"]');
  await until(async () => await panes() === n + 2, 'a terminal of this Mac, asked for');
  await until(() => existsSync(sock), 'a shell of this Mac, now that it was asked for');
  assert.equal(await mach('.pane.foc .tp-mach'), '', 'this Mac is not named: only another machine is');
  assert.deepEqual(await js(`[...document.querySelectorAll('.pane .tp-mach')].map((e) => e.textContent)`), ['Shed', 'Shed'], 'the two there, by name');
  assert.equal(await js(`[...document.querySelectorAll('.pane .tp-mach')].filter((e) => e.textContent === 'Shed' && e.scrollWidth > e.clientWidth).length`), 0, 'a short name is whole, three side by side (a long one ends in …, whole in its tip)');
  await shot('farterm-both');
  console.log('PAGE OK');

  // the line breaks (this machine's engine stops, as when the laptop sleeps): each terminal there says so and offers Try again; this Mac's says nothing. Back, they go on
  const engine = (a) => execFileSync('paseo', ['daemon', a, '--home', join(DIR, 'here'), ...(a === 'start' ? ['--timeout', '90'] : [])], { env: { ...process.env, PASEO_HOME: join(DIR, 'here') }, stdio: 'ignore', timeout: 120000 });
  const rows = () => js(`[...document.querySelectorAll('.tp-away')].filter((e) => !e.hidden).map((e) => e.textContent)`);
  engine('stop');
  await until(async () => (await rows()).length === 3, 'the three terminals there say so');
  assert.deepEqual([...new Set(await rows())], ['Shed is awayTry again']);
  await click('.pane.foc .tp-away [data-k="tp-again"]'); await nap(1000); assert.equal((await rows()).length, 3, 'still away');
  await shot('farterm-away');
  engine('start');
  await until(async () => (await rows()).length === 0, 'back by themselves', 150);
  await type('.ps-term .tp-view', 'echo back > back.txt'); await until(() => made('there', 'back.txt'), 'and they take keys');
  console.log('AWAY OK');
};

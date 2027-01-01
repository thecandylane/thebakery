// v2's panel on live data: split an agent's pane, a real shell in the new one, move the border, real git in the drawers.
import { writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { bridge, dom, finish, make, P, press, q, S, spin } from './e2e.ts';

await make('splits');
press(`${P} [data-k="menu"]`); press('.k-menu [data-k="m-pane-row"]');   // the agent's ⋯: where its pane lies is at its end
await spin(() => dom.$$(`${P} .pane`).length === 2 && q(`${P} .tp-host`), 'a split puts a terminal beside the agent');
press(`${P} [data-k="menu"]`); press('.k-menu [data-k="m-pane-col"]');
await spin(() => dom.$$(`${P} .pane`).length === 3, 'and one more, stacked');
console.log('SPLIT OK', dom.$$(`${P} .pane`).map((x: any) => x.attrs['aria-label']));
const g = q(`${P} .gut`), a = g.parentNode.children[0], was = a.style.flexGrow; dom.key(g, 'ArrowRight'); assert.notEqual(a.style.flexGrow, was); console.log('RESIZE OK', was, a.style.flexGrow);

let out = '', code: number | null = null;
const un = (id: string, d: string) => { if (id === 'probe/1') out += Buffer.from(d, 'base64').toString(); };
bridge.term.onData(un); bridge.term.onExit((id: string, c: number) => { if (id === 'probe/1') code = c; });
assert.deepEqual(await bridge.term.open('probe/1', { cwd: S().spaces.find((x) => x.id === 'toy-main')!.path, cols: 80, rows: 24 }), { ok: true });
for (const c of 'echo $((40+2))-$(basename $PWD)\r') bridge.term.write('probe/1', c);   // one call a key, as typing does
await spin(() => out.includes('42-toy'), 'a real shell answers, in the space\'s folder, with the keys in order');
bridge.term.resize('probe/1', 100, 30); bridge.term.write('probe/1', 'stty size\r'); await spin(() => out.includes('30 100'), 'it knows its new size');
assert.ok(Buffer.from(await bridge.term.replay('probe/1'), 'base64').toString().includes('42-toy'), 'what was printed is kept');
bridge.term.write('probe/1', 'printf "%s/" ${CLAUDECODE:-none} ${PASEO_BIN:-none}\r'); await spin(() => out.includes('none/none/'), 'the shell has none of the server\'s own variables');
bridge.term.write('probe/1', 'exit\r'); await spin(() => code !== null, 'exit is told'); console.log('SHELL OK');
assert.ok((await bridge.term.open('bad id;', { cols: 80, rows: 24 })).error);

writeFileSync('toy/note.txt', `changed ${process.pid}\n`);
press(`${P} [data-drawer="changes"]`); await spin(() => /note\.txt/.test(q(`${P} .sp-drawer`).textContent), 'Changes shows real git');
press(`${P} [data-drawer="files"]`); await spin(() => /note\.txt/.test(q(`${P} .sp-drawer`).textContent), 'Files too'); console.log('GIT OK');
for (const [id, op] of [['nope', 'status'], ['toy', 'clone'], ['toy', 'toplevel']]) assert.equal((await (await fetch('/live/git', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id, op, args: [] }) })).json()).ok, false);
const t = q(`${P} .pane [data-pact="close"]`); dom.press(t); await spin(() => dom.$$(`${P} .pane`).length < 3, 'a pane closes'); console.log('CLOSE OK');
finish();

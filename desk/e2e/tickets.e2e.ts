// Tickets: made-up ones from a stand-in tool. Start asks for the project once, opens an agent there with the ticket as its first message, and a ticket gets one agent only.
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
const file = join(process.cwd(), 'files/desk.json'), cfg = () => JSON.parse(readFileSync(file, 'utf8')), KEY = 'APP-420';   // the test desk's own data folder
writeFileSync(file, JSON.stringify({ kept: 'as it was', tickets: { tool: join(import.meta.dirname, 'tickets.py') } }));   // before the page asks whether there are tickets
const { bridge, dom, finish, q, S, spin } = await import('./e2e.ts');
const { run } = await import('../../client/actions.ts');

for (const t of S().threads.filter((x) => x.title.includes(KEY))) await bridge.agents.kill(t.id);
await spin(() => !S().threads.some((x) => x.title.includes(KEY)), 'none from an earlier run');
const w = q('.win[data-id="today"]'); assert.ok(w && !w.hidden, 'the window is open');
const g = await (await fetch('/live/tickets')).json();
assert.equal(g.project, ''); assert.deepEqual(g.list.map((t: any) => t.key), ['APP-412', 'APP-398', 'APP-405', KEY, 'APP-421']);
console.log('LIST OK');
let r = await run('ticket.start', { ticket: KEY }); assert.deepEqual([r.ok, r.text], [false, 'Pick a project']);
r = await run('ticket.start', { ticket: 'APP-1', project: 'toy' }); assert.deepEqual([r.ok, r.text], [false, 'no such ticket']);
r = await run('ticket.start', { ticket: KEY, project: 'toy' }); assert.ok(r.ok && r.go, r.text);
const id = r.go![1];
await spin(() => S().threads.some((t) => t.id === id && t.project === 'toy' && t.title === `${KEY} Welcome mail for new shops`), 'its agent is in the project, named after the ticket');
assert.deepEqual([cfg().tickets.project, cfg().kept], ['toy', 'as it was'], 'the project is kept, and the rest of the file');
await spin(async () => true, ''); let chat: any = {};
for (let i = 0; i < 40 && !JSON.stringify(chat.entries ?? '').includes('Say ready'); i++) { await spin(() => true, ''); chat = await (await fetch(`/live/chat?id=${id}`)).json(); await new Promise((done) => { void dom.idle(2).then(done); }); }
assert.match(JSON.stringify(chat.entries), /APP-420: Welcome mail.*https:\/\/jira\.example\/browse\/APP-420.*Say ready/s, 'the ticket is its first message');
r = await run('ticket.start', { ticket: KEY }); assert.deepEqual([r.ok, r.text], [false, 'An agent has it']);
console.log('START OK');
await bridge.agents.kill(id);
finish();

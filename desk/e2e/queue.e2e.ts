// Messages to an agent that works: Enter lets one wait, it can be taken back to change, sent now, or left for the end of the turn.
import assert from 'node:assert/strict';
import { bridge, dom, finish, P, press, q, rows, S, spin, T } from './e2e.ts';

await spin(() => S().spaces.some((x) => x.id === 'toy-main'), 'the toy project');
const made = await bridge.agents.create({ project: 'toy', space: 'toy-main', runtime: 'claude', model: 'claude-haiku-5-5', mode: 'bypassPermissions', title: 'Queue test', text: 'Run this shell command and wait for it: sleep 25. Then reply only: slept' });
const id = made.data.id;
await spin(() => T(id), 'the agent');
dom.press(q(`[data-thread="${id}"]`));
await spin(() => q(`${P} .apane[data-thread="${id}"] textarea`) && T(id).status === 'working' && rows().some((r: string) => /sleep/.test(r)), 'it works', 30000);

const ta = () => q(`${P} .apane textarea`), wait = () => dom.$$(`${P} .cb-qr`), of = (t: string) => wait().find((x: any) => x.textContent.includes(t));
const type = (t: string) => { ta().value = t; dom.fire(ta(), 'input'); };
const enter = (more: object = {}) => dom.fire(ta(), 'keydown', { key: 'Enter', ...more });

type('Reply only: apple');
assert.ok(!q(`${P} [data-k="queue"]`).hidden, 'while it works there is a Queue button');
enter();
await spin(() => of('apple'), 'Enter lets it wait', 9000);
assert.equal(ta().value, '');
type('Reply only: pear');
press(`${P} [data-k="queue"]`);
await spin(() => of('pear') && wait().length === 2, 'the button too', 9000);
type('Reply only: plum');
enter();
await spin(() => wait().length === 3, 'three wait', 9000);
console.log('QUEUE OK', q(`${P} .cb-q`).textContent.slice(0, 120));

dom.press(of('pear').querySelector('[data-k="q-edit"]'));
await spin(() => !of('pear') && ta().value === 'Reply only: pear', 'Edit takes it back', 9000);
type('');
dom.press(of('plum').querySelector('[data-k="q-x"]'));
await spin(() => wait().length === 1, 'the cross drops it', 9000);
console.log('EDIT AND REMOVE OK');

type('When the command ends, also say the word mango in your reply');
enter({ metaKey: true });
await spin(() => !ta().value && !of('mango'), 'sent now it does not wait', 9000);
await spin(() => T(id).status === 'idle' && !wait().length && rows().some((r: string) => /^\s*apple/i.test(r)), 'the queue goes when the turn ends', 60000);
assert.ok(!rows().some((r: string) => /plum|pear/.test(r)), 'what was taken out never went');
assert.ok(rows().filter((r: string) => /mango/i.test(r)).length >= 2, 'the one sent now was heard in the turn');
console.log('NOW AND DELIVERY OK', rows().slice(-4));
await bridge.agents.kill(id);
finish();

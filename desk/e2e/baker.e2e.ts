// The Baker with its hands: the sidebar's row opens it, it does what it is told with the desk's own actions, work starts at once, and a delete waits for the owner's answer.
import assert from 'node:assert/strict';
import { bridge, dom, finish, q, S, spin, T } from './e2e.ts';

const B = '.win[data-id="baker"]', saved = () => JSON.parse(dom.store.get('bakery.settings.v1') ?? '{}');
const rows = () => dom.$$(`${B} .alog > *`).map((x: any) => x.textContent), id = () => S().threads.find((t: any) => t.title === 'Baker')?.id as string;
const say = (text: string) => { const ta = q(`${B} textarea`); ta.value = text; dom.press(q(`${B} [data-k="send"]`)); };
const rest = (what: string) => spin(() => T(id())?.status === 'idle' && rows().length > 1, what, 90000);

await spin(() => q('.side [data-k="baker"]') && S().spaces.some((x) => x.id === 'toy-main'), 'the Baker has a row in the sidebar');
const kids = [...q('.side').children].map((x: any) => x.className);
assert.ok(kids[0] === 'sh' && /bk-row/.test(kids[1]), `under New, over the lists: ${kids}`);
dom.press(q('.side [data-k="baker"]'));
await spin(() => q(`${B} textarea`), 'a press opens it, ready to be told');
console.log('ROW OK');

say('With your bakery tools: set calm to on, change the background to a snowy harbour, add the line "buy flour" to the notepad, and open the Mods window. Then reply only: done');
await spin(() => saved().calm === true && /snowy/.test(JSON.stringify(saved().made ?? '')) && q('.win[data-id="mods"]') && !q('.win[data-id="mods"]').hidden, 'the desk changes under its hands', 90000);
await rest('it says so');
assert.equal((await (await fetch('/live/notes?q=buy%20flour')).json()).list.length, 1);
console.log('HANDS OK', rows().at(-1));

say('Use the bakery agent.start action to start an agent named Flour in space toy-main with the text "Reply with only: ok". Then reply only: started');
await spin(() => S().threads.some((t) => t.title === 'Flour'), 'work starts without a card', 90000);
await rest('and it says so');
console.log('START OK', rows().at(-1));

say('Use the bakery agent.delete action to delete the agent named Flour. If it is refused, reply only: refused');
await spin(() => S().approvals.some((a) => a.thread === id()), 'a delete waits for the owner, as a question in its chat', 90000);
assert.ok(q('.side [data-k="baker"]').className.includes('hot'), 'and its row says so');
assert.ok(S().threads.some((t) => t.title === 'Flour'), 'nothing ran yet');
await fetch('/live/answer', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: id(), ask: (await (await fetch('/live/chat?id=' + id())).json()).asks[0].id, decision: 'action:No' }) });
await rest('and it hears so');
assert.ok(S().threads.some((t) => t.title === 'Flour'));
console.log('DENY OK', rows().at(-1));
await bridge.agents.kill(S().threads.find((t) => t.title === 'Flour')!.id);
await bridge.agents.kill(id());
finish();

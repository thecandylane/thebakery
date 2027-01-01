// Subagents: an agent whose own turn is over still shows as working while one goes on, the sidebar and the pane list it, a press shows what it does, and Clear drops it when it is done.
import assert from 'node:assert/strict';
import { bridge, dom, finish, make, P, press, q, S, spin, T } from './e2e.ts';

const id = await make(`Subs ${Date.now() % 1e7}`, 'bypassPermissions'), pane = `${P} .apane[data-thread="${id}"]`;
const words = 'Call the Agent tool now, once, with run_in_background true and description "Count sheep". Its prompt: "Run the shell command `sleep 14` in the foreground, then reply only: baa". Do not wait for it: when the tool has answered, end your turn with the one word: started';
const row = () => q(`${pane} .acrew-open [data-sub]`), run = () => S().threads.find((t) => t.id === id)?.subs?.length ?? 0;
for (let i = 0; i < 3 && !run(); i++) {   // a small model sometimes says "started" and calls nothing: asked again
  const r = await bridge.agents.send(id, words); assert.ok(r.ok, JSON.stringify(r));
  await spin(() => T(id).status === 'working', 'its turn starts'); await spin(() => run() || T(id).status === 'idle', 'it starts one, or ends its turn');
}
assert.ok(run(), 'the subagent is in the state');
await spin(() => /working/.test(q(`${pane} [data-k="crew-working"]`)?.textContent ?? ''), 'its own turn is over and the line says what still runs');
assert.equal(T(id).status, 'working', 'it still counts as working');
press(`${pane} [data-k="crew-working"]`);
assert.match(row().textContent, /Count sheep/);
const sub = T(id).subs[0].id; assert.ok(q(`[data-subrow="${sub}"]`), 'the sidebar has a row for it');
console.log('WORKING OK');
dom.press(q(`[data-subrow="${sub}"]`));
await spin(() => /sleep 14/.test(q(`${pane} .asub .alog`)?.textContent ?? ''), 'its own chat is out');
await spin(() => /baa/.test(q(`${pane} .asub .alog`)?.textContent.split('sleep 14').at(-1) ?? ''), 'its answer comes in while it is open');
press(`${pane} [data-k="sub-back"]`); assert.ok(q(`${pane} .asub`).hidden);
console.log('CHAT OK');
await spin(() => run() === 0 && T(id).status === 'idle', 'all is done');
assert.ok(!q(`[data-subrow="${sub}"]`), 'the sidebar row is gone');
press(`${pane} [data-k="crew-done"]`); press(`${pane} [data-k="crew-clear"]`);
await spin(() => !q(`${pane} [data-k="crew-done"]`) || q(`${pane} [data-k="crew-done"]`).hidden, 'Clear empties the list');
await bridge.agents.kill(id);
finish();

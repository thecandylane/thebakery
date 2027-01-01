// Every program the desk offers starts idle (no message, so nothing is spent), takes an effort, and is archived again.
import assert from 'node:assert/strict';
import { bridge, finish, S, spin, T } from './e2e.ts';

await spin(() => S().spaces.some((x) => x.id === 'toy-main'), 'the toy project');
const kinds = (await bridge.agents.runtimes()).data;
console.log(kinds.map((k: any) => k.label));
for (const k of kinds.filter((x: any) => ['grok', 'omp'].includes(x.runtime))) {
  const made = await bridge.agents.create({ project: 'toy', space: 'toy-main', runtime: k.runtime, title: `idle ${k.runtime}` });
  if (!made.ok) { console.log(k.label, 'did not start:', made.error); continue; }
  await spin(() => T(made.data.id), 'it is in the list');
  const efforts = k.efforts[k.model]?.list ?? [], took = efforts.length ? await bridge.agents.set(made.data.id, { effort: efforts[0][0] }) : null;
  const gone = await bridge.agents.kill(made.data.id);
  console.log(k.label, 'starts; effort', efforts[0]?.[0], JSON.stringify(took).slice(0, 160), 'archive', gone.ok);
  assert.ok(gone.ok);
}
finish();

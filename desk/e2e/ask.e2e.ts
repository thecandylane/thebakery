// Every kind of request is answered in the pane: a command, a question with choices, a plan.
import { existsSync, rmSync } from 'node:fs';
import assert from 'node:assert/strict';
import { finish, make, P, press, q, rows, say, spin, T } from './e2e.ts';
const F = 'toy/ask-made.txt', idle = (id: string) => T(id).status === 'idle';
rmSync(F, { force: true });

const id = await make('asks');
say('Run exactly this shell command and nothing else: echo hello > ask-made.txt . Then say done.');
await spin(() => q(`${P} .acard .cmd`), 'the command card');
assert.equal(q(`${P} .acard .cmd`).textContent, 'echo hello > ask-made.txt'); assert.ok(!existsSync(F));
press(`${P} [data-decide="allow"]`);
await spin(() => idle(id) && !q(`${P} .acard`), 'it ends'); assert.ok(existsSync(F)); console.log('COMMAND OK');

say('Use the AskUserQuestion tool now, with exactly one question: "Which colour?", header "Colour", options "Red" and "Blue", single select. Afterwards reply with only the colour I picked, in capitals.');
await spin(() => q(`${P} .acard .qopt`), 'the question card');
const opts = [...q(`${P} .acard`).querySelectorAll('.qopt')].map((b: any) => b.children[0].textContent); console.log('options', opts, '| card', q(`${P} .acard`).textContent.slice(0, 200));
press(`${P} .acard [data-option="0-${opts.findIndex((x) => /blue/i.test(x))}"]`);
await spin(() => idle(id) && !q(`${P} .acard`), 'it goes on with the pick');
assert.match(rows().at(-1)!, /BLUE/); console.log('QUESTION OK', rows().at(-1));

const r = await (globalThis as any).bakery.agents.set(id, { mode: 'plan' }); assert.ok(r.ok, JSON.stringify(r));
say('Plan how to add a file named b.txt holding the letter b. Do not ask questions. Keep the plan to two lines and call ExitPlanMode at once.');
await spin(() => q(`${P} .acard .plan`), 'the plan card', 55000);
console.log('plan card:', q(`${P} .acard`).textContent.slice(0, 400));
const no = [...q(`${P} .acard`).querySelectorAll('[data-decide]')].map((b: any) => [b.attrs['data-decide'], b.textContent]); console.log('buttons', JSON.stringify(no));
dismiss: { const b = no.find(([k, t]: string[]) => /deny|reject|dismiss|keep/i.test(k + t)); assert.ok(b, 'a way to turn the plan down'); press(`${P} .acard [data-decide="${b[0]}"]`); }
await spin(() => !q(`${P} .acard`), 'the plan is answered'); console.log('PLAN OK');
await (globalThis as any).bakery.agents.stop(id);
finish();

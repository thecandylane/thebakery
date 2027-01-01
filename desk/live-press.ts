// Presses every button of the live desk once, in the stand-in DOM. Fails on a throw; prints the names, so a control that has no use on live data can be spotted.
import { readFileSync } from 'node:fs';
import { installDom, ROOT } from '../client/smoke/dom.ts';
import { live as d } from './state.fixture.ts';
const dom: any = installDom({ html: readFileSync(ROOT + '/index.html', 'utf8'), seed: 7, width: 1440, height: 860 });
(globalThis as any).fetch = async (u: string, o?: any) => {
  const b = o?.body ? JSON.parse(o.body) : {}, git: any = { worktrees: [{ id: `${b.id}-main`, title: 'main', path: d.projects.find((p: any) => p.id === b.id)?.path ?? '/x', branch: 'main', main: true }], files: ['a.ts'], branches: ['main'], status: { branch: 'main', upstream: null, ahead: 0, behind: 0, initial: false, files: [] } };
  const v = u === '/live/state' ? d : u.startsWith('/live/kinds') ? [{ runtime: 'claude', label: 'Claude', ok: true, mode: 'auto', model: 'm', modes: ['auto'], models: ['m'], names: { m: 'M', auto: 'Auto' }, efforts: { m: { list: [['low', 'Low'], ['high', 'High']], now: 'low' } } }]
    : u === '/live/file' ? { ok: false, error: 'stand-in' } : u.startsWith('/live/chat') ? { v: '1', epoch: 'e', cwd: '', working: false, asks: [], mode: 'auto', model: 'm', effort: 'low', features: [{ id: 'fast', label: 'Fast', value: false }], usage: null, entries: [] } : { ok: true, data: git[b.op] ?? null };
  return { ok: true, status: 200, json: async () => structuredClone(v) };
};
(globalThis as any).window.open = () => null;
await import('../client/boot.ts');
for (let i = 0; i < 6; i++) { dom.settle(); await dom.idle(); dom.run(0.3); }
const name = (b: any) => (b.attrs['aria-label'] || b.attrs.title || b.textContent || '').trim().slice(0, 40);
const seen = new Set<string>(), bad: string[] = [];
for (let pass = 0; pass < 3; pass++) for (let i = 0; i < dom.$$('button').length; i++) {
  const b = dom.$$('button')[i];
  if (!b || b.disabled || b.hidden || b.closest('[hidden]')) continue;
  const k = name(b);
  if (seen.has(k)) continue;
  seen.add(k);
  try { dom.press(b); await dom.idle(2); dom.run(0.1); } catch (e) { bad.push(`${k}: ${(e as Error).message.split('\n')[0]}`); }
}
console.log('pressed:', [...seen].join(' | '));
console.log('noise:', JSON.stringify(dom.noise).slice(0, 600));
console.log(bad.length ? 'BAD ' + bad.join('\n') : 'PRESS OK');
process.exit(bad.length ? 1 : 0);

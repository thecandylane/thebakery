// The Toolkit's list: the connectors, plugins and skills the agent programs of a machine really have, for the whole machine or as they are in one project's folder.
// Connectors and plugins: the programs' own list commands, through toolkit-probe.cjs, which runs on the machine itself and lets only names and states out. Skills and Paseo's plugins: that machine's engine.
// On another machine the probe runs in a terminal of its engine, which is closed again; its answer is read off the screen between two marks.
//   toolkit({ host, root, programs, fresh }) -> { at, items, gaps }   host '' is this Mac; root '' is the whole machine
// `claude mcp list` starts each connector for a moment to see if it answers, so this is asked only by the open window, and kept for ten minutes.
import { execFile } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ask } from './paseo-link.ts';

export interface Item { kind: 'connector' | 'plugin' | 'skill'; name: string; by: string; state: string; version?: string; note?: string; from?: string; built?: boolean; here?: boolean }   // from: where a skill comes from. built: it is part of the program. here: only this project has it
export interface Gap { by: string; kind: string; why: string }   // what could not be listed: 'no list' (the program has no way), 'slow', 'failed'
export interface Kit { at: number; items: Item[]; gaps: Gap[] }
interface Said { home: string; items: Item[]; gaps: Gap[] }
interface Where { host: string; root: string; programs: { by: string; model: string }[]; fresh?: boolean }

const OPEN = 'BKY<', SHUT = '>BKY', b64 = (s: string) => Buffer.from(s).toString('base64'), nap = (ms: number) => new Promise((r) => setTimeout(r, ms));
// One line for any shell: base64 only, so nothing in it is the shell's to read. The person's own login shell, for their PATH.
export const command = (cwd: string, wait = 0): string => {
  const src = readFileSync(join(import.meta.dirname, 'toolkit-probe.cjs'), 'utf8') + `;module.exports.look(${JSON.stringify(cwd)}).then((r)=>{process.stdout.write("\\n${OPEN}"+Buffer.from(JSON.stringify(r)).toString("base64")+"${SHUT}\\n");setTimeout(()=>process.exit(0),${wait})});`;
  return `node -e 'eval(Buffer.from("${b64(src)}","base64").toString())'`;
};
// Pure. The answer between the marks; null while it is not all there. A screen breaks long lines, so every space goes.
export function parse(text: string): Said | null {
  const t = text.replace(/\s+/g, ''), a = t.lastIndexOf(OPEN), b = t.indexOf(SHUT, a); if (a < 0 || b < 0) return null;
  try { const v = JSON.parse(Buffer.from(t.slice(a + OPEN.length, b), 'base64').toString()); return Array.isArray(v?.items) && Array.isArray(v?.gaps) ? v : null; } catch { return null; }
}
const here = (cwd: string) => new Promise<Said>((ok, no) => execFile(process.env.SHELL || '/bin/sh', ['-lc', command(cwd)], { timeout: 40000, maxBuffer: 8e6 }, (_e, out) => { const v = parse(String(out)); if (v) ok(v); else no(new Error('Node did not start')); }));
// There: a terminal needs a workspace of that engine. One it has is used; none is made for a look.
async function there(host: string, cwd: string): Promise<Said> {
  const w = ((await ask({ type: 'fetch_workspaces_request', page: { limit: 50 } }, 15000, host)).entries ?? []).filter((x: any) => !x.archivingAt), at = w.find((x: any) => x.workspaceDirectory === cwd) ?? w[0];
  if (!at) throw new Error('Open a space there first');
  const made = await ask({ type: 'create_terminal_request', cwd: at.workspaceDirectory, workspaceId: at.id, name: 'Toolkit', command: '/bin/sh', args: ['-c', 'stty -echo; exec "${SHELL:-/bin/sh}" -lc "$1"', 'sh', command(cwd, 60000)], size: { rows: 50, cols: 400 } }, 20000, host), id = made.terminal?.id;
  if (!id) throw new Error('No shell there');
  try {
    for (const end = Date.now() + 45000; Date.now() < end;) {
      await nap(700);
      const v = parse(((await ask({ type: 'capture_terminal_request', terminalId: id, start: 0, stripAnsi: true }, 15000, host)).lines ?? []).join('')); if (v) return v;
    }
    throw new Error('Node did not answer there');
  } catch (e) { throw /not found/i.test(String((e as Error)?.message)) ? new Error('Node did not start there') : e; } finally { void ask({ type: 'kill_terminal_request', terminalId: id }, 15000, host).catch(() => { /* it ended by itself */ }); }
}
// Pure. Claude Code calls its own commands skills too. The others say where they are from: at the end of what they do, or a plugin's in their name.
export function skillOf(by: string, c: { name: string; description?: string }): Item {
  const name = String(c.name).slice(0, 80), said = String(c.description ?? '').replace(/\s+/g, ' ').trim(), i: Item = { kind: 'skill', name, by, state: 'on', note: said.slice(0, 200) }; if (by !== 'claude') return i;
  const end = / ?\((user|project|local|managed|claude\.ai sync)\)$/.exec(said), plugin = name.includes(':') ? name.split(':')[0]! : '';
  if (!end && !plugin) return { ...i, built: true };
  return { ...i, note: (end ? said.slice(0, end.index) : said.replace(`(${plugin}) `, '')).slice(0, 200), from: end?.[1] === 'claude.ai sync' ? 'claude.ai' : end?.[1] === 'user' ? 'yours' : end?.[1] ?? plugin };
}
// The engine starts the program for a moment, without a word to its model, and asks it. Without a model it answers an empty list, which would be a lie.
async function skills(by: string, model: string, cwd: string, host: string): Promise<Item[]> {
  if (!model) throw new Error('failed');
  const r = await ask({ type: 'list_commands_request', agentId: '', draftConfig: { provider: by, cwd, model } }, 30000, host); if (r.error) throw new Error('failed');
  return (r.commands ?? []).filter((c: any) => c.kind === 'skill').map((c: any) => skillOf(by, c));
}
async function paseo(host: string): Promise<Item[]> {
  return ((await ask({ type: 'plugin.list.request' }, 15000, host)).plugins ?? []).map((p: any) => ({ kind: 'plugin', name: String(p.name || p.id).slice(0, 80), by: 'paseo', state: p.enabled ? 'on' : 'off', note: String(p.description ?? '').slice(0, 200) }));
}
async function read({ host, root, programs }: Where): Promise<Kit> {
  const said = await (host ? there(host, root) : here(root)), items = [...said.items], gaps = [...said.gaps], cwd = root || said.home;
  // a program that is there but that the engine does not run: nobody can ask it for its skills
  for (const by of new Set([...items, ...gaps].map((x) => x.by))) if (!programs.some((p) => p.by === by)) gaps.push({ by, kind: 'skill', why: 'no list' });
  await Promise.all([
    ...programs.map(({ by, model }) => skills(by, model, cwd, host).then((l) => items.push(...l), () => gaps.push({ by, kind: 'skill', why: 'failed' }))),
    paseo(host).then((l) => items.push(...l), () => gaps.push({ by: 'paseo', kind: 'plugin', why: 'failed' })),
  ]);
  return { at: Date.now(), items: items.sort((a, b) => a.name.localeCompare(b.name) || a.by.localeCompare(b.by)), gaps };
}
const kept = new Map<string, { at: number; v: Promise<Kit> }>(), KEEP = 600000;
const once = (w: Where): Promise<Kit> => {
  const key = `${w.host} ${w.root}`, k = kept.get(key); if (k && !w.fresh && Date.now() - k.at < KEEP) return k.v;
  const v = read(w); kept.set(key, { at: Date.now(), v }); v.catch(() => { if (kept.get(key)?.v === v) kept.delete(key); }); return v;
};
const same = (a: Item, b: Item) => a.kind === b.kind && a.name === b.name && a.by === b.by;
// Pure. What the project has and the machine has not is the project's own.
export const mark = (project: Kit, machine: Kit): Kit => ({ ...project, items: project.items.map((i) => (machine.items.some((m) => same(i, m)) ? i : { ...i, here: true })) });
export async function toolkit(w: Where): Promise<Kit> {
  if (!w.root) return once(w);
  const all = await once({ ...w, root: '' });   // one after the other: each starts every connector
  return mark(await once(w), all);
}

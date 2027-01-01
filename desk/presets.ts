// Presets: a whole setup as one file (client/preset-core.ts reads bakery-preset.json). The desk's half of using one, going back, and saving one's own.
// The page's half (windows, sea, look) is in client/preset.ts: both keep what was there before, so one press brings all of it back.
//   DATA/preset.json     the one in use, and what the desk held before it
//   DATA/preset.bakery   its file, while apps that are packed in it may still go in
// Its rules, skills and tools are kept by own-setup.ts, each tool switched off.
// Nothing goes in or gets a right by a preset: its apps are asked for one after another, each with the card every app has (apps.ts). A preset only names which cards come.
import { randomUUID } from 'node:crypto';
import { mkdir, readdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { NAMED, PRESET, changes, madeFor, mayGo, readPreset, readRule, readSkill, readTool, whyAppStays, whyStays, wordsOf } from '../client/preset-core.ts';
import type { Preset, Prompt, Skill, Step } from '../client/preset-core.ts';
import type { RecipeStep } from '../flows/types.ts';
import { FILE, BAKERY, readManifest } from './app-manifest.ts';
import type { Apps } from './apps.ts';
import { lineOf } from './engine/server/setups.ts';
import { SETUP_OPS } from './own-setup.ts';
import type { OwnSetup, SetupList } from './own-setup.ts';
import { END, readPack, writePack } from './pack.ts';

interface Before { recipe: RecipeStep[] | null; prompts: Prompt[]; had: string[] }
interface Now { mark: string; name: string; apps: string[]; todo: string[]; packed: string[] }   // mark: the page keeps its half under the same one. todo: the cards still to come
export interface PresetList { list: { id: string; name: string; about: string }[]; now: { mark: string; name: string; todo: string[] } | null; prompts: Prompt[]; setup: SetupList }
// A line of the list before a setup is saved. why: what keeps it from being ticked; can: whether the owner may tick it all the same.
export interface SaveRow { k: string; kind?: string; name: string; on: boolean; can: boolean; why?: string; note?: string }
export interface Deps {
  data: string; own: string;   // own: the folder of the Bakery's own presets
  apps: Pick<Apps, 'list' | 'press' | 'files' | 'title'>;
  recipes: { all(): Record<string, RecipeStep[]>; save(list: RecipeStep[]): void; drop(): void };   // save, drop: the workflow of projects without their own
  setup: OwnSetup;
  agents(): Promise<string[]>;   // the agent programs that work here, by the ids preset-core.ts knows
  names(): Promise<string[]>;   // what never goes into a file for another person: the names of projects and machines
}
const no = (why: string): never => { throw new Error(why); };
const ITS = 'Its address goes along';   // a tool is its address: the owner says whether another person may know it
const small = (s: string) => s[0]!.toLowerCase() + s.slice(1), count = (n: number, what: string) => `${n} ${what}${n === 1 ? '' : 's'}`;
const SLUG = /^[a-z][a-z0-9-]{0,30}$/;
// The steps as the desk keeps them. Who does a step stays the owner's choice.
export const recipeOf = (steps: readonly Step[]): RecipeStep[] => steps.map((s, i) => { const n = steps.slice(0, i).filter((x) => x.kind === s.kind).length; return { id: n ? `${s.kind}-${n + 1}` : s.kind, kind: s.kind, name: s.name, ...(s.words ? { words: s.words } : {}) }; });

export async function presetsIn(o: Deps) {
  const file = join(o.data, 'preset.json'), pack = join(o.data, 'preset.bakery');
  const book: { v: 1; now: Now | null; before: Before | null; prompts: Prompt[] } = await readFile(file, 'utf8').then((t) => { const b = JSON.parse(t); return b?.v === 1 && Array.isArray(b.prompts) ? b : no(`${file} is not readable`); }, (e) => { if (e.code !== 'ENOENT') throw e; return { v: 1, now: null, before: null, prompts: [] }; });
  const put = async (to: string, text: string) => { await mkdir(o.data, { recursive: true, mode: 0o700 }); await writeFile(`${to}.new`, text, { mode: 0o600 }); await rename(`${to}.new`, to); };
  const save = () => put(file, JSON.stringify(book, null, 1));
  const own = new Map<string, Preset>();
  for (const id of (await readdir(o.own).catch(() => [] as string[])).filter((x) => SLUG.test(x)).sort()) try { own.set(id, readPreset(await readFile(join(o.own, id, PRESET), 'utf8'), BAKERY)); } catch (e) { console.error('preset:', id, (e as Error).message); }

  const here = () => o.apps.list().apps.map((a) => a.id);
  let looked: { token: string; p: Preset; skills: Skill[]; packed: string[]; raw: string } | null = null;
  // What a file holds: the preset, the files of its skills, and the apps that are packed in it, each with a manifest that is whole. Any other file in it is refused.
  const open = (raw: string): { p: Preset; skills: Skill[]; packed: Map<string, { title: string; files: Map<string, Buffer> }> } => {
    const { files } = readPack(raw, 'preset'), p = readPreset((files.get(PRESET) ?? no(`No ${PRESET} in this file`)).toString('utf8'), BAKERY), packed = new Map<string, { title: string; files: Map<string, Buffer> }>(), texts = new Map<string, Record<string, string>>();
    for (const [path, data] of files) {
      if (path === PRESET) continue;
      const [, skill = '', own = ''] = /^skills\/([^/]+)\/(.+)$/.exec(path) ?? [];
      if (own) { if (!p.skills.includes(skill)) no(`"${path.slice(0, 60)}" belongs to no skill of this preset`); const words = data.toString('utf8'); if (!Buffer.from(words, 'utf8').equals(data)) no(`${path} is not plain text`); texts.set(skill, { ...texts.get(skill), [own]: words }); continue; }
      const [, id = '', rest = ''] = /^apps\/([^/]+)\/(.+)$/.exec(path) ?? []; if (!p.apps.includes(id)) no(`"${path.slice(0, 60)}" belongs to no app of this preset`);
      if (!packed.has(id)) packed.set(id, { title: id, files: new Map() }); packed.get(id)!.files.set(rest, data);
    }
    for (const [id, a] of packed) { const m = readManifest((a.files.get(FILE) ?? no(`${id} has no ${FILE}`)).toString('utf8')); if (m.id !== id) no(`${id} is another app inside`); a.title = m.title; writePack('app', a.files); }
    const skills = p.skills.map((n) => { const s = readSkill(texts.get(n) ?? no(`${n} is not in the file`), `The skill ${n}`); return s.name === n ? s : no(`${n} is another skill inside`); });
    return { p, skills, packed };
  };
  const shown = async (p: Preset, raw: string, inside: Record<string, string>, skills: Skill[] = []) => {
    if (p.skills.length !== skills.length) no('Its skills are not in the file');
    const known = { ...Object.fromEntries(p.apps.map((a) => [a, o.apps.title(a)])), ...inside }, gone = p.apps.find((a) => !known[a]); if (gone) no(`${gone} is not in this Bakery and not in the file`);
    await o.setup.fits(p, skills); looked = { token: randomUUID(), p, skills, packed: Object.keys(inside), raw };
    return { token: looked.token, name: p.name, about: p.about, made: madeFor(p.agents), changes: [...changes(p, here(), known), ...(o.setup.came() ? ['Takes out the rules, skills and tools of the setup before'] : [])], words: wordsOf(p, skills), tools: p.tools.map((t) => ({ name: t.name, about: t.about, line: lineOf(t), net: !!t.url, key: !!t.key })) };
  };
  const use = async (token: string) => {
    const l = looked?.token === token ? looked : no('Choose the preset again'), { p } = l; looked = null;
    const had = here(), todo = p.apps.filter((a) => !had.includes(a));
    await o.setup.bring(p, l.skills, token);
    if (l.raw) await put(pack, l.raw); else await rm(pack, { force: true });
    book.before = { recipe: o.recipes.all()['*'] ?? null, prompts: book.prompts, had };
    book.now = { mark: token, name: p.name, apps: p.apps, todo, packed: l.packed };
    if (p.prompts.length) book.prompts = p.prompts;
    await save(); if (p.workflow.length) o.recipes.save(recipeOf(p.workflow));
    return { mark: token, preset: p, todo };
  };
  // The card of the next app. One that is in meanwhile, or that the owner passed over, comes no more.
  const next = async (skip: unknown) => {
    const n = book.now ?? no('No preset is in use'), was = n.todo.length;
    n.todo = n.todo.filter((a) => a !== skip && !here().includes(a)); if (n.todo.length !== was) await save();
    const id = n.todo[0]; if (!id) { await rm(pack, { force: true }); return null; }
    if (!n.packed.includes(id)) return { app: id, left: n.todo.length, card: await o.apps.press({ op: 'look', own: id }) };
    return { app: id, left: n.todo.length, card: await o.apps.press({ op: 'look', pack: writePack('app', open(await readFile(pack, 'utf8')).packed.get(id)!.files) }) };
  };
  // Back to what was: the workflow, the prompts, the rules, skills and tools, and the apps it brought go to the trash with what they kept.
  const back = async () => {
    const n = book.now ?? no('No preset is in use'), b = book.before ?? no('Nothing is kept from before');
    for (const id of here()) if (n.apps.includes(id) && !b.had.includes(id)) await o.apps.press({ op: 'remove', id });
    await o.setup.back(n.mark); if (b.recipe) o.recipes.save(b.recipe); else o.recipes.drop();
    book.prompts = b.prompts; book.now = null; book.before = null; await save(); await rm(pack, { force: true });
    return { mark: n.mark };
  };
  // The owner's own setup as a file. The page says where windows stand and how it looks; the rest is read here. First a list with a tick for each part, then the file with what was left ticked.
  // What holds a path, an address, a mail address or what looks like a key cannot go: no preset with it would be read. What names a project or a machine goes only when the owner ticks it.
  const draft = async (b: any) => {
    const names = await o.names(), all = o.recipes.all(), from = (all['*'] ?? Object.values(all)[0] ?? []).filter((s) => s.kind !== 'check'), windows: any[] = Array.isArray(b?.windows) ? b.windows : [], pins: unknown[] = Array.isArray(b?.look?.pins) ? b.look.pins : [], rows: SaveRow[] = [];
    const row = (k: string, name: string, why = '', note = '', kind = '') => { rows.push({ k, name, on: !why, can: !why || why === NAMED || why === ITS, ...(why ? { why } : {}), ...(note ? { note } : {}), ...(kind ? { kind } : {}) }); };
    const look = { ...b?.look }, sea = typeof look.sea === 'string' ? whyStays(look.sea, names) : ''; if (sea) delete look.sea; delete look.pins; if (b?.look) row('look', 'Look', '', sea && `Without your own sea: ${small(sea)}`);
    if (windows.length) row('windows', 'Windows', '', count(windows.length, 'window'));
    // The Bakery's own apps are one line. Every other one is somebody's own: a line for each, off until it is ticked, with what in its files speaks against it
    const apps = new Map<string, Map<string, Buffer>>(), stay: [string, string][] = [], theirs: string[][] = [], used = (id: string) => [...windows.map((w) => w?.id), ...pins].some((x) => String(x).startsWith(`${id}:`));
    const own: string[] = []; for (const id of here().sort((x, y) => Number(used(y)) - Number(used(x)))) if (!id.startsWith('bakery.')) try { const files = await o.apps.files(id); let worst = ['', '']; for (const [path, data] of files) { const words = data.toString('utf8'), why = Buffer.from(words, 'utf8').equals(data) ? whyAppStays(words, names) : ''; if (why && (!worst[0] || worst[0] === NAMED)) worst = [why, path]; if (why && why !== NAMED) break; } apps.set(id, files); theirs.push([id, ...worst]); } catch (e) { theirs.push([id, (e as Error).message, '']); } else if (own.length >= 20) stay.push([id, 'More than 20 apps']); else { own.push(id); apps.set(id, new Map()); }
    if (own.length) row('apps', 'Apps', '', own.map((id) => o.apps.title(id)).join(', ')); for (const [id, why] of stay) row(`app:${id}`, o.apps.title(id) ?? id, why); for (const [id = '', why = '', path] of theirs) { row(`app:${id}`, o.apps.title(id) ?? id, why, path, 'App'); rows.at(-1)!.on = false; }
    const steps = from.map((s) => { const why = s.words ? whyStays(s.words, names) : ''; return { why, name: s.name, step: { kind: s.kind, name: mayGo(s.name, names) ? s.name : s.kind[0]!.toUpperCase() + s.kind.slice(1), ...(s.words?.trim() && !why ? { words: s.words } : {}) } }; }), cut = steps.filter((s) => s.why);
    if (steps.length) row('workflow', 'Workflow', '', cut.map((s) => `${s.name} without its words: ${small(s.why)}`).join('. ') || steps.map((s) => s.step.name).join(', '));
    const prompts = book.prompts.filter((q) => mayGo(q.title, names) && mayGo(q.text, names)); if (prompts.length) row('prompts', 'First prompts', '', prompts.map((q) => q.title).join(', '));
    // one that is the owner's own may hold more than a file may: the reader of files has the last word
    const why = (words: string, strict: () => unknown): string => { const w = whyStays(words, names); if (w && w !== NAMED) return w; try { strict(); return w; } catch (e) { return (e as Error).message; } };
    const mine = o.setup.list(), skills = new Map((await o.setup.skills()).map((s) => [s.name, s]));
    for (const r of mine.rules) row(`rule:${r.id}`, r.title, why(`${r.title}\n${r.text}`, () => readRule({ title: r.title, text: r.text })), '', 'Rule');
    for (const [name, s] of skills) row(`skill:${name}`, name, why([s.about, ...Object.entries(s.files).flat()].join('\n'), () => readSkill(s.files)), '', 'Skill');
    const tool = (t: (typeof mine.tools)[number]) => ({ name: t.name, ...(t.about ? { about: t.about } : {}), ...(t.npm ? { npm: t.npm, args: t.args } : { url: t.url }), ...(t.key ? { key: true } : {}) });
    for (const t of mine.tools) row(`tool:${t.name}`, t.name, why([t.name, t.about, ...(t.args ?? [])].join('\n'), () => readTool(tool(t))) || (t.url ? (mayGo(t.url.replace(/^https:\/\//, '').replaceAll('/', ' '), names) ? ITS : NAMED) : ''), t.url ?? [t.npm, ...t.args ?? []].join(' '), 'Tool');
    return { rows, apps, windows, pins, look, steps, prompts, mine, skills, tool };
  };
  const mine = async (b: any) => {
    const d = await draft(b), on = new Set(d.rows.filter((r) => r.can && (Array.isArray(b.ticks) ? b.ticks.includes(r.k) : r.on)).map((r) => r.k)), apps = [...d.apps.keys()].filter((id) => on.has(id.startsWith('bakery.') ? 'apps' : `app:${id}`));
    const of = (id: unknown) => { const a = String(id).split(':'); return a.length < 2 || apps.includes(a[0]!); }, pins = d.pins.filter(of), skills = [...d.skills.values()].filter((s) => on.has(`skill:${s.name}`));
    const text = JSON.stringify({ name: String(b?.name ?? '').trim(), bakery: `>=${BAKERY}`, agents: await o.agents(), apps, ...(on.has('windows') ? { windows: d.windows.filter((w) => of(w?.id)) } : {}), ...(on.has('look') ? { look: { ...d.look, ...(b.look?.pins ? { pins } : {}) } } : {}), ...(on.has('windows') && b?.baker ? { baker: b.baker } : {}),
      ...(on.has('workflow') ? { workflow: d.steps.map((s) => s.step) } : {}), ...(on.has('prompts') ? { prompts: d.prompts } : {}), rules: d.mine.rules.filter((r) => on.has(`rule:${r.id}`)).map(({ title, text: words }) => ({ title, text: words })),
      // the name at the top of SKILL.md is the one that goes: here a skill may have got another, beside one of the same name
      skills: skills.map((s) => readSkill(s.files).name), tools: d.mine.tools.filter((t) => on.has(`tool:${t.name}`)).map(d.tool) }, null, 1);
    const p = readPreset(text, BAKERY), files = new Map<string, Buffer>([[PRESET, Buffer.from(text)]]);
    for (const id of apps) for (const [path, data] of d.apps.get(id)!) files.set(`apps/${id}/${path}`, data);
    for (const s of skills) for (const [path, words] of Object.entries(s.files)) files.set(`skills/${readSkill(s.files).name}/${path}`, Buffer.from(words));
    const file = writePack('preset', files); open(file);   // what we write, another Bakery can read
    return { name: `${p.name.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'my-setup'}${END}`, text: file };
  };
  let queue: Promise<unknown> = Promise.resolve();
  const turn = <T>(f: () => T | Promise<T>): Promise<T> => { const p = queue.then(f, f); queue = p.catch(() => {}); return p; };
  return {
    list: (): PresetList => ({ list: [...own].map(([id, p]) => ({ id, name: p.name, about: p.about })), now: book.now && { mark: book.now.mark, name: book.now.name, todo: book.now.todo }, prompts: book.prompts, setup: o.setup.list() }),
    press: (b: any): Promise<unknown> => turn<unknown>(async () => {
      if (b?.op === 'look' && typeof b.pack === 'string') { const { p, packed, skills } = open(b.pack); return shown(p, b.pack, Object.fromEntries([...packed].map(([id, a]) => [id, a.title])), skills); }
      if (b?.op === 'look') return shown(own.get(String(b.id)) ?? no('No such preset'), '', {});
      if (b?.op === 'use') return use(String(b.token ?? ''));
      if (b?.op === 'next') return next(b.skip);
      if (b?.op === 'back') return back();
      if (b?.op === 'parts') return (await draft(b)).rows;
      if (b?.op === 'save') return mine(b);
      if (SETUP_OPS.includes(b?.op)) return o.setup.press(b);
      return no('No such call');
    }),
  };
}
export type Presets = Awaited<ReturnType<typeof presetsIn>>;

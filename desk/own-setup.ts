// The rules, skills and tools every agent the Bakery starts goes by: the owner's own, and those a preset brought. The engine reads them at each start of a chat (engine/server/setups.ts).
//   DATA/setup/setup.json      the list, and what stood there before the preset in use
//   DATA/setup/skills/<name>   the files of each skill: the only folder in here that an agent behind a fence can read
//   DATA/setup/old/<name>      the skills that came with the preset before this one, for the way back
// A tool is off until the owner pressed the card that shows its line, and is off again when it was changed. What a file brings is marked with the use it came by, so going back takes all of it.
import { randomUUID } from 'node:crypto';
import { mkdir, readdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { MOST, plain, readRule, readSkill, readTool, textsOf } from '../client/preset-core.ts';
import type { Preset, Rule, Skill, Tool } from '../client/preset-core.ts';
import { lineOf, ownAt } from './engine/server/setups.ts';
import type { Handed } from './engine/server/setups.ts';

interface Came { came?: string }
type KeptRule = Rule & Came & { id: string }; type KeptSkill = Came & { name: string; about: string }; type KeptTool = Tool & Came & { on: boolean };
interface Lists { rules: KeptRule[]; skills: KeptSkill[]; tools: KeptTool[] }
interface Book extends Lists { v: 1; desk: string; at: number; before: Lists | null }
export interface SetupList { rules: { id: string; title: string; text: string; came: boolean }[]; skills: { name: string; about: string; came: boolean }[]; tools: (Tool & { line: string; on: boolean; came: boolean })[] }
const no = (why: string): never => { throw new Error(why); };
const none = (): Lists => ({ rules: [], skills: [], tools: [] });
const bare = ({ name, about, npm, args, url, key }: Tool): Tool => ({ name, about, ...(npm ? { npm, args: args ?? [] } : { url }), ...(key ? { key } : {}) });
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const sorted = (f: Record<string, string>) => Object.entries(f).sort(([a], [b]) => (a < b ? -1 : 1));
// A name nobody has yet: one's own of the same name stays as it is.
const free = (name: string, taken: readonly string[]): string => { for (let i = 1; ; i++) { const n = i === 1 ? name : `${name.slice(0, 37)}-${i}`; if (!taken.includes(n)) return n; } };

export async function setupIn(data: string) {
  const at = ownAt(data), file = join(at, 'setup.json'), skills = join(at, 'skills'), old = join(at, 'old');
  const book: Book = await readFile(file, 'utf8').then((t) => { const b = JSON.parse(t); return b?.v === 1 && [b.rules, b.skills, b.tools].every(Array.isArray) ? b : no(`${file} is not readable`); }, (e) => { if (e.code !== 'ENOENT') throw e; return { v: 1, desk: randomUUID(), at: 0, ...none(), before: null }; });
  const save = async () => { book.at = Math.max(Date.now(), book.at + 1); await mkdir(at, { recursive: true, mode: 0o700 }); await writeFile(`${file}.new`, JSON.stringify(book, null, 1), { mode: 0o600 }); await rename(`${file}.new`, file); };
  const filesOf = async (name: string, from = skills, path = '', out: Record<string, string> = {}): Promise<Record<string, string>> => { for (const e of await readdir(join(from, name, path), { withFileTypes: true })) { const p = path ? `${path}/${e.name}` : e.name; if (e.isDirectory()) await filesOf(name, from, p, out); else if (e.isFile()) out[p] = await readFile(join(from, name, p), 'utf8'); } return out; };
  const skillOf = async (s: KeptSkill): Promise<Skill> => ({ name: s.name, about: s.about, files: await filesOf(s.name) });
  // All of it is there, or the one from before: it is written beside and takes the place at once.
  const write = async (name: string, files: Record<string, string>) => {
    const fresh = join(at, `new-${randomUUID()}`); try { for (const [p, t] of Object.entries(files)) { await mkdir(dirname(join(fresh, p)), { recursive: true, mode: 0o700 }); await writeFile(join(fresh, p), t, { mode: 0o600, flag: 'wx' }); }
      await mkdir(skills, { recursive: true, mode: 0o700 }); await rm(join(skills, name), { recursive: true, force: true }); await rename(fresh, join(skills, name)); } finally { await rm(fresh, { recursive: true, force: true }); }
  };
  // What of a preset is not here yet as one's own, by names nobody has. It throws when there would be too many.
  const fresh = async (p: Pick<Preset, 'rules' | 'tools'>, its: readonly Skill[]) => {
    const mine = { rules: book.rules.filter((r) => !r.came), skills: book.skills.filter((s) => !s.came), tools: book.tools.filter((t) => !t.came) }, own = await Promise.all(mine.skills.map(skillOf));
    const rules = p.rules.filter((r) => !mine.rules.some((m) => m.title === r.title && m.text === r.text)), tools = p.tools.filter((t) => !mine.tools.some((m) => same(bare(m), bare(t))));
    const more = its.filter((s) => !own.some((m) => m.name === s.name && same(sorted(m.files), sorted(s.files))));
    for (const [n, had, k] of [[rules, mine.rules, 'rules'], [more, mine.skills, 'skills'], [tools, mine.tools, 'tools']] as const) if (n.length + had.length > MOST[k]) no(`With your own that is more than ${MOST[k]} ${k}. Remove some first`);
    return { mine, rules, skills: more, tools };
  };
  const ask = new Map<string, string>();   // the card that is up: its token, and the tool word for word as it was shown

  return {
    list: (): SetupList => ({ rules: book.rules.map(({ came, ...r }) => ({ ...r, came: !!came })), skills: book.skills.map(({ came, ...s }) => ({ ...s, came: !!came })), tools: book.tools.map((t) => ({ ...bare(t), on: t.on, line: lineOf(t), came: !!t.came })) }),
    skills: (): Promise<Skill[]> => Promise.all(book.skills.map(skillOf)),
    came: (): boolean => [...book.rules, ...book.skills, ...book.tools].some((x) => x.came),
    fits: async (p: Preset, its: readonly Skill[]): Promise<void> => { await fresh(p, its); },
    // What a preset brings takes the place of what the one before it brought; that is kept for the way back. Every tool comes switched off.
    async bring(p: Preset, its: readonly Skill[], mark: string): Promise<void> {
      const f = await fresh(p, its), gone = { rules: book.rules.filter((r) => r.came), skills: book.skills.filter((s) => s.came), tools: book.tools.filter((t) => t.came) };
      if (![f.rules, f.skills, f.tools, gone.rules, gone.skills, gone.tools].some((l) => l.length)) { if (book.before) { book.before = null; await save(); } return; }
      await rm(old, { recursive: true, force: true }); await mkdir(old, { recursive: true, mode: 0o700 }); for (const s of gone.skills) await rename(join(skills, s.name), join(old, s.name));
      Object.assign(book, f.mine, { before: gone });
      for (const r of f.rules) book.rules.push({ id: randomUUID(), ...r, came: mark });
      for (const s of f.skills) { const name = free(s.name, book.skills.map((x) => x.name)); await write(name, s.files); book.skills.push({ name, about: s.about, came: mark }); }
      for (const t of f.tools) book.tools.push({ ...bare(t), name: free(t.name, book.tools.map((x) => x.name)), on: false, came: mark });
      await save();
    },
    async back(mark: string): Promise<void> {
      const b = book.before ?? none(), gone = book.skills.filter((s) => s.came === mark), had = [book.rules, book.skills, book.tools].some((l) => l.some((x) => x.came === mark)); if (!had && !book.before) return;
      book.rules = [...book.rules.filter((r) => r.came !== mark), ...b.rules]; book.skills = book.skills.filter((s) => s.came !== mark); for (const s of gone) await rm(join(skills, s.name), { recursive: true, force: true });
      for (const s of b.skills) { const name = free(s.name, book.skills.map((x) => x.name)); await mkdir(skills, { recursive: true, mode: 0o700 }); await rename(join(old, s.name), join(skills, name)); book.skills.push({ ...s, name }); }
      book.tools = book.tools.filter((t) => t.came !== mark); for (const t of b.tools) book.tools.push({ ...t, name: free(t.name, book.tools.map((x) => x.name)) });
      book.before = null; await rm(old, { recursive: true, force: true }); await save();
    },
    // For the engines of the owner's other machines. null: there never was one here, so nothing is said.
    handed: async (): Promise<Handed | null> => (book.at ? { desk: book.desk, at: book.at, rules: book.rules.map(({ title, text }) => ({ title, text })), skills: await Promise.all(book.skills.map(skillOf)), tools: book.tools.map((t) => ({ ...bare(t), on: t.on })) } : null),
    changed: (): number => book.at,
    async press(b: any): Promise<unknown> {
      const tool = () => book.tools.find((t) => t.name === b.name) ?? no('No such tool');
      if (b.op === 'rule') {
        const r = readRule({ title: b.title, text: b.text }, 'The rule', true), was = book.rules.find((x) => x.id === b.id); if (book.rules.some((x) => x !== was && x.title === r.title)) no('A rule has this title already');
        if (was) Object.assign(was, r); else { if (book.rules.length >= MOST.rules) no(`More than ${MOST.rules} rules`); book.rules.push({ id: randomUUID(), ...r }); } await save(); return null;
      }
      if (b.op === 'rule-drop') { book.rules = book.rules.filter((r) => r.id !== b.id); await save(); return null; }
      if (b.op === 'skill') {   // the files of a folder; one of the same name is the same skill, changed
        const s = readSkill(b.files && typeof b.files === 'object' ? b.files : {}, 'The skill', true), i = book.skills.findIndex((x) => x.name === s.name); if (i < 0 && book.skills.length >= MOST.skills) no(`More than ${MOST.skills} skills`);
        await write(s.name, s.files); const kept = { name: s.name, about: s.about }; if (i < 0) book.skills.push(kept); else book.skills[i] = { ...kept, ...(book.skills[i]!.came ? { came: book.skills[i]!.came } : {}) }; await save(); return { name: s.name };
      }
      if (b.op === 'skill-read') return textsOf(await skillOf(book.skills.find((s) => s.name === b.name) ?? no('No such skill')));
      if (b.op === 'skill-drop') { if (!book.skills.some((s) => s.name === b.name)) return null; book.skills = book.skills.filter((s) => s.name !== b.name); await save(); await rm(join(skills, b.name), { recursive: true, force: true }); return null; }
      if (b.op === 'tool') {   // what: one https address, or a package with its version and what it is given
        const [first = '', ...args] = plain(b.what, 'The tool', 1500).trim().split(/\s+/), t = readTool({ name: b.name, ...(typeof b.about === 'string' && b.about.trim() ? { about: b.about.trim() } : {}), ...(/^https?:/i.test(first) && !args.length ? { url: first } : { npm: first, args }) }, 'The tool', true), i = book.tools.findIndex((x) => x.name === b.was);
        if (book.tools.some((x, n) => n !== i && x.name === t.name)) no('A tool has this name already'); if (i < 0 && book.tools.length >= MOST.tools) no(`More than ${MOST.tools} tools`);
        const was = book.tools[i], next = { ...t, ...(was?.key && was.npm === t.npm && was.url === t.url ? { key: true } : {}), on: false, ...(was?.came ? { came: was.came } : {}) }; if (was) book.tools[i] = next; else book.tools.push(next); await save(); return null;
      }
      if (b.op === 'tool-look') { const t = tool(); if (t.key) no('It needs a key. That does not work yet'); const token = randomUUID(); ask.clear(); ask.set(token, JSON.stringify(bare(t))); return { token, name: t.name, about: t.about, line: lineOf(t), net: !!t.url }; }
      if (b.op === 'tool-on') { const was = ask.get(String(b.token)); ask.clear(); const t = book.tools.find((x) => was === JSON.stringify(bare(x))) ?? no('Look at the tool again'); if (t.key) no('It needs a key. That does not work yet'); t.on = true; await save(); return null; }
      if (b.op === 'tool-off') { tool().on = false; await save(); return null; }
      if (b.op === 'tool-drop') { book.tools = book.tools.filter((t) => t.name !== b.name); await save(); return null; }
      return no('No such call');
    },
  };
}
export const SETUP_OPS: readonly string[] = ['rule', 'rule-drop', 'skill', 'skill-read', 'skill-drop', 'tool', 'tool-look', 'tool-on', 'tool-off', 'tool-drop'];
export type OwnSetup = Awaited<ReturnType<typeof setupIn>>;
// Hands the setup to the engines of the owner's other machines: as soon as it changed, and now and then again for one that was away or is new.
export function handSetup(setup: Pick<OwnSetup, 'handed' | 'changed'>, hosts: () => Promise<string[]>, call: (host: string, h: Handed) => Promise<unknown>, every = 5000): () => void {
  const told = new Map<string, { at: number; next: number }>(); let on = false;
  const t = setInterval(async () => {
    const at = setup.changed(); if (on || !at) return; on = true;
    try { for (const host of await hosts()) { const h = told.get(host); if (!h || h.at !== at || Date.now() > h.next) await call(host, (await setup.handed())!).then(() => told.set(host, { at, next: Date.now() + 600_000 }), () => told.set(host, { at, next: Date.now() + 60_000 })); } } catch { /* the next look */ } finally { on = false; }
  }, every); t.unref(); return () => clearInterval(t);
}

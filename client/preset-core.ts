// bakery-preset.json: a whole setup as one file. Which apps, where windows and tiles stand, the sea and the look, the workflow for new work, and first prompts, and what agents go by: rules, skills and tools.
// Read as strictly as an app's manifest (desk/app-manifest.ts): a word that is not known is refused, never passed over, so what is shown before it is used is all it does.
// It cannot name a right, a key, a sign-in, a chat, a project, an address or a path: there is no word for one, and words that hold an address, a path or a key are refused.
// One address may stand in it, as the whole of a tool. A tool has no word for "on": only a press on its card turns it on (desk/own-setup.ts).
// No DOM and no disk in here: the desk (desk/presets.ts), the page and the checks read with the same function.
import { WORLDS } from './world/worlds/list.ts';
export const PRESET = 'bakery-preset.json';
// The desk's own windows and tiles a preset may place, by their ids in registry.ts (preset.check.ts holds the two together). The space panel is not one: it shows a chat.
export const WINDOWS = ['needs', 'today', 'jobs', 'toolkit', 'keys', 'machines', 'mods', 'map', 'agents', 'terminal', 'docs', 'sheets', 'data', 'boards', 'slides', 'solids', 'designs', 'notepad', 'sonar', 'bomb', 'scenes', 'urchins', 'status', 'crawler'] as const;
export const SCENES = ['reef', 'city', 'liner', ...WORLDS.map((w) => w.id)];
const KINDS = ['plan', 'build', 'review', 'you', 'commit'] as const;   // SCENES are there without words; no step with a command of the shell

// id: a window of the desk's own, or <app>:<window>. x, y, w, h: of the free desk (what the sidebar and the Baker leave), in percent, so one file fits every screen. Without w and h it has its own size.
export interface PlaceOf { id: string; x: number; y: number; w?: number; h?: number }
export interface Look { scene?: string; sea?: string; time?: 'now' | 'day' | 'dusk' | 'night'; win?: 'glass' | 'paper'; ground?: 'solid' | 'glass'; text?: 'plain' | 'pixel'; marks?: 'bakery' | 'christmas'; calm?: boolean; fish?: boolean; pins?: string[] }   // sea: the words of a scene of one's own, in place of scene
export interface Step { kind: (typeof KINDS)[number]; name: string; words?: string }
export interface Prompt { title: string; text: string }
export interface Rule { title: string; text: string }
// npm: a package with its exact version, and args. url: one https address. key: it needs a sign-in or a key, so it stays off.
export interface Tool { name: string; about: string; npm?: string; args?: string[]; url?: string; key?: boolean }
export interface Preset { name: string; about: string; bakery: string; agents: string[]; apps: string[]; windows: PlaceOf[]; look: Look; baker: '' | 'dock' | 'away'; workflow: Step[]; prompts: Prompt[]; rules: Rule[]; skills: string[]; tools: Tool[] }
// The agent programs the Bakery knows, by the names it starts them with. A preset only says which ones it was made for.
export const AGENTS: Record<string, string> = { claude: 'Claude Code', codex: 'Codex', grok: 'Grok', omp: 'Oh My Pi', antigravity: 'Gemini', copilot: 'Copilot', opencode: 'OpenCode', pi: 'Pi' };
// How much at most, in a file and on a desk. Every chat is told all rules and the line of each skill, so those are few; a skill's own text is read only when it fits.
export const MOST = { rules: 12, title: 60, rule: 1500, skills: 12, about: 300, files: 20, file: 60_000, skill: 200_000, tools: 8, args: 12, arg: 100 } as const;

const no = (why: string): never => { throw new Error(why); };
const obj = (v: unknown, at: string, keys: readonly string[]): Record<string, unknown> => {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) return no(`${at} is not an object`);
  for (const k of Object.keys(v)) if (!keys.includes(k)) no(`${at}: "${k.slice(0, 40)}" is not known`);
  return v as Record<string, unknown>;
};
// An address, a path or a mail address: nothing a preset may carry from one person to another.
// Each of these runs over a stranger's text in the desk's only thread, so none may start a long run again at each of its letters: what stands before the @ or the :// is looked at for one letter only.
const MAIL = /[\w.+-]@[\w-]+\.\w/i, ADDRESS = /[a-z0-9+.-]:\/\/|\bwww\.|\b\d{1,3}(\.\d{1,3}){3}\b/i, PATH = /(^|[\s"'`(=:,])(~|\.\.?)?\/[\w.-]|\b[a-z]:\\|\\\\\w/i;
// What looks like a key: the makers' own beginnings, a private key, a name such as token with a value after it, or one long run of letters and digits mixed.
const KEY = /\b(sk-|xai-|gh[pousr]_|github_pat_|AKIA|ASIA|xox[abposr]-|AIza|glpat-|npm_)[\w-]{10}|-----BEGIN|\beyJ[\w-]{16}|\bbearer\s+[\w.~+/=-]{12}|(api[_-]?key|token|secret|passw(or)?d)["']?\s*[=:]\s*["']?[^\s"'<{$]{8}|\b(?=[a-z]*\d)(?=\d*[a-z])(?=(?:[a-z]*\d){4})[a-z0-9]{32,}\b/i;
export const holdsPlace = (s: string): boolean => MAIL.test(s) || ADDRESS.test(s) || PATH.test(s);
// Characters a reader does not see: what stands there would be told to an agent and not shown to the person. A tab and a line's end are the only ones a text of several lines may have.
const HIDDEN = /[\u0000-\u0008\u000b-\u001f\u007f-\u009f\u00ad\u034f\u061c\u115f\u1160\u17b4\u17b5\u180b-\u180f\u200b-\u200f\u2028-\u202e\u2060-\u206f\u2800\u3164\ufe00-\ufe0e\ufeff\uffa0\ufff0-\ufffb]|[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]|\udb40[\udc00-\uddff]/;
const text = (v: unknown, at: string, max: number, lines = false): string => { const s = plain(v, at, max, lines); return holdsPlace(s) ? no(`${at} holds an address or a path`) : KEY.test(s) ? no(`${at} holds what looks like a key`) : s; };
// The same for what stays here: one's own rules and skills may name a path or an address. Nothing hidden in them either.
export const plain = (v: unknown, at: string, max: number, lines = false): string => {
  if (typeof v !== 'string' || !v.trim()) return no(`${at} is missing or not right`); if (v.length > max) return no(`${at} is longer than ${max} letters`);
  return HIDDEN.test(v) || (!lines && /[\t\n]/.test(v)) ? no(`${at} is not right: hidden characters`) : v;
};
const list = (v: unknown, at: string, max: number): unknown[] => (v === undefined ? [] : Array.isArray(v) && v.length <= max ? v : no(`${at} is not a list of ${max} at most`));
const one = <T extends string>(v: unknown, at: string, of: readonly T[]): T => (of.includes(v as T) ? v as T : no(`${at}: "${String(v).slice(0, 40)}" is not known`));
const flag = (v: unknown, at: string): boolean => (typeof v === 'boolean' ? v : no(`${at} is not true or false`));
const part = (v: unknown, at: string, least: number): number => (typeof v === 'number' && v >= least && v <= 100 ? Math.round(v * 10) / 10 : no(`${at} is not a number from ${least} to 100`));
const once = (l: string[], at: string): string[] => (new Set(l).size === l.length ? l : no(`${at} names one twice`));
const APP = /^[a-z][a-z0-9-]{0,30}\.[a-z][a-z0-9-]{0,30}$/, PAGE = /^([a-z][a-z0-9-]{0,30}\.[a-z][a-z0-9-]{0,30}):([a-z][a-z0-9_-]{0,40})$/;

export function readPreset(raw: string, bakery = '1.0.0'): Preset {
  if (raw.length > 200_000) no(`${PRESET} is too long`);
  let v: unknown; try { v = JSON.parse(raw); } catch { no(`${PRESET} is not JSON`); }
  const p = obj(v, PRESET, ['name', 'about', 'bakery', 'agents', 'apps', 'windows', 'look', 'baker', 'workflow', 'prompts', 'rules', 'skills', 'tools']);
  const need = typeof p.bakery === 'string' && /^>=\d{1,4}\.\d{1,4}\.\d{1,4}$/.test(p.bakery) ? p.bakery : no('bakery is missing or not right');
  if (newer(need.slice(2), bakery)) no(`It needs Bakery ${need.slice(2)}`);
  const apps = once(list(p.apps, 'apps', 20).map((a) => (typeof a === 'string' && APP.test(a) ? a : no('apps: one is not the id of an app'))), 'apps');
  const its = (id: unknown, at: string): string => { const s = typeof id === 'string' ? id : '', a = PAGE.exec(s)?.[1]; return (WINDOWS as readonly string[]).includes(s) || (a && apps.includes(a)) ? s : no(`${at}: "${s.slice(0, 60)}" is no window of the desk or of its apps`); };
  const windows = list(p.windows, 'windows', 24).map((x, i): PlaceOf => {
    const at = `windows ${i + 1}`, w = obj(x, at, ['id', 'x', 'y', 'w', 'h']); if ((w.w === undefined) !== (w.h === undefined)) no(`${at}: w and h go together`);
    return { id: its(w.id, at), x: part(w.x, `${at} x`, 0), y: part(w.y, `${at} y`, 0), ...(w.w === undefined ? {} : { w: part(w.w, `${at} w`, 5), h: part(w.h, `${at} h`, 5) }) };
  });
  once(windows.map((w) => w.id), 'windows');
  const l = obj(p.look ?? {}, 'look', ['scene', 'sea', 'time', 'win', 'ground', 'text', 'marks', 'calm', 'fish', 'pins']), look: Look = {};
  if (l.scene !== undefined && l.sea !== undefined) no('look: scene or sea, not both');
  if (l.scene !== undefined) look.scene = one(l.scene, 'look.scene', SCENES);
  if (l.sea !== undefined) look.sea = /^[a-z0-9 -]{3,60}$/i.test(text(l.sea, 'look.sea', 60)) ? (l.sea as string).trim() : no('look.sea is a few plain words');
  if (l.time !== undefined) look.time = one(l.time, 'look.time', ['now', 'day', 'dusk', 'night'] as const);
  if (l.win !== undefined) look.win = one(l.win, 'look.win', ['glass', 'paper'] as const);
  if (l.ground !== undefined) look.ground = one(l.ground, 'look.ground', ['solid', 'glass'] as const);
  if (l.text !== undefined) look.text = one(l.text, 'look.text', ['plain', 'pixel'] as const);
  if (l.marks !== undefined) look.marks = one(l.marks, 'look.marks', ['bakery', 'christmas'] as const);
  if (l.calm !== undefined) look.calm = flag(l.calm, 'look.calm');
  if (l.fish !== undefined) look.fish = flag(l.fish, 'look.fish');
  if (l.pins !== undefined) look.pins = once(list(l.pins, 'look.pins', 12).map((x) => (x === 'baker' ? x : its(x, 'look.pins'))), 'look.pins');
  const workflow = list(p.workflow, 'workflow', 12).map((x, i): Step => { const at = `workflow ${i + 1}`, s = obj(x, at, ['kind', 'name', 'words']); return { kind: one(s.kind, `${at} kind`, KINDS), name: text(s.name, `${at} name`, 40), ...(s.words === undefined ? {} : { words: text(s.words, `${at} words`, 4000, true) }) }; });
  if (workflow.length && (workflow.filter((s) => s.kind === 'build').length !== 1 || workflow.filter((s) => s.kind === 'you').length !== 1 || workflow.filter((s) => s.kind === 'commit').length !== 1 || workflow.at(-2)?.kind !== 'you' || workflow.at(-1)?.kind !== 'commit')) no('workflow: one build, then you, then commit');
  const prompts = list(p.prompts, 'prompts', 8).map((x, i): Prompt => { const at = `prompts ${i + 1}`, q = obj(x, at, ['title', 'text']); return { title: text(q.title, `${at} title`, 40), text: text(q.text, `${at} text`, 2000, true) }; });
  once(prompts.map((q) => q.title), 'prompts');
  const agents = once(list(p.agents, 'agents', 8).map((x) => one(x, 'agents', Object.keys(AGENTS))), 'agents');
  const rules = list(p.rules, 'rules', MOST.rules).map((x, i) => readRule(x, `rules ${i + 1}`)); once(rules.map((q) => q.title), 'rules');
  const skills = once(list(p.skills, 'skills', MOST.skills).map((x) => (typeof x === 'string' && NAME.test(x) ? x : no('skills: one is not the name of a skill'))), 'skills');
  const tools = list(p.tools, 'tools', MOST.tools).map((x, i) => readTool(x, `tools ${i + 1}`)); once(tools.map((t) => t.name), 'tools');
  return { agents, rules, skills, tools, name: text(p.name, 'name', 40), about: p.about === undefined ? '' : text(p.about, 'about', 120), bakery: need, apps, windows, look, baker: p.baker === undefined ? '' : one(p.baker, 'baker', ['dock', 'away'] as const), workflow, prompts };
}
const newer = (a: string, b: string): boolean => { const [x, y] = [a, b].map((s) => s.split('.').map(Number)) as [number[], number[]]; for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i]! > y[i]!; return false; };

// ---- what agents go by. mine: the owner's own, which stays here and may hold a path or an address
export const NAME = /^[a-z][a-z0-9-]{0,39}$/;
export function readRule(v: unknown, at = 'The rule', mine = false): Rule { const r = obj(v, at, ['title', 'text']), t = mine ? plain : text; return { title: t(r.title, `${at}: its title`, MOST.title), text: t(r.text, `${at}: its text`, MOST.rule, true) }; }
const PACKAGE = /^(@[a-z0-9][\w.-]{0,60}\/)?[a-z0-9][\w.-]{0,80}@\d{1,6}\.\d{1,6}\.\d{1,6}(-[0-9a-z.-]{1,40})?$/;
// One https address and nothing that could carry a key or lead into somebody's own network: no name or password in it, no question mark, no number for a host, no name that only a network at home knows.
function address(v: unknown, at: string, mine: boolean): string {
  const s = plain(v, at, 300); let u: URL; try { u = new URL(s); } catch { return no(`${at} is not an https address`); }
  if (u.protocol !== 'https:' || u.username || u.password || /[?#@\\\s]/.test(s)) no(`${at} is not a plain https address`);
  if (!mine && (!/^([a-z0-9-]+\.)+[a-z][a-z0-9-]+$/.test(u.hostname) || /\.(local|internal|lan|home|arpa|localhost|test|ts\.net)$/.test(u.hostname))) no(`${at} is an address of somebody's own network`);
  return KEY.test(s) ? no(`${at} holds what looks like a key`) : u.href;
}
export function readTool(v: unknown, at = 'The tool', mine = false): Tool {
  const t = obj(v, at, ['name', 'about', 'npm', 'args', 'url', 'key']), name = typeof t.name === 'string' && NAME.test(t.name) ? t.name : no(`${at}: its name has small letters, digits and - only`);
  if ((t.npm === undefined) === (t.url === undefined)) no(`${at}: npm or url, one of them`); if (t.url !== undefined && t.args !== undefined) no(`${at}: an address takes no args`);
  const args = list(t.args, `${at} args`, MOST.args).map((a) => {   // each is given as it is, never to a shell
    const s = (mine ? plain : text)(a, `${at} args`, MOST.arg); if (!/^[\w@%+=:,./~-]+$/.test(s)) no(`${at} args: letters, digits and @%+=:,./~- only`);
    return KEY.test(s) || /(^|[-_])(api-?key|key|token|secret|password|passwd|auth|credentials?|bearer)([-_=]|$)/i.test(s) ? no(`${at} args hold what looks like a key`) : s;
  });
  return { name, about: t.about === undefined ? '' : (mine ? plain : text)(t.about, `${at}: what it does`, MOST.about), ...(t.npm !== undefined ? { npm: typeof t.npm === 'string' && PACKAGE.test(t.npm) ? t.npm : no(`${at}: a package with its exact version, such as name@1.2.3`), args } : { url: address(t.url, `${at}: its address`, mine) }), ...(t.key !== undefined && flag(t.key, `${at} key`) ? { key: true } : {}) };
}
// A skill: Markdown and plain text, SKILL.md with its name and what it is for at the top. No agent program loads it, so any other word up there has no effect; all of it is shown.
export interface Skill { name: string; about: string; files: Record<string, string> }
export function readSkill(files: Record<string, unknown>, at = 'The skill', mine = false): Skill {
  const all = Object.entries(files), out: Record<string, string> = {}, seen = new Set<string>(); let size = 0;
  if (all.length > MOST.files) no(`${at} has more than ${MOST.files} files`);
  for (const [path, v] of all) {
    if (path.length > 120 || !/^([\w-][\w. -]*\/){0,3}[\w-][\w. -]*\.(md|txt)$/i.test(path) || /[. ]\//.test(path)) no(`${at}: ${path.slice(0, 60)} is not Markdown or plain text`);
    if (seen.has(path.toLowerCase())) no(`${at}: ${path} is in it twice`); seen.add(path.toLowerCase());
    const s = typeof v === 'string' ? v.replace(/^\ufeff/, '').replace(/\r\n/g, '\n') : '', words = (mine ? plain : text)(s, `${at}: ${path}`, MOST.file, true); if ((size += words.length) > MOST.skill) no(`${at} is longer than ${MOST.skill} letters`); out[path] = words;
  }
  const head = /^---\n([\s\S]*?)\n---(\n|$)/.exec(Object.hasOwn(out, 'SKILL.md') ? out['SKILL.md']! : no(`${at} has no SKILL.md`))?.[1]?.split('\n') ?? no(`${at}: SKILL.md says no name and description at its top`);
  const word = (k: string): string => {   // one line, in quotes or not, or the lines that stand further in under it
    const i = head.findIndex((l) => l.startsWith(`${k}:`)); if (i < 0) return ''; const first = head[i]!.slice(k.length + 1).trim(), more: string[] = []; for (let n = i + 1; n < head.length && /^(\s+\S|\s*$)/.test(head[n]!); n++) more.push(head[n]!.trim());
    return [/^[|>][+-]?$/.test(first) ? '' : first.replace(/^(["'])(.*)\1$/, '$2'), ...more].filter(Boolean).join(' ').trim();
  };
  const name = word('name'); if (!NAME.test(name)) no(`${at}: its name has small letters, digits and - only`);
  return { name, about: (mine ? plain : text)(word('description'), `${at}: its description`, MOST.about), files: out };
}

// ---- where its windows stand on this desk
export interface Area { w: number; h: number; left: number }
const GAP = 8;
// The frame in px. A window keeps a small gap to the next one and is never smaller than it can be used; what would stand over an edge is pushed back in.
export function frameOn(p: PlaceOf, own: { w: number; h: number }, a: Area): { x: number; y: number; w: number; h: number } {
  const W = Math.max(200, a.w - a.left), H = Math.max(120, a.h), w = Math.min(W, p.w === undefined ? own.w : Math.max(200, Math.round(W * p.w / 100) - GAP)), h = Math.min(H, p.h === undefined ? own.h : Math.max(120, Math.round(H * p.h / 100) - GAP));
  return { x: a.left + Math.max(0, Math.min(Math.round(W * p.x / 100), W - w)), y: Math.max(0, Math.min(Math.round(H * p.y / 100), H - h)), w, h };
}
// And back: where a window stands, for Save my setup.
export function placeOn(id: string, f: { x: number; y: number; w: number; h: number }, a: Area, sized: boolean): PlaceOf {
  const W = Math.max(200, a.w - a.left), H = Math.max(120, a.h), r = (n: number, least: number) => Math.min(100, Math.max(least, Math.round(n * 1000) / 10));
  return { id, x: r((f.x - a.left) / W, 0), y: r(f.y / H, 0), ...(sized ? { w: r((f.w + GAP) / W, 5), h: r((f.h + GAP) / H, 5) } : {}) };
}

// Words of one's own that go into a preset: why some stay here, in a few words, or '' for those that may go.
export const NAMED = 'Names a project or a machine';   // the only reason a person may overrule: a project can have an everyday word for its name
export const whyStays = (s: string, names: readonly string[]): string => (MAIL.test(s) ? 'Holds a mail address' : ADDRESS.test(s) ? 'Holds an address' : PATH.test(s) ? 'Holds a path' : KEY.test(s) ? 'Looks like it holds a key' : names.some((n) => n.trim().length > 2 && s.toLowerCase().includes(n.trim().toLowerCase())) ? NAMED : '');
// The same for the files of an app, which are code: an address or a path is no reason there, name@1.2.3 and icon@2x.png are no mail, and a value is a key only in quotes, since token = read() is none.
const APP_MAIL = /[\w.+-]@(?!\d+x\.|example\.)[\w-][\w.-]*\.[a-z]{2}/i;
const APP_KEY = /\b(sk-|xai-|gh[pousr]_|github_pat_|AKIA|ASIA|xox[abposr]-|AIza|glpat-|npm_)[\w-]{10}|-----BEGIN [A-Z ]{0,20}PRIVATE|\beyJ[\w-]{16}|\bbearer\s+[\w.~+/=-]{12}|(api[_-]?key|token|secret|passw(or)?d)["']?\s*[=:]\s*["'`][^\s"'`<{$]{8}|["'`](?=[a-z]*\d)(?=\d*[a-z])(?=(?:[a-z]*\d){4})[a-z0-9]{32,}["'`]/i;
export const whyAppStays = (s: string, names: readonly string[]): string => { if (APP_MAIL.test(s)) return 'Holds a mail address'; if (APP_KEY.test(s)) return 'Looks like it holds a key'; const low = s.toLowerCase(); return names.some((n) => n.trim().length > 2 && low.includes(n.trim().toLowerCase())) ? NAMED : ''; };
export const mayGo = (s: string | undefined, names: readonly string[]): boolean => !!s?.trim() && !whyStays(s, names);

// What it tells an agent, word for word: a rule goes to every chat and a step's words to every build from then on, so the owner can read all of it before the preset is used.
export interface Told { kind: 'Rule' | 'Skill' | 'Step' | 'Prompt'; name: string; about?: string; texts: { name: string; text: string }[] }
export const textsOf = (s: Skill): Told['texts'] => Object.entries(s.files).sort(([a], [b]) => (a === 'SKILL.md' ? -1 : b === 'SKILL.md' ? 1 : a < b ? -1 : 1)).map(([name, words]) => ({ name, text: words }));
export const wordsOf = (p: Preset, skills: readonly Skill[] = []): Told[] => [
  ...p.rules.map((r): Told => ({ kind: 'Rule', name: r.title, texts: [{ name: '', text: r.text }] })), ...skills.map((s): Told => ({ kind: 'Skill', name: s.name, about: s.about, texts: textsOf(s) })),
  ...p.workflow.flatMap((s): Told[] => (s.words ? [{ kind: 'Step', name: s.name, texts: [{ name: '', text: s.words }] }] : [])), ...p.prompts.map((q): Told => ({ kind: 'Prompt', name: q.title, texts: [{ name: '', text: q.text }] }))];
const many = (n: number, what: string) => `${n} ${what}${n === 1 ? '' : 's'}`;
export const madeFor = (agents: readonly string[]): string => { const l = agents.map((a) => AGENTS[a] ?? a); return l.length ? `Made for ${l.length > 1 ? `${l.slice(0, -1).join(', ')} and ${l.at(-1)}` : l[0]}` : ''; };

// What will change, one line each, in the order it is seen. here: the apps that are in already, by their titles in `titles`.
export function changes(p: Preset, here: readonly string[], titles: Record<string, string>): string[] {
  const add = p.apps.filter((a) => !here.includes(a)).map((a) => titles[a] ?? a), l = p.look, own = p.windows.length;
  return [
    ...(add.length ? [`Adds ${add.join(', ')}. You allow each one`] : []),
    ...(own ? [`Puts ${own} ${own === 1 ? 'window' : 'windows'} in place and closes the others`] : []),
    ...(Object.keys(l).some((k) => k !== 'pins') ? ['Changes the sea and the look'] : []),
    ...(l.pins ? ['Changes the task bar'] : []),
    ...(p.workflow.length ? [`Workflow for projects without their own: ${p.workflow.map((s) => s.name).join(', ')}`] : []),
    ...(p.prompts.length ? [`${p.prompts.length} first ${p.prompts.length === 1 ? 'prompt' : 'prompts'} for the Baker`] : []),
    ...(p.rules.length || p.skills.length ? [`Gives your agents ${[p.rules.length && many(p.rules.length, 'rule'), p.skills.length && many(p.skills.length, 'skill')].filter(Boolean).join(' and ')}, in all projects`] : []),
    ...(p.tools.length ? [`Brings ${many(p.tools.length, 'tool')}, switched off`] : []),
  ];
}

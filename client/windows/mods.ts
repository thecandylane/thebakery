import { connect, send, el, on } from './window.ts';
import { toggleBar } from '../kit.ts';   // and Space on a switch
import { picks } from '../kit.choice.ts';
import { ICONS, pixelIcon } from '../icons.ts';
import { parseModFile } from './modfile.ts';
import { GRANTS } from '../types.ts';
import type { State } from '../types.ts';
import { post } from '../live-bridge.ts';
import { readRows } from '../apps.ts';
import type { AppRow } from '../apps.ts';
import type { Told } from '../preset-core.ts';
import type { SetupList } from '../../desk/own-setup.ts';
import type { SaveRow } from '../../desk/presets.ts';
import type { Child } from '../el-on.ts';
import { inApp } from '../web-pane.ts';
import { walled } from '../sealed.ts';

const app = document.getElementById('app')!;
const sw = (on: boolean, label: string, press: () => void) => el('button', { class: 'k-sw', type: 'button', role: 'switch', 'aria-checked': on, 'aria-label': label, onclick: press });

// The picker lives outside #app: a re-render must not detach it while its dialog is open.
const pick = el('input', { type: 'file', accept: '.js,text/javascript', hidden: 'true', tabindex: '-1', 'aria-hidden': 'true' });
let note = '';
pick.addEventListener('change', async () => {
  const f = pick.files?.[0];
  pick.value = '';
  if (!f) return;
  const mod = f.size > 800000 ? null : parseModFile(f.name, await f.text());
  note = mod ? '' : 'rejected';
  if (mod) send({ t: 'mod.add', ...mod });
  else render();
});
document.body.append(pick);

// ---- apps: the desk has the list and every right (desk/apps.ts); this window asks it, and tells the shell to read it again
// from: the version that is here, when this is an update of it
interface Look { token: string; title: string; version: string; publisher: string; warn?: string; from?: string; made?: true; rights: AppRow['rights'] }
// A chat makes an app here (desk/make.ts), and a preset is a whole setup (desk/presets.ts). Neither is there on a desk that says nothing of them.
interface Made { slug: string; id: string; what: string; chat: string; state: 'new' | 'wrong' | 'in' | 'out'; said: string }
interface Presets { list: { id: string; name: string; about: string }[]; now: { mark: string; name: string; todo: string[] } | null; prompts: { title: string; text: string }[]; setup?: SetupList }
interface Seen { token: string; name: string; about: string; made: string; changes: string[]; words: Told[]; tools: { name: string; about: string; line: string; net: boolean; key: boolean }[] }
let made: Made[] | null = null, presets: Presets | null = null, tab: 'apps' | 'presets' = 'apps', form: '' | 'make' | 'add' | 'save' = '', what = '', name = '';
let seen: Seen | null = null, picked = '', step: { app: string; left: number } | null = null;   // seen: the preset that is looked at. step: the card of one of its apps is up
let rows: AppRow[] = [], more: { id: string; title: string; icon: string }[] = [], trash: { dir: string; title: string; version: string }[] = [], here = false, asks: Look | null = null, said = '', busy = false;
const again = async () => { const d = await fetch('/live/apps').then((r) => (r.ok ? r.json() : null)).catch(() => null); here = !!d; if (d) { rows = readRows(d.apps); trash = Array.isArray(d.trash) ? d.trash : []; more = Array.isArray(d.more) ? d.more : []; made = Array.isArray(d.made) ? d.made : null; presets = Array.isArray(d.presets?.list) ? d.presets : null; } render(); };
async function press(b: Record<string, unknown>): Promise<any> {
  if (busy) return; busy = true; said = ''; const r = await post('apps', b); busy = false; if (!r.ok) said = r.error ?? 'It did not work';
  if (r.ok && b.op === 'preset' && ['rule', 'rule-drop', 'skill', 'skill-drop', 'tool', 'tool-on', 'tool-off', 'tool-drop'].includes(b.do as string)) edit = null;
  if (r.ok && !['look', 'cancel', 'preset', 'make', 'change', 'share'].includes(b.op as string)) send({ t: 'apps', ...(b.op === 'install' && !step ? { open: r.data.id } : {}) });
  await again(); return r.ok ? r.data : null;
}
const rights = (title: string, list: Look['rights'], set: (right: string, on: boolean) => void, under?: (x: Look['rights'][number]) => Child) => el('div', { class: 'rights' }, list.map((x) => [el('div', { class: 'tick' }, sw(x.on, `${title}: ${x.words}`, () => set(x.right, !x.on)), el('span', {}, x.words), x.fresh && el('span', { class: 'chip bg-yellow' }, 'new')), x.on && under?.(x)]));
// The address the owner types for an app: once it is in, only its host is shown.
const typing = new Map<string, string>();
const address = (a: AppRow, x: AppRow['rights'][number]) => { const k = `${a.id} ${x.right}`, put = () => void press({ op: 'address', id: a.id, right: x.right, address: typing.get(k) ?? '' }).then((r) => { if (r) { typing.delete(k); render(); } });
  return el('form', { class: 'row addr', onsubmit: (e: Event) => { e.preventDefault(); put(); } }, el('input', { type: 'text', 'aria-label': `${a.title}: ${x.words}`, 'data-k': k, placeholder: x.at || 'https://', value: typing.get(k) ?? '', autocomplete: 'off', spellcheck: 'false', oninput: (e: Event) => { typing.set(k, (e.target as HTMLInputElement).value); } }), el('button', { class: 'k-btn go', type: 'submit' }, 'Save')); };
// A sign-in is typed in a window of the Bakery app, never here (desk/key-app.mjs): this page learns only whether there is one.
const signIn = (a: AppRow, x: AppRow['rights'][number]) => el('div', { class: 'row addr' }, !x.slot ? el('span', { class: 'x' }, 'Type the address first') : !inApp() ? el('span', { class: 'x' }, x.held ? 'Entered' : 'Enter it in The Bakery app') : [el('span', { class: 'x' }, x.held ? 'Entered' : 'Not entered'),
  el('button', { class: 'k-btn go', type: 'button', 'aria-label': `${x.held ? 'Replace' : 'Enter'}: ${a.title}, ${x.words}`, onclick: () => send({ t: 'keys.app', go: 'key', slot: x.slot }) }, x.held ? 'Replace' : 'Enter'), x.held && el('button', { class: 'k-btn ghost', type: 'button', 'aria-label': `Remove: ${a.title}, ${x.words}`, onclick: () => send({ t: 'keys.app', go: 'remove', slot: x.slot }) }, 'Remove')]);
// What it may see or change is picked in the system's own dialog, which the desk opens. One place for both rights, so it is shown once.
const places = (a: AppRow, x: AppRow['rights'][number]) => { const name = x.right.slice(6); if (x.right.startsWith('write:') && a.rights.some((y) => y.on && y.right === `files:${name}`)) return false;
  return el('div', { class: 'row addr' }, el('span', { class: 'x', title: x.place }, x.place ? x.place.split('/').pop()! : 'Nothing picked'), el('button', { class: 'k-btn go', type: 'button', 'aria-label': `Pick: ${a.title}, ${x.words}`, onclick: () => void press({ op: 'choose', id: a.id, name }) }, x.place ? 'Change' : x.pick === 'file' ? 'Pick a file' : 'Pick a folder')); };
// A file made here goes the way every download goes.
const give = (f: { name: string; text: string }) => { const url = URL.createObjectURL(new Blob([f.text], { type: 'application/octet-stream' })), a = el('a', { href: url, download: f.name }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000); };
const change = async (app: string) => { const r = await press({ op: 'change', app }); if (r) send({ t: 'made', chat: r.chat }); };
const share = async (app: string) => { const f = await press({ op: 'share', app }); if (f) give(f); };
const make = async () => { const r = await press({ op: 'make', what }); if (r) { form = ''; what = ''; render(); send({ t: 'made', chat: r.chat, fresh: true }); } };
const own = (id: string, title: string, inside: boolean) => el('div', { class: 'own' }, el('button', { class: 'k-btn go sm', type: 'button', 'data-k': `change-${id}`, 'aria-label': `Change ${title}`, onclick: () => void change(id) }, 'Change it'),
  inside && el('button', { class: 'k-btn ghost sm', type: 'button', 'data-k': `share-${id}`, 'aria-label': `Share ${title}`, onclick: () => void share(id) }, 'Share'));
// One that is not whole yet, or whose last change was not taken.
const maker = (m: Made) => el('div', { class: 'mblock' }, el('div', { class: 'row mod' }, pixelIcon('toolkit', 2), el('span', { class: 'x' }, m.what), el('span', { class: `chip ${m.state === 'wrong' ? 'bg-red' : 'bg-yellow'}` }, m.state === 'wrong' ? 'Not working yet' : 'In the making')), own(m.id, m.what, false));
// The one field, and where an app comes from: a line under the button that asked for it.
const line = (label: string, hint: string, go: string, value: string, hear: (v: string) => void, done: () => void) => el('form', { class: 'ask', onsubmit: (e: Event) => { e.preventDefault(); if (document.querySelector<HTMLInputElement>(".ask input")?.value.trim()) done(); } },
  el('input', { class: 'k-find', type: 'text', 'data-k': 'ask', 'aria-label': label, placeholder: hint, value, autocomplete: 'off', maxlength: '4000', oninput: (e: Event) => hear((e.target as HTMLInputElement).value) }), el('button', { class: 'k-btn go', type: 'submit', 'data-k': 'ask-go' }, go));
const opens = (to: typeof form) => () => { form = form === to ? '' : to; said = ''; render(); document.querySelector<HTMLInputElement>('.ask input')?.focus(); };
const appRow = (a: AppRow) => el('div', { class: 'mblock' },
  el('div', { class: 'mhead' },
    el('div', { class: 'row mod' }, pixelIcon(a.windows[0]?.icon && Object.hasOwn(ICONS, a.windows[0].icon) ? a.windows[0].icon : 'mods', 2), el('span', { class: 'x' }, a.title), sw(a.on, a.title, () => void press({ op: 'on', id: a.id, on: !a.on }))),
    el('button', { class: 'link rm', 'aria-label': `Remove ${a.title}`, onclick: () => void press({ op: 'remove', id: a.id }) }, '[x]')),
  a.made && made && own(a.id, a.title, true),
  rights(a.title, a.rights, (right, on) => void press({ op: 'grant', id: a.id, right, on }), (x) => (x.at !== undefined ? address(a, x) : x.slot !== undefined ? signIn(a, x) : x.place !== undefined && places(a, x))));
// What the owner says yes to: nothing is on until it is switched on here, and nothing is in before Install.
const card = (l: Look) => el('div', { class: 'card appcard', role: 'group', 'aria-label': `${l.made ? 'Rights of' : l.from ? 'Update' : 'Install'} ${l.title}` },
  el('div', { class: 'hd bg-blue' }, l.from ? `${l.title} ${l.from} to ${l.version}` : `${l.title} ${l.version}`),
  el('div', { class: 'bd' }, step && el('div', {}, step.left === 1 ? 'The last app' : `${step.left} apps to go`), el('div', {}, l.made ? 'You made it here' : l.publisher === 'bakery' ? 'From The Bakery' : `From ${l.publisher}, not checked by anyone`),
    l.rights.length > 0 && el('div', {}, 'It asks to:'), rights(l.title, l.rights, (right, on) => { l.rights = l.rights.map((x) => (x.right === right ? { ...x, on } : x)); render(); }), l.warn && el('div', {}, l.warn),
    el('div', { class: 'acts' }, el('button', { class: 'k-btn go', 'data-k': 'card-go', onclick: () => { asks = null; void press({ op: 'install', token: l.token, grants: l.rights.filter((x) => x.on).map((x) => x.right) }).then(() => { if (step) void next(); }); } }, l.made ? 'Save' : l.from ? 'Update' : 'Install'), el('button', { class: 'k-btn ghost', 'data-k': 'card-no', onclick: () => { asks = null; void press({ op: 'cancel' }).then(() => { if (step) void next(step.app); }); } }, step ? 'Skip' : l.made ? 'Later' : 'Cancel'))));
const ask = async (b: object) => { const l = await press({ op: 'look', ...b }); if (l) { asks = l; form = ''; tab = 'apps'; render(); document.querySelector('.appcard')?.scrollIntoView({ block: 'nearest' }); } };
// A .bakery file is read here and goes to the desk as text: an app gives its card, a preset is looked at first.
const file = el('input', { type: 'file', accept: '.bakery', hidden: 'true', tabindex: '-1', 'aria-hidden': 'true' });
file.addEventListener('change', async () => {
  const f = file.files?.[0]; file.value = ''; if (!f) return; if (f.size > 28e6) { said = 'The file is too big'; render(); return; }
  const pack = await f.text(); if (presets && /"kind"\s*:\s*"preset"/.test(pack.slice(0, 200))) { tab = 'presets'; picked = ''; await see({ pack }); } else await ask({ pack });
});
document.body.append(file);
// ---- presets
const preset = (b: object) => press({ op: 'preset', ...b });
const see = async (b: object) => { seen = null; open.clear(); seen = (await preset({ do: 'look', ...b })) ?? null; render(); document.querySelector('.presets .appcard')?.scrollIntoView({ block: 'nearest' }); };
const use = async () => { const l = seen!; seen = null; picked = ''; const r = await preset({ do: 'use', token: l.token }); if (!r) return; send({ t: 'preset', do: 'use', mark: r.mark, preset: r.preset }); await next(); };
// The apps of the preset in use, one card after another. Each is the card every app has; one that is passed over does not come again.
async function next(skip = ''): Promise<void> {
  const r = await preset({ do: 'next', ...(skip ? { skip } : {}) }); step = r ? { app: r.app, left: r.left } : null; asks = r ? r.card : null; if (r) tab = 'apps'; render();
  if (r) document.querySelector('.appcard')?.scrollIntoView({ block: 'nearest' }); else if (!said) send({ t: 'preset', do: 'over' });
}
const back = async () => { const r = await preset({ do: 'back' }); if (r) { step = null; asks = null; send({ t: 'preset', do: 'back', mark: r.mark }); await again(); } };
// Save my setup: the list with a tick for each part, then the file. How the desk stands is the shell's to say, so it is asked for first.
let parts: { rows: SaveRow[]; on: Set<string>; desk: object } | null = null;
on('preset.mine', async (m) => { const { t: _, ...desk } = m, rows: SaveRow[] | null = await preset({ do: 'parts', ...desk }); if (rows) { parts = { rows, desk, on: new Set(rows.filter((r) => r.on).map((r) => r.k)) }; form = 'save'; render(); } });
const keep = async () => { const f = await preset({ do: 'save', name, ticks: [...parts!.on], ...parts!.desk }); if (f) { form = ''; name = ''; parts = null; give(f); render(); } };
const saving = () => parts && el('div', { class: 'card saving', role: 'group', 'aria-label': 'Save my setup' }, el('div', { class: 'hd bg-blue' }, 'Save my setup'), el('div', { class: 'bd' },
  el('div', { class: 'parts' }, parts.rows.map((r) => { const t = el('input', { class: 'k-tick', type: 'checkbox', 'data-k': `part-${r.k}`, onchange: () => { if (t.checked) parts!.on.add(r.k); else parts!.on.delete(r.k); } }); t.checked = parts!.on.has(r.k); t.disabled = !r.can;
    return el('label', {}, t, el('span', { class: 'x' }, el('span', {}, r.kind && `${r.kind}: `, r.name), r.note && el('span', { class: 'sub' }, r.note), r.why && el('span', { class: 'why' }, r.why))); })),
  line('Name', 'Name', 'Save', name, (v) => { name = v; }, () => void keep()), el('div', { class: 'acts' }, el('button', { class: 'k-btn ghost', type: 'button', onclick: () => { parts = null; form = ''; render(); } }, 'Cancel'))));

// What agents are told, a line for each. Read unfolds all of it as it is, every letter.
const open = new Map<string, Told['texts']>(), unfold = (k: string, label: string, texts: () => Told['texts'] | Promise<Told['texts'] | null>) => el('button', { class: 'k-btn ghost sm', type: 'button', 'data-k': `read-${k}`, 'aria-expanded': open.has(k), 'aria-label': `${open.has(k) ? 'Hide' : 'Read'} ${label}`, onclick: async () => { if (open.has(k)) open.delete(k); else { const t = await texts(); if (t) open.set(k, t); } render(); } }, open.has(k) ? 'Hide' : 'Read');
const words = (k: string, label: string) => open.has(k) && el('div', { class: 'tells', role: 'group', tabindex: '0', 'aria-label': label }, open.get(k)!.map((t) => [t.name && el('b', {}, t.name), el('p', {}, t.text)]));
const told1 = (w: Told, i: number) => { const k = `seen-${i}`; return el('div', {}, el('div', { class: 'row' }, el('span', { class: 'chip bg-blue' }, w.kind), el('span', { class: 'x' }, w.name), unfold(k, w.name, () => w.texts)), w.about && el('div', { class: 'sub' }, w.about), words(k, w.name)); };
const line1 = (t: { line: string; net: boolean }) => [el('div', {}, t.net ? 'Talks to:' : 'Runs:'), el('div', { class: 'line' }, t.line)];

// The owner's own rules, skills and tools, and what a preset brought. edit: the form or the card that is up.
type Edit = { kind: 'rule'; id: string; title: string; text: string } | { kind: 'tool'; was: string; name: string; about: string; what: string } | { kind: 'on'; token: string; name: string; about: string; line: string; net: boolean };
let edit: Edit | null = null;
const field = <K extends string>(e: Record<K, string>, key: K, label: string, big = false) => { const f = el(big ? 'textarea' : 'input', { class: 'k-find', 'data-k': `own-${key}`, 'aria-label': label, placeholder: label, autocomplete: 'off', spellcheck: big ? null : 'false', oninput: (x: Event) => { e[key] = (x.target as HTMLInputElement).value; } }) as HTMLInputElement; f.value = e[key]; return f; };
const asked = (fields: Child[], send: () => void) => el('form', { class: 'fields', onsubmit: (x: Event) => { x.preventDefault(); send(); } }, fields, el('div', { class: 'acts' }, el('button', { class: 'k-btn go', type: 'submit', 'data-k': 'own-save' }, 'Save'), el('button', { class: 'k-btn ghost', type: 'button', onclick: () => { edit = null; said = ''; render(); } }, 'Cancel')));
const ruleForm = (e: Extract<Edit, { kind: 'rule' }>) => asked([field(e, 'title', 'Title'), field(e, 'text', 'What your agents should do', true)], () => void preset({ do: 'rule', ...(e.id ? { id: e.id } : {}), title: e.title, text: e.text }));
const toolForm = (e: Extract<Edit, { kind: 'tool' }>) => asked([field(e, 'name', 'Name'), field(e, 'about', 'What it is for'), field(e, 'what', 'name@1.2.3 or https address')], () => void preset({ do: 'tool', was: e.was, name: e.name, about: e.about, what: e.what }));
const turnOn = (e: Extract<Edit, { kind: 'on' }>) => el('div', { class: 'card', role: 'group', 'aria-label': `Turn on ${e.name}` }, el('div', { class: 'hd bg-blue' }, e.name), el('div', { class: 'bd' }, e.about && el('div', {}, e.about), line1(e), !e.net && el('div', {}, 'Only in fenced spaces.'),
  el('div', { class: 'acts' }, el('button', { class: 'k-btn go', type: 'button', 'data-k': 'tool-on', onclick: () => void preset({ do: 'tool-on', token: e.token }) }, 'Turn on'), el('button', { class: 'k-btn ghost', type: 'button', onclick: () => { edit = null; render(); } }, 'Cancel'))));
const start = (e: Edit) => () => { edit = e; said = ''; render(); document.querySelector<HTMLElement>('.fields .k-find')?.focus(); };
const small = (k: string, label: string, text: string, press: () => void) => el('button', { class: 'k-btn ghost sm', type: 'button', 'data-k': k, 'aria-label': label, onclick: press }, text);
const gone = (label: string, b: object) => el('button', { class: 'link rm', type: 'button', 'aria-label': `Remove ${label}`, onclick: () => void preset(b) }, '[x]');
// A skill is a folder: chosen here, or dropped on its list. Hidden files of the system stay out; all else goes to the desk, which says what may not be in a skill.
const folder = el('input', { type: 'file', webkitdirectory: '', hidden: 'true', tabindex: '-1', 'aria-hidden': 'true' });
document.body.append(folder);
const skill = async (list: { path: string; file: File }[]) => {
  const all = list.filter((f) => !f.path.split('/').some((p) => p.startsWith('.'))); if (all.length > 200 || all.reduce((n, f) => n + f.file.size, 0) > 2e6) { said = 'The folder is too big for a skill'; render(); return; }
  const files: Record<string, string> = {}; for (const f of all) files[f.path] = await f.file.text(); await preset({ do: 'skill', files });
};
folder.addEventListener('change', () => { const l = [...folder.files ?? []].map((file) => ({ path: file.webkitRelativePath.split('/').slice(1).join('/'), file })); folder.value = ''; if (l.length) void skill(l); });
const inside = async (e: FileSystemEntry, at = ''): Promise<{ path: string; file: File }[]> => {
  if (e.isFile) return [{ path: at + e.name, file: await new Promise<File>((ok, no) => (e as FileSystemFileEntry).file(ok, no)) }];
  const r = (e as FileSystemDirectoryEntry).createReader(), out: { path: string; file: File }[] = []; for (;;) { const l = await new Promise<FileSystemEntry[]>((ok, no) => r.readEntries(ok, no)); if (!l.length) return out; for (const x of l) out.push(...await inside(x, x.isFile ? at : `${at}${x.name}/`)); if (out.length > 200) return out; }
};
const dropped = async (e: DragEvent) => { e.preventDefault(); (e.currentTarget as HTMLElement).classList.remove('over'); const x = [...e.dataTransfer?.items ?? []].map((i) => i.webkitGetAsEntry()).find((i) => i); if (x) await skill(await inside(x).catch(() => [])); };
const ownList = (s: SetupList) => { const rule = edit?.kind === 'rule' ? edit : null, tool = edit?.kind === 'tool' ? edit : null, on = edit?.kind === 'on' ? edit : null, came = (x: { came: boolean }) => x.came && el('span', { class: 'chip bg-yellow' }, 'From the setup'); return el('div', { class: 'mine' },
  el('h3', {}, 'Rules'), el('div', { class: 'told' }, s.rules.map((r) => (rule?.id === r.id ? ruleForm(rule) : el('div', {}, el('div', { class: 'row' }, el('span', { class: 'x' }, r.title), came(r), unfold(`rule-${r.id}`, r.title, () => [{ name: '', text: r.text }]), small(`rule-${r.id}`, `Change ${r.title}`, 'Change', start({ kind: 'rule', ...r })), gone(r.title, { do: 'rule-drop', id: r.id })), words(`rule-${r.id}`, r.title)))), rule && !rule.id ? ruleForm(rule) : el('div', {}, small('rule-add', 'Add a rule', 'Add a rule', start({ kind: 'rule', id: '', title: '', text: '' })))),
  el('h3', {}, 'Skills'), el('div', { class: 'told drop', 'data-k': 'skills', ondragover: (e: Event) => { e.preventDefault(); (e.currentTarget as HTMLElement).classList.add('over'); }, ondragleave: (e: Event) => (e.currentTarget as HTMLElement).classList.remove('over'), ondrop: (e: Event) => void dropped(e as DragEvent) },
    s.skills.map((k) => el('div', {}, el('div', { class: 'row' }, el('span', { class: 'x' }, k.name), came(k), unfold(`skill-${k.name}`, k.name, () => preset({ do: 'skill-read', name: k.name })), gone(k.name, { do: 'skill-drop', name: k.name })), el('div', { class: 'sub' }, k.about), words(`skill-${k.name}`, k.name))), el('div', { class: 'row' }, small('skill-add', 'Add a skill', 'Add a skill', () => folder.click()), el('span', { class: 'sub' }, 'Or drop its folder here'))),
  el('h3', {}, 'Tools'), el('div', { class: 'told' }, s.tools.map((t) => (tool?.was === t.name ? toolForm(tool) : el('div', {}, el('div', { class: 'row' }, el('span', { class: 'x' }, t.name), came(t), !t.key && sw(t.on, t.name, () => void (t.on ? preset({ do: 'tool-off', name: t.name }) : preset({ do: 'tool-look', name: t.name }).then((r) => { if (r) { edit = { kind: 'on', ...r }; render(); } }))),
    small(`tool-${t.name}`, `Change ${t.name}`, 'Change', start({ kind: 'tool', was: t.name, name: t.name, about: t.about, what: t.url ?? [t.npm, ...t.args ?? []].join(' ') })), gone(t.name, { do: 'tool-drop', name: t.name })), el('div', { class: 'sub' }, t.url ?? [t.npm, ...t.args ?? []].join(' ')), t.key && el('div', { class: 'sub' }, 'Needs a key, so it stays off'), on?.name === t.name && turnOn(on)))), tool && !tool.was ? toolForm(tool) : el('div', {}, small('tool-add', 'Add a tool', 'Add a tool', start({ kind: 'tool', was: '', name: '', about: '', what: '' }))))); };
const presetList = () => { const p = presets!; return el('div', { class: 'grp presets' },
  p.now && el('div', { class: 'card now' }, el('div', { class: 'hd bg-green' }, p.now.name), el('div', { class: 'bd' }, el('div', { class: 'acts' }, p.now.todo.length > 0 && el('button', { class: 'k-btn go', type: 'button', 'data-k': 'preset-next', onclick: () => void next() }, 'Add its apps'), el('button', { class: 'k-btn warn', type: 'button', 'data-k': 'preset-back', onclick: () => void back() }, 'Go back to before')))),
  p.prompts.length > 0 && [el('h3', {}, 'First prompts'), el('div', { class: 'asks' }, p.prompts.map((q) => el('button', { class: 'k-btn ghost sm', type: 'button', title: q.text, onclick: () => send({ t: 'preset', do: 'ask', text: q.text }) }, q.title)))],
  picks('Presets', 'preset-', p.list.map((x) => ({ k: x.id, name: x.name, note: x.about })), picked, (k) => { if (busy) return; picked = k; void see({ id: k }); }).el,
  seen && el('div', { class: 'card appcard', role: 'group', 'aria-label': `Use ${seen.name}` }, el('div', { class: 'hd bg-blue' }, seen.name), el('div', { class: 'bd' }, seen.made && el('div', {}, seen.made), el('ul', { class: 'will' }, seen.changes.map((c) => el('li', {}, c))), seen.words.length > 0 && [el('div', {}, 'What it tells your agents:'), el('div', { class: 'told' }, seen.words.map(told1))],
    seen.tools.length > 0 && [el('div', {}, 'Tools, off until you turn each one on:'), el('div', { class: 'told' }, seen.tools.map((t) => el('div', {}, el('b', {}, t.name), t.about && el('div', { class: 'sub' }, t.about), line1(t), t.key && el('div', { class: 'sub' }, 'Needs a key, so it stays off'))))],
    (seen.words.some((w) => w.kind === 'Rule' || w.kind === 'Skill')) && el('div', {}, 'Nobody checked these words. Use them only if you trust who sent them.'), el('div', {}, 'One press brings the old setup back.'),
    el('div', { class: 'acts' }, el('button', { class: 'k-btn go', type: 'button', 'data-k': 'preset-use', onclick: () => void use() }, 'Use it'), el('button', { class: 'k-btn ghost', type: 'button', onclick: () => { seen = null; picked = ''; render(); } }, 'Cancel')))),
  el('div', { class: 'addbar' }, el('button', { class: 'k-btn go', type: 'button', 'data-k': 'preset-save', 'aria-expanded': form === 'save', onclick: () => { if (form === 'save') { form = ''; parts = null; render(); } else send({ t: 'preset', do: 'mine' }); } }, 'Save my setup'), el('button', { class: 'k-btn ghost', type: 'button', onclick: () => file.click() }, 'Open a file')),
  form === 'save' && saving(), said && el('span', { class: 'chip bg-red', role: 'alert' }, said), p.setup && ownList(p.setup)); };
const top = () => (presets ? el('div', { class: 'tabs' }, toggleBar('Show', 'mods-', [['apps', 'Apps'], ['presets', 'Presets']], tab, (k) => { tab = k; said = ''; form = ''; render(); }).el) : false);
const appList = () => here && el('div', { class: 'grp' }, el('h2', {}, 'Apps'),
  el('div', { class: 'addbar' }, made && el('button', { class: 'k-btn go', type: 'button', 'data-k': 'app-make', 'aria-expanded': form === 'make', onclick: opens('make') }, 'Make an app'),
    el('button', { class: made ? 'k-btn ghost' : 'k-btn go', type: 'button', 'data-k': 'app-add', onclick: made ? opens('add') : () => void ask({}) }, 'Add app'), said && el('span', { class: 'chip bg-red', role: 'alert' }, said)),
  form === 'make' && line('What should it do?', 'What should it do?', 'Make', what, (v) => { what = v; }, () => void make()),
  form === 'add' && el('div', { class: 'addbar' }, el('button', { class: 'k-btn ghost sm', type: 'button', 'data-k': 'add-file', onclick: () => file.click() }, 'From a file'), el('button', { class: 'k-btn ghost sm', type: 'button', 'data-k': 'add-folder', onclick: () => void ask({}) }, 'From a folder')),
  asks && card(asks),
  rows.map(appRow),
  (made ?? []).filter((m) => m.state !== 'out' && !rows.some((r) => r.id === m.id)).map(maker),
  more.map((m) => el('div', { class: 'mhead' }, el('div', { class: 'row mod' }, pixelIcon(Object.hasOwn(ICONS, m.icon) ? m.icon : 'mods', 2), el('span', { class: 'x' }, m.title)), el('button', { class: 'link', 'aria-label': `Add ${m.title}`, onclick: () => void ask({ own: m.id }) }, 'Add'))),
  trash.length > 0 && [el('h3', {}, 'Trash'), trash.map((t) => el('div', { class: 'mhead' }, el('div', { class: 'row mod' }, el('span', { class: 'x' }, `${t.title} ${t.version}`)), el('button', { class: 'link', 'aria-label': `Put back ${t.title}`, onclick: () => void press({ op: 'back', dir: t.dir }) }, 'Put back')))]);

let last: State | undefined;
let told = false, down = false, due = false;   // down: a press is under way. A button drawn anew in the middle of it would never hear the click (the window reads its list again as it gets the focus)
addEventListener('pointerdown', () => { down = true; }, true);
for (const up of ['pointerup', 'pointercancel', 'blur']) addEventListener(up, (e) => { if (up === 'blur' && e.target !== window) return; down = false; if (due) setTimeout(render); }, true);
let noWall = false;   // asked only when there is a mod that was added
function render(): void {
  due = down; if (!last || down) return;
  const on = document.activeElement as HTMLInputElement | null, k = on?.dataset?.k, at = k ? [on!.selectionStart, on!.selectionEnd] as const : null;   // an address half typed keeps its caret
  if (told !== !!asks) send({ t: 'apps', asks: (told = !!asks) });   // before it is drawn
  if (tab === 'presets' && presets) { app.replaceChildren(top() as HTMLElement, presetList()); caret(k, at); return; }
  app.replaceChildren(...[
    top(), appList(),
    here && el('h2', { class: 'modh' }, 'Mods'),
    el('div', { class: 'grp' }, last.mods.map((m) => el('div', { class: 'mblock' },
      el('div', { class: 'mhead' },
        el('div', { class: 'row mod' },
          pixelIcon(m.icon, 2), el('span', { class: 'x' }, m.title),
          m.stopped && el('span', { class: 'chip bg-red' }, 'stopped'),
          sw(m.on, m.title, () => send({ t: 'mod.set', id: m.id, on: !m.on }))),
        !m.builtin && el('button', { class: 'link rm', 'aria-label': `Remove ${m.title}`, onclick: () => send({ t: 'mod.remove', id: m.id }) }, '[x]')),
      noWall && m.on && !m.builtin && el('div', { class: 'row' }, el('span', { class: 'chip bg-red', role: 'status' }, "This browser can't lock this mod in. Open it in The Bakery app.")),
      el('div', { class: 'grants' }, GRANTS.map((g) => el('span', { class: 'tick' },
        sw(m.grants[g], `${m.title} ${g}`, () => send({ t: 'mod.grant', id: m.id, grant: g, on: !m.grants[g] })), g)))))),
    el('div', { class: 'addbar' },
      el('button', { class: 'k-btn go', onclick: () => pick.click() }, 'Add mod'),
      note && el('span', { class: 'chip bg-red' }, note))].filter((x) => x !== false) as HTMLElement[]);
  caret(k, at);
}
function caret(k: string | undefined, at: readonly [number | null, number | null] | null): void { if (!at) return; const f = [...app.querySelectorAll<HTMLInputElement>('[data-k]')].find((x) => x.dataset.k === k); f?.focus(); if (at[0] !== null && f?.tagName === 'INPUT') f.setSelectionRange(...at); }

// The shell refused the add: too many mods, too much source in all, or bad input.
on('mod.rejected', () => { note = 'rejected'; render(); });
on('signin', () => void again());
// The shell says: this app asks for something new, or show the presets.
const idle = async () => { for (let i = 0; i < 50 && busy; i++) await new Promise((r) => setTimeout(r, 100)); };
on('apps.card', async (m) => { await idle(); await again(); if ((!asks || asks.made) && !step && rows.some((r) => r.id === m.id && r.made)) await ask({ made: m.id }); });
on('preset.look', async () => { await idle(); await again(); if (presets && !asks) { tab = 'presets'; form = ''; render(); } });
if (inApp()) send({ t: 'keys.app', go: 'signins' });
void again(); addEventListener('focus', () => void again());
connect((s) => { last = s; render(); if (s.mods.some((m) => !m.builtin && m.on)) void walled().then((ok) => { if (noWall === ok) { noWall = !ok; render(); } }); });

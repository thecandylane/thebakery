// The chat bar of a live agent: what is attached, the message, and one row of controls (attach, model, effort, mode, switches, context, mic, send or stop).
// `/` offers the agent's commands and skills, `@` the files of its space. The agent pane (agent-pane.ts) owns the agent; this draws and asks.
import { h, onPhone } from './el.ts';
import { bake, hasBake, heat, mitt } from './bake-icons.ts';
import { openMenu, unloaded } from './menu.ts';
import type { Menu, Part } from './menu.ts';
import { git, post, putUp } from './live-bridge.ts';
import { fresh, getModel, hearing, type Hear } from './hearing.ts';
import { PHONE_FILE } from './phone-state.ts';
import { baseName, dirName, rankFiles } from './panes-core.ts';
import type { Feature, Queue } from './agent-run.ts';
import { show } from './rich.ts';
import { FILE_DRAG, putAt, refOf } from './file-drag.ts';
import { size, when } from './units.ts';
import { setsAt } from './compact.ts';
import type { Offer } from './compact.ts';

export interface Kind { runtime: string; label: string; modes: string[]; models: string[]; names: Record<string, string>; efforts: Record<string, { list: [string, string][]; now: string }> }
// The one button beside the ring: Compact, or Go on fresh where the program cannot compact. wait: pressed or not yet possible.
// compact: whether this chat can be compacted now. A phone asks for it behind the ring, whatever the ring says.
export interface BarView { runtime: string; model: string; effort: string; mode: string; features: Feature[]; queue?: Queue; waiting: boolean; working: boolean; ring: { pct: number; level: string; tip: string; of?: string } | null; price?: { line: string; tip: string } | null; offer?: Offer; compact?: 'can' | 'queued' | 'running' | 'no' }
export type When = 'queue' | 'steer' | 'interrupt';   // while the agent works: wait for the end of the turn, join it, or stop it
export interface BarIo {
  space(): string; kinds(): Kind[]; far: boolean; machine: string;   // far: the agent is on another machine; a file attached here is carried there when it is sent
  program(runtime: string, model: string): void; change(k: 'effort' | 'mode', v: string): void; feature(id: string, value: unknown): void;
  send(when?: When): void; stop(): void; fresh(): void; compact(): void;
  now(msg: string, when: When): void; unqueue(msg: string): void; edit(msg: string): void;   // one that waits: it goes now, is dropped, or comes back into the message box
  err(text: string): void;
  reread(): Promise<void>;   // the programs' models changed
}
export interface Chip { kind: 'image' | 'file' | 'issue'; name: string; type?: string; data?: string; id?: string; held?: boolean; src?: string; up?: Up }   // held: back from the queue, the desk has its bytes and it goes by its id, as a file does
export interface Up { part: number; stop(): void; tell?(): void }   // a file on its way to the desk, which has no id yet. part: how much is there, 0 to 1
export interface Extras { images?: { type: string; data: string }[]; files?: string[]; issues?: string[] }
export interface ChatBar { el: HTMLElement; draw(v: BarView): void; chips(): Chip[]; set(list: Chip[]): void; zone(el: HTMLElement): void; dispose(): void }   // zone: where files may be dropped

export const markOfProgram = (runtime: string): SVGSVGElement => bake(hasBake(runtime) ? runtime : 'agent');
export const srcOf = (c: Chip): string => c.src ?? `data:${c.type};base64,${c.data}`;
export const extrasOf = (l: Chip[]): Extras => {
  const of = (k: string) => l.filter((c) => (c.held ? 'file' : c.kind) === k), images = of('image'), files = of('file'), issues = of('issue');
  return { ...(images.length ? { images: images.map((c) => ({ type: c.type!, data: c.data! })) } : {}), ...(files.length ? { files: files.map((c) => c.id!) } : {}), ...(issues.length ? { issues: issues.map((c) => c.id!) } : {}) };
};
// The word at the caret that asks for a list: `/com` or `@src/ma`. A path such as /usr/bin asks for nothing.
export function tokenAt(text: string, at: number): { sign: '/' | '@'; word: string; from: number } | null {
  const m = /(?:^|\s)([/@])(\S*)$/.exec(text.slice(0, at));
  return !m || (m[1] === '/' && m[2]!.includes('/')) ? null : { sign: m[1] as '/' | '@', word: m[2]!, from: at - m[2]!.length - 1 };
}

const kept = new Map<string, Chip[]>();   // what is attached to a message not sent yet, by agent: it outlives the pane, as the draft does
export const attach = (agent: string, c: Chip): void => { kept.set(agent, [...(kept.get(agent) ?? []), c]); };
interface Cmd { name: string; note: string; hint: string; skill: boolean }
const b64 = (b: ArrayBuffer): string => { const u = new Uint8Array(b); let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000)); return btoa(s); };
const MAX = 30e6;   // a picture up to this goes in the message itself; a larger one is a file as any other
const isPic = (f: File) => /^image\/(png|jpeg|gif|webp)$/.test(f.type) && f.size <= MAX;
export const LATE = 'Still uploading';   // what Send says while a file is on its way
// One file goes up after another: a browser has six lines to the desk, and the chats need theirs. It goes on when its pane is closed, as what is attached stays.
const bars = new Set<{ agent: string; draw(): void; err(text: string): void }>();
let line: Promise<void> = Promise.resolve();
function goUp(agent: string, f: File, name: string): void {
  let off = false, now: ReturnType<typeof putUp> | null = null;
  const c: Chip = { kind: 'file', name, up: { part: 0, stop: () => { off = true; now?.stop(); } } };
  attach(agent, c);
  line = line.then(async () => {
    if (off) return;
    now = putUp(f, name, agent, (part) => { if (c.up) { c.up.part = part; c.up.tell?.(); } });
    const r = await now.done; if (off) return;
    if (r.ok) { c.id = r.data.id; delete c.up; } else kept.set(agent, (kept.get(agent) ?? []).filter((x) => x !== c));
    for (const b of bars) if (b.agent === agent) { b.draw(); b.err(r.ok ? '' : `${name}: ${r.error}`); }
  }).catch(() => { /* one that broke does not hold up the next */ });
}

// A file the owner gives to a chat from elsewhere in the Bakery (a document of Docs): as if it was dropped on that chat.
export function hand(agent: string, f: File): void { goUp(agent, f, f.name); for (const b of bars) if (b.agent === agent) b.draw(); }

export function chatBar(agent: string, ta: HTMLTextAreaElement, cerr: HTMLElement, io: BarIo): ChatBar {
  let v: BarView | null = null, gone = false;
  const sigs: Record<string, string> = {};
  const icon = (k: string, name: string, label: string, cls = '') => h('button', { class: `cb-i ${cls}`, type: 'button', 'data-k': k, title: label, 'aria-label': label }, bake(name));
  const pill = (k: string, label: string) => { const b = h('button', { class: 'k-sel cb-p', type: 'button', 'data-k': k, 'data-label': label, 'aria-haspopup': 'menu', 'aria-expanded': 'false', hidden: '' }); return b; };
  const plus = icon('attach', 'plus', 'Attach'), modelB = pill('model', 'Model'), effortB = pill('effort', 'Effort'), modeB = pill('mode', 'Mode'), feats = h('span', { class: 'feats' });
  const ring = h('span', { class: 'cring', role: 'img', 'data-k': 'ctx', hidden: '' }, h('i', { class: 'arc' })), costEl = h('span', { class: 'cb-cost', 'data-k': 'cost', hidden: '' }), goBtn = h('button', { class: 'k-btn sm', type: 'button', 'data-k': 'go-fresh', hidden: '' }, 'Go on fresh'), mic = icon('mic', 'mic', 'Dictate'), stop = icon('stop', 'stop', 'Stop', 'red'), later = icon('queue', 'later', 'Queue (⏎)'), send = icon('send', 'send', 'Send (⏎)', 'go');
  mic.hidden = true; stop.hidden = true; later.hidden = true;
  const qEl = h('div', { class: 'cb-q', role: 'group', 'aria-label': 'Queued messages', hidden: '' });
  const chipsEl = h('div', { class: 'cb-chips', hidden: '' }), hint = h('span', { class: 'cb-hint', 'aria-hidden': 'true' }, '⌘L to focus');
  const pop = h('div', { class: 'k-menu big cb-pop', role: 'listbox', hidden: '', id: `pop-${agent}` });
  const pic = h('input', { type: 'file', accept: 'image/png,image/jpeg,image/gif,image/webp', multiple: '', hidden: '' }) as HTMLInputElement, any = h('input', { type: 'file', multiple: '', hidden: '' }) as HTMLInputElement;
  // A phone's bar is the same in every chat: attach, model, ring, mic, send or stop. The rest is behind two of them: the effort and the mode with the models, the cost and Compact with the ring.
  const phone = onPhone(), ringB = h('button', { class: 'cb-i', type: 'button', 'data-k': 'ctx-menu', 'aria-label': 'Context', 'aria-haspopup': 'menu', 'aria-expanded': 'false' }, ring);
  const crow = h('div', { class: 'crow' }, plus, modelB, ...(phone ? [] : [effortB, modeB, feats]), h('span', { class: 'grow' }), ...(phone ? [ringB] : [goBtn, costEl, ring]), mic, stop, later, send);
  const el = h('div', { class: 'comp live' }, qEl, chipsEl, ta, hint, cerr, crow, pic, any);
  if (phone) { ta.rows = 1; qEl.addEventListener('click', (e) => { if (document.activeElement === ta && !(e.target as Element).closest('button')) ta.blur(); }); }   // one line while the keyboard is up (phone.css): a press shows it whole
  ta.placeholder = phone ? 'Message' : 'Message   @files   /commands';

  // ---- what is attached
  const list = () => kept.get(agent) ?? [];
  const set = (l: Chip[]) => { if (l.length) kept.set(agent, l); else kept.delete(agent); drawChips(); };
  function drawChips() {
    const l = list();
    chipsEl.hidden = !l.length;
    chipsEl.replaceChildren(...l.map((c) => {
      const x = h('button', { class: 'k-x', type: 'button', 'aria-label': `Remove ${c.name}` }, '×');
      x.addEventListener('click', () => { c.up?.stop(); if (c.kind === 'file' && c.id && !c.held && !phone) void post('upload', { drop: c.id }); set(list().filter((q) => q !== c)); ta.focus({ preventScroll: true }); });   // its copy goes too; one from a phone goes by its age
      if (c.up) {
        const u = c.up, pc = h('span', { class: 'pc' }), box = h('span', { class: 'cb-chip up', title: c.name }, bake('file'), h('span', { class: 'nm' }, c.name), pc, x);
        u.tell = () => { const n = `${Math.floor(u.part * 100)}%`; pc.textContent = n; box.style.setProperty('--p', n); };
        u.tell(); return box;
      }
      if (c.kind !== 'image') return h('span', { class: 'cb-chip', title: c.name }, bake(c.kind), h('span', { class: 'nm' }, c.name), x);
      const src = srcOf(c), b = h('button', { class: 'cb-see', type: 'button', title: c.name, 'aria-label': `Open ${c.name}` }, h('img', { src, alt: '' }), h('span', { class: 'nm' }, c.name));
      b.addEventListener('click', () => show(src, c.name));
      return h('span', { class: 'cb-chip' }, b, x);
    }));
    drawSend();
  }
  async function take(files: File[]) {
    const reads = files.map((f) => (isPic(f) ? f : f.slice(0, 1)).arrayBuffer().catch(() => null));   // of a file one byte: a folder has none to read. All at once: macOS takes the file of a screenshot's thumbnail away soon after the drop
    for (const [i, f] of files.entries()) {
      const name = f.name || 'image', bytes = await reads[i];
      if (!bytes) { io.err(`${name}: not a file`); continue; }
      if (isPic(f)) { set([...list(), { kind: 'image', name, type: f.type, data: b64(bytes) }]); continue; }
      if (phone && f.size > PHONE_FILE) { io.err(`${name} is over ${size(PHONE_FILE)}`); continue; }
      goUp(agent, f, name); drawChips();
    }
  }
  for (const i of [pic, any]) i.addEventListener('change', () => { const l = [...(i.files ?? [])]; i.value = ''; void take(l).then(() => ta.focus({ preventScroll: true })); });
  ta.addEventListener('paste', (e) => { const l = [...(e.clipboardData?.files ?? [])]; if (l.length) { e.preventDefault(); void take(l); } });
  const zone = (z: HTMLElement) => {
    const over = (on: boolean) => z.classList.toggle('over', on);
    z.addEventListener('dragover', (e) => { const t = e.dataTransfer?.types ?? []; if (t.includes('Files') || t.includes(FILE_DRAG)) { e.preventDefault(); e.dataTransfer!.dropEffect = 'copy'; over(true); } });
    z.addEventListener('dragleave', (e) => { if (!z.contains(e.relatedTarget as Node | null)) over(false); });
    z.addEventListener('drop', (e) => {
      over(false);
      const own = e.dataTransfer?.getData(FILE_DRAG);
      if (own) { e.preventDefault(); mention(own); return; }
      const l = [...(e.dataTransfer?.files ?? [])];
      if (l.length) { e.preventDefault(); void take(l).then(() => ta.focus({ preventScroll: true })); }
    });
  };
  // A file from the Files or Changes list (file-drag.ts): `@path` at the caret, as the `@` list puts it.
  function mention(raw: string) {
    const ref = refOf(raw, io.space(), io.machine);
    if (!ref) { io.err('Not on this machine'); return; }
    const r = putAt(ta.value, ta.selectionStart ?? ta.value.length, ref);
    ta.value = r.text; ta.focus({ preventScroll: true }); ta.setSelectionRange?.(r.at, r.at); ta.dispatchEvent(new Event('input'));
  }
  // Issues and pull requests of the repo: what is typed is asked of the forge.
  async function findIssues(q: string): Promise<Part[]> {
    const r = await post('issues', { id: io.space(), q });
    if (!r.ok) return [{ head: r.error ?? 'failed' }];
    return r.data.length ? r.data.map((i: any) => ({ id: i.id, label: `#${i.number} ${i.title}`, note: `${i.pr ? 'PR' : 'issue'} ${i.state.toLowerCase()}`, icon: bake(i.pr ? 'diff' : 'issue'), run: () => { if (!list().some((c) => c.id === i.id)) set([...list(), { kind: 'issue', name: `#${i.number} ${i.title}`, id: i.id }]); } })) : [{ head: 'No issues or PRs' }];
  }
  plus.addEventListener('click', () => {
    const m: Menu | null = openMenu(plus, 'Attach', [
      { id: 'image', label: 'Add image', icon: bake('image'), run: () => pic.click() },
      ...(onPhone() ? [] : [{ id: 'issue', label: 'Add issue or PR', icon: bake('issue'), more: true, run: () => { m!.set([{ head: 'Looking' }], 'Find an issue or PR', findIssues); return false; } }]),
      { id: 'file', label: 'Upload file', icon: bake('file'), run: () => any.click() },
    ]);
  });

  // ---- the program with its model, the effort, the mode, the switches
  const kind = () => io.kinds().find((k) => k.runtime === v?.runtime), nameOf = (x: string) => kind()?.names[x] ?? x;
  const heatOf = (l: [string, string][], id: string) => { const i = l.findIndex(([x]) => x === id), none = /^(off|none)$/i.test(l[0]?.[0] ?? ''); return heat(none ? i : i + 1, none ? l.length - 1 : l.length); };
  const face = (b: HTMLElement, pic: Node, text: string) => { b.hidden = !text; b.title = b.dataset.label!; b.setAttribute('aria-label', `${b.dataset.label}: ${text}`); b.replaceChildren(pic, h('span', { class: 'k-t' }, text), h('span', { class: 'k-ar', 'aria-hidden': 'true' }, '▾')); };
  const once = (k: string, what: unknown, f: () => void) => { const s = JSON.stringify(what); if (sigs[k] !== s) { sigs[k] = s; f(); } };
  // The models the owner added to a program: an id the program knows, and a name. Paseo's own list only grows with a new Paseo.
  async function addModels(m: Menu | null, k: Kind) {
    const had: { id: string; label: string }[] = await fetch(`/live/models?runtime=${encodeURIComponent(k.runtime)}&id=${encodeURIComponent(agent)}`).then((r) => (r.ok ? r.json() : []), () => []);
    const err = h('div', { class: 'cerr', role: 'alert', hidden: '' }), l = h('div', { class: 'pf-list' });
    const line = (x: { id: string; label: string }) => {
      const id = h('input', { class: 'k-find run', type: 'text', 'aria-label': 'Model id', placeholder: 'Model id', maxlength: '200', spellcheck: 'false', autocomplete: 'off' }), name = h('input', { class: 'k-find', type: 'text', 'aria-label': 'Name', placeholder: 'Name', maxlength: '80' });
      const x_ = h('button', { class: 'k-x', type: 'button', 'aria-label': `Remove ${x.label || 'model'}` }, '×'), el = h('div', { class: 'pf' }, name, id, x_);
      id.value = x.id; name.value = x.label; x_.addEventListener('click', () => el.remove());
      return el;
    };
    l.append(...had.map(line), line({ id: '', label: '' }));
    const add = h('button', { class: 'k-btn ghost sm', type: 'button', 'data-k': 'mo-add' }, 'Add'), ok = h('button', { class: 'k-btn go sm', type: 'submit', 'data-k': 'mo-save' }, 'Save');
    add.addEventListener('click', () => { const x = line({ id: '', label: '' }); l.append(x); x.querySelector('input')!.focus(); });
    const form = h('form', { class: 'pf-form' }, h('div', { class: 'k-hd' }, `Added ${k.label} models`), l, err, h('div', { class: 'pf-ft' }, add, h('span', { class: 'grow' }), ok));
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const list = [...l.children].map((r) => { const [a, b] = r.querySelectorAll('input'); return { label: a!.value.trim(), id: b!.value.trim() }; }).filter((x) => x.label || x.id), r = await post('models', { runtime: k.runtime, list });
      if (r.ok) { await io.reread(); m?.close(true); } else { err.hidden = false; err.textContent = r.error ?? 'failed'; }
    });
    m?.set([{ body: form }]); (l.lastElementChild!.querySelector('input') as HTMLElement).focus();
  }
  // The order a chat goes on in when a plan is used up (desk/never-stop.ts). One list, for every chat and machine.
  async function whenOut(m: Menu | null) {
    type Step = { runtime: string; on: boolean; model?: string; effort?: string };
    let book: { order: Step[]; out: Record<string, number> } | null = await fetch('/live/never').then((r) => (r.ok ? r.json() : null), () => null);
    if (!book || !m) return;
    const err = h('div', { class: 'cerr', role: 'alert', hidden: '' }), box = h('div', { class: 'pf-form', 'data-k': 'when-out' });
    const save = async (change: { order?: Step[]; back?: string }) => { const r = await post('never', change); err.hidden = r.ok; if (r.ok) book = r.data; else err.textContent = r.error ?? 'failed'; draw(); };
    const kindAt = (runtime: string) => io.kinds().find((k) => k.runtime === runtime);
    const show = () => m.set([{ body: box }]);
    const choose = (order: Step[], s: Step, k: Kind) => {
      const model = s.model ?? (k as any).model as string;
      m.set([{ id: 'back', label: 'When out', icon: bake('agent'), run: () => { show(); return false; } }, '-', { head: k.label, icon: markOfProgram(k.runtime) },
        ...k.models.map((x): Part => ({ id: x, label: k.names[x] ?? x, on: x === model, run: () => { s.model = x; delete s.effort; void save({ order }).then(show); return false; } })),
        ...(k.efforts[model]?.list.length ? ['-' as const, { head: 'Effort' }, ...k.efforts[model]!.list.map(([id, label]): Part => ({ id: `e-${id}`, label: label!, on: id === (s.effort ?? k.efforts[model]!.now), run: () => { s.effort = id; void save({ order }).then(show); return false; } }))] : [])]);
    };
    const draw = () => {
      const order = [...book!.order, ...io.kinds().filter((k) => !book!.order.some((s) => s.runtime === k.runtime)).map((k) => ({ runtime: k.runtime, on: false }))] as Step[];
      box.replaceChildren(h('div', { class: 'k-hd' }, 'When out'), ...order.map((s, i) => {
        const k = kindAt(s.runtime), name = k?.label ?? (s.runtime === 'omp' ? 'Oh My Pi' : s.runtime[0]!.toUpperCase() + s.runtime.slice(1)), model = s.model ?? (k as any)?.model ?? '';
        const plan = s.runtime === 'omp' && model.startsWith('xai-oauth/') ? 'grok' : s.runtime, t = book!.out[plan] ?? 0;
        const arrow = (by: number, sign: string, title: string) => {
          const b = h('button', { class: 'k-btn ghost sm', type: 'button', 'data-k': `${title.toLowerCase()}-${s.runtime}`, title, 'aria-label': `${name} ${title.toLowerCase()}` }, sign);
          b.disabled = !order[i + by];
          b.addEventListener('click', () => { [order[i], order[i + by]] = [order[i + by]!, order[i]!]; void save({ order }); });
          return b;
        };
        const sw = h('button', { class: 'k-sw', type: 'button', role: 'switch', 'aria-checked': String(s.on), 'aria-label': name, 'data-k': `go-${s.runtime}` });
        sw.addEventListener('click', () => { s.on = !s.on; void save({ order }); });
        let out: HTMLElement | null = null;
        if (t > Date.now()) {
          out = h('button', { class: 'k-btn ghost sm out', type: 'button', 'data-k': `back-${s.runtime}`, title: 'Try again' }, `out until ${when(t)}`);
          out.addEventListener('click', () => void save({ back: plan }));
        }
        let what: HTMLElement = h('span', { class: 'nt' }, k ? '' : 'not here');
        if (k?.models.length) {
          const words = `${k.names[model] ?? model}${s.effort ? ` · ${s.effort}` : ''}`;
          what = h('button', { class: 'k-sel', type: 'button', 'data-k': `model-${s.runtime}`, 'aria-label': `${name}: ${words}` }, h('span', { class: 'k-t' }, words), h('span', { class: 'k-ar', 'aria-hidden': 'true' }, '▾'));
          what.addEventListener('click', () => choose(order, s, k));
        }
        return h('div', { class: 'pf go' }, sw, h('span', { class: 'nm' }, name), arrow(-1, '↑', 'Up'), arrow(1, '↓', 'Down'), h('div', { class: 'sub' }, what, ...(out ? [out] : [])));
      }), err);
    };
    draw(); show();
  }
  modelB.addEventListener('click', () => {
    // A phone picks among the models of the program that runs, no more: another program, added models and the order when one is out are the desk's (desk/phone-door.ts).
    const all = [...io.kinds()].filter((k) => !onPhone() || k.runtime === v?.runtime).sort((a, b) => Number(b.runtime === v?.runtime) - Number(a.runtime === v?.runtime));
    const k0 = kind(), now = v!, own: Part[] = !k0 || onPhone() ? [] : [
      ...(k0.models.includes(now.model) ? [{ id: 'first', label: `New agents start with ${nameOf(now.model)}`, icon: bake('agent'), on: (k0 as any).model === now.model, run: () => { void post('models', { runtime: k0.runtime, first: now.model }).then((r) => (r.ok ? io.reread() : io.err(r.error ?? 'failed'))); } }] : []),
      { id: 'add-model', label: `Add a ${k0.label} model`, icon: bake('plus'), more: true, run: () => { void addModels(m, k0); return false; } },
      { id: 'when-out', label: 'When out', icon: bake('agent'), more: true, run: () => { void whenOut(m); return false; } },
      { id: 'small-jobs', label: 'Small jobs', icon: bake('agent'), more: true, run: (row) => { void import('./small-jobs-menu.ts').then((x) => x.smallJobsMenu(m, io.kinds(), () => { m?.close(true); modelB.click(); }, io.err), () => unloaded(row)); return false; } }, '-'];
    const m: Menu | null = openMenu(modelB, 'Model', (phone ? tuning() : own).concat(all.flatMap((k): Part[] => [{ head: k.label, icon: markOfProgram(k.runtime) }, ...k.models.map((m) => ({ id: `${k.runtime}/${m}`, label: k.names[m] ?? m, on: k.runtime === v?.runtime && m === v?.model, run: () => io.program(k.runtime, m) }))])), !onPhone() && all.reduce((n, k) => n + k.models.length, 0) > 10 ? 'Find a model' : undefined);   // on a phone a search field would raise the keyboard over the list
  });
  // On a phone, over the models: the effort as a slider, and the mode, which a phone only reads (desk/phone-door.ts).
  function tuning(): Part[] {
    const l = kind()?.efforts[v!.model]?.list ?? [], at = Math.max(0, l.findIndex(([id]) => id === v!.effort)), mode = nameOf(v!.mode), out: Part[] = [];
    if (l.length > 1) {
      const pic = h('span', { class: 'k-ic' }), name = h('b', {}), slide = h('input', { type: 'range', min: '0', max: String(l.length - 1), step: '1', 'aria-label': 'Effort', 'data-k': 'effort-slide' }) as HTMLInputElement;
      const say = () => { const [id, label] = l[Number(slide.value)]!; pic.replaceChildren(heatOf(l, id)); name.textContent = label; slide.setAttribute('aria-valuetext', label); };
      slide.value = String(at); say();
      slide.addEventListener('input', say); slide.addEventListener('change', () => io.change('effort', l[Number(slide.value)]![0]));
      out.push({ body: h('div', { class: 'cb-tune' }, h('div', { class: 'cb-ln' }, pic, h('span', {}, 'Effort'), name), slide) });
    }
    if (kind()?.modes.length && mode) out.push({ body: h('div', { class: 'cb-tune cb-ln' }, h('span', { class: 'k-ic' }, mitt(v!.mode)), h('span', {}, 'Mode'), h('b', {}, mode)) });
    return out.length ? [...out, '-'] : [];
  }
  // Behind the ring on a phone: how full, what it cost, and Compact.
  ringB.addEventListener('click', () => {
    const c = v!.compact ?? 'no', line = (what: string, value: string): Part => ({ body: h('div', { class: 'cb-tune cb-ln' }, h('span', {}, what), h('b', {}, value)) });
    const m: Menu | null = openMenu(ringB, 'Context', [line('Context', v!.ring ? v!.ring.of ?? `${v!.ring.pct}%` : 'not known yet'), ...(v!.price?.line ? [line('Cost', v!.price.line)] : []), '-',
      { id: 'compact', label: 'Compact', icon: bake('compact'), off: c !== 'can', note: { can: '', queued: 'after this turn', running: 'now', no: `not with ${kind()?.label ?? 'this chat'}` }[c], run: () => io.compact() },
      ...(setsAt(v!.runtime) ? [{ id: 'compact-at', label: 'Compact at', icon: bake('compact'), more: true, run: (row: HTMLElement) => { void import('./compact-at.ts').then((x) => x.compactAtList(m, agent), () => unloaded(row)); return false; } }] : [])]);
  });
  effortB.addEventListener('click', () => { const l = kind()?.efforts[v!.model]?.list ?? []; openMenu(effortB, 'Effort', l.map(([id, label]) => ({ id, label, icon: heatOf(l, id), on: id === v?.effort, run: () => io.change('effort', id) }))); });
  modeB.addEventListener('click', () => openMenu(modeB, 'Mode', (kind()?.modes ?? []).map((m) => ({ id: m, label: nameOf(m), icon: mitt(m), on: m === v?.mode, run: () => io.change('mode', m) }))));
  const drawFeats = (l: Feature[]) => feats.replaceChildren(...l.map((f) => {
    const pic = /fast/i.test(f.id) ? 'fast' : /ultra|workflow/i.test(f.id) ? 'ultra' : '';
    if (f.options) {
      const b = pill(`feat-${f.id}`, f.label), now = f.options.find(([id]) => id === f.value);
      face(b, bake(pic || 'gear'), now?.[1] ?? f.label);
      b.addEventListener('click', () => openMenu(b, f.label, f.options!.map(([id, label]) => ({ id, label, on: id === f.value, run: () => io.feature(f.id, id) }))));
      return b;
    }
    const on = f.value === true, b = h('button', { class: `cb-i tog${pic ? '' : ' txt'}`, type: 'button', 'data-k': `feat-${f.id}`, 'aria-pressed': String(on), title: `${f.label} ${on ? 'on' : 'off'}`, 'aria-label': f.label }, pic ? bake(pic) : f.label);
    b.addEventListener('click', () => io.feature(f.id, !on));
    return b;
  }));
  function drawSend() { const some = !!ta.value.trim() || list().length > 0; crow.classList.toggle('some', some); stop.hidden = !v?.working; send.hidden = !!v?.working && !some; send.toggleAttribute('disabled', !some); later.hidden = phone || !v?.working || !some; const t = phone ? (v?.working ? 'Queue' : 'Send') : v?.working ? 'Send now (⌘⏎)' : 'Send (⏎)'; if (send.getAttribute('aria-label') !== t) { send.title = t; send.setAttribute('aria-label', t); } }
  function drawQueue(q?: Queue) {
    qEl.hidden = !q?.list.length;
    if (!q?.list.length) { qEl.replaceChildren(); return; }
    const b = (k: string, text: string, tip: string, run: () => void) => { const x = h('button', { class: k === 'x' ? 'k-x' : 'k-btn ghost sm', type: 'button', 'data-k': `q-${k}`, title: tip, 'aria-label': tip }, text); x.addEventListener('click', run); return x; };
    qEl.replaceChildren(h('div', { class: 'cb-qh' }, `Queued ${q.list.length}`, ...(q.held ? [h('span', {}, 'held')] : [])), ...q.list.map((m) => h('div', { class: 'cb-qr', 'data-msg': m.id },
      h('span', { class: 'nm', title: m.text }, m.text || 'Attachment', ...(m.files ? [` +${m.files}`] : [])),
      b('now', 'Send now', 'Send now', () => io.now(m.id, 'steer')), b('cut', 'Interrupt', 'Stop and send', () => io.now(m.id, 'interrupt')),
      b('edit', 'Edit', 'Edit', () => io.edit(m.id)), b('x', '×', 'Remove', () => io.unqueue(m.id)))));
  }
  function draw(next: BarView) {
    v = next;
    const k = kind(), l = k?.efforts[v.model]?.list ?? [];
    once('model', [v.runtime, v.model, v.waiting, nameOf(v.model)], () => { face(modelB, markOfProgram(v!.runtime), nameOf(v!.model) || k?.label || v!.runtime); modelB.classList.toggle('next', v!.waiting); if (v!.waiting) modelB.title = 'With your next message'; });
    once('effort', [l, v.effort], () => face(effortB, heatOf(l, v!.effort), l.length ? l.find(([id]) => id === v!.effort)?.[1] ?? 'Effort' : ''));
    once('mode', [k?.modes, v.mode, nameOf(v.mode)], () => face(modeB, mitt(v!.mode), k?.modes.length ? nameOf(v!.mode) || 'Mode' : ''));
    once('feats', v.features, () => { const had = feats.contains(document.activeElement) ? (document.activeElement as HTMLElement).dataset.k : ''; drawFeats(v!.features); if (had) [...feats.querySelectorAll<HTMLElement>('[data-k]')].find((b) => b.dataset.k === had)?.focus({ preventScroll: true }); });
    once('queue', v.queue, () => drawQueue(v!.queue));
    once('ring', [v.ring, v.price?.tip], () => { const r = v!.ring; ring.hidden = !r && !phone; ringB.setAttribute('aria-label', r ? `Context ${r.pct}%` : 'Context'); if (!r) return; const extra = v!.price && !v!.price.line && v!.price.tip ? ` · ${v!.price.tip}` : ''; ring.className = `cring${r.level ? ` ${r.level}` : ''}`; ring.title = r.tip + extra; ring.dataset.pct = String(r.pct); ring.setAttribute('aria-label', `Context ${r.pct}%`); (ring.firstElementChild as HTMLElement).style.setProperty('--p', `${r.pct}%`); });
    once('price', v.price, () => { const p = v!.price; costEl.hidden = !p?.line; costEl.textContent = p?.line ?? ''; costEl.title = p?.tip ?? ''; });
    once('offer', v.offer, () => { const o = v!.offer; goBtn.hidden = !o; goBtn.textContent = o?.label ?? ''; if (o) { goBtn.title = o.wait ? `${o.kind === 'compact' ? 'Compact' : 'Go on fresh'} ${o.label}` : o.label; goBtn.setAttribute('aria-label', goBtn.title); } goBtn.dataset.k = o?.kind === 'compact' ? 'compact' : 'go-fresh'; goBtn.dataset.wait = o?.wait ? '1' : ''; });
    drawSend();
  }
  goBtn.addEventListener('click', () => { if (goBtn.dataset.wait !== '1') (goBtn.dataset.k === 'compact' ? io.compact : io.fresh)(); });
  send.addEventListener('click', () => { io.send(phone ? 'queue' : 'steer'); ta.focus({ preventScroll: true }); });   // a phone's Send is the Mac's Enter: while the agent works the words wait, and Send now is on the line that waits
  later.addEventListener('click', () => { io.send('queue'); ta.focus({ preventScroll: true }); });
  stop.addEventListener('click', () => { io.stop(); ta.focus({ preventScroll: true }); });

  // ---- `/` and `@`: a list over the message while such a word is at the caret. The keyboard stays in the message.
  let rows: { put: string; el: HTMLElement }[] = [], sel = 0, ask = 0, cmds: Promise<Cmd[]> | null = null, files: Promise<string[]> | null = null, tok: ReturnType<typeof tokenAt> = null;
  const shut = () => { ask++; if (pop.hidden) return; pop.hidden = true; pop.remove(); rows = []; ta.removeAttribute('aria-activedescendant'); };
  const pickRow = (i: number) => { sel = (i + rows.length) % rows.length; rows.forEach((r, n) => r.el.setAttribute('aria-selected', String(n === sel))); rows[sel]!.el.scrollIntoView?.({ block: 'nearest' }); ta.setAttribute('aria-activedescendant', rows[sel]!.el.id); };
  const use = (i: number) => { const r = rows[i]; if (!r || !tok) return; const end = ta.selectionStart ?? ta.value.length, head = ta.value.slice(0, tok.from) + r.put + ' '; ta.value = head + ta.value.slice(end).replace(/^ /, ''); ta.setSelectionRange?.(head.length, head.length); shut(); ta.dispatchEvent(new Event('input')); };
  async function offer() {
    if (onPhone()) return;   // the commands and the files of a space are not the phone's to ask for
    tok = tokenAt(ta.value, ta.selectionStart ?? ta.value.length);
    if (!tok) { shut(); files = null; return; }   // the files are read again for the next word
    const mine = ++ask, w = tok.word.toLowerCase();
    let found: { put: string; name: string; note: string; pic: string }[];
    if (tok.sign === '@') {
      const list = (r: { ok: boolean; data?: unknown }) => (r.ok && Array.isArray(r.data) ? r.data as string[] : []);
      const all = await (io.far ? git.files!(io.space(), tok.word).then(list) : (files ??= git.files!(io.space()).then(list)));   // another machine is asked for what is like the word
      found = rankFiles(all, w).slice(0, 60).map((p) => ({ put: `@${p}`, name: baseName(p), note: dirName(p), pic: 'edit' }));
    } else {
      const all = await (cmds ??= fetch(`/live/commands?id=${encodeURIComponent(agent)}`).then((r) => (r.ok ? r.json() : [])).catch(() => []));
      const at = (c: Cmd) => { const n = c.name.toLowerCase(); return n.startsWith(w) ? 0 : n.includes(w) ? 1 : 9; };
      found = all.filter((c) => at(c) < 9).sort((a, b) => at(a) - at(b) || a.name.localeCompare(b.name)).slice(0, 80).map((c) => ({ put: `/${c.name}`, name: `/${c.name}`, note: c.note || c.hint, pic: c.skill ? 'agent' : 'term' }));
    }
    if (gone || mine !== ask) return;
    if (!found.length) { shut(); return; }
    rows = found.map((f, i) => { const b = h('div', { class: 'k-mi', role: 'option', id: `${pop.id}-${i}`, 'data-value': f.put }, h('span', { class: 'k-ic' }, bake(f.pic)), h('span', { class: 'k-lb' }, f.name), h('span', { class: 'k-nt' }, f.note)); b.addEventListener('pointerdown', (e) => { e.preventDefault(); use(i); }); return { put: f.put, el: b }; });
    pop.replaceChildren(...rows.map((r) => r.el));
    const r = el.getBoundingClientRect();
    document.body.append(pop);
    Object.assign(pop.style, { left: `${Math.round(r.left)}px`, width: `${Math.round(Math.min(r.width, 560))}px`, bottom: `${Math.round((globalThis.innerHeight || 0) - r.top) + 4}px`, maxHeight: `${Math.round(Math.max(120, Math.min(320, r.top - 12)))}px` });
    pop.hidden = false; pickRow(0);
  }
  ta.addEventListener('input', () => { drawSend(); void offer(); });
  ta.addEventListener('blur', shut);
  ta.addEventListener('keydown', (e) => {   // before the pane's own keys: while the list is open, Enter picks and does not send
    if (pop.hidden || e.isComposing) return;
    if (e.key === 'ArrowDown') pickRow(sel + 1); else if (e.key === 'ArrowUp') pickRow(sel - 1); else if (e.key === 'Enter' || e.key === 'Tab') use(sel); else if (e.key === 'Escape') shut(); else return;
    e.preventDefault(); e.stopImmediatePropagation();
  }, true);

  // ---- dictation: press, speak, press. Paseo writes it down on this Mac.
  let rec: MediaRecorder | null = null, ear: Hear = { mic: false }, mine = false, box: { menu: Menu; draw(): void } | null = null;   // mine: this bar asked for the speech model, so it says when it did not come
  const micState = (s: '' | 'on' | 'wait') => { mic.className = `cb-i${s === 'on' ? ' rec' : s === 'wait' ? ' wait' : ''}`; const t = s === 'on' ? 'Stop and write it down' : s === 'wait' ? 'Writing it down' : 'Dictate'; mic.title = t; mic.setAttribute('aria-label', t); mic.toggleAttribute('disabled', s === 'wait'); };
  const far = () => `Getting the speech model: ${Math.floor((ear.of ?? 0) * 100)}%`;
  const deaf = hearing((h) => {
    const was = ear; ear = h; mic.hidden = !h.mic; if (rec || mic.hasAttribute('disabled')) return;
    if (h.need === 'coming') { mic.className = 'cb-i wait'; mic.title = far(); mic.setAttribute('aria-label', far()); } else if (was.need === 'coming') micState('');
    if (mine && h.text && h.need !== 'coming') { mine = false; io.err(h.text); }
    if (!h.need) mine = false;
    if (box) { if (h.need === 'coming') box.draw(); else { box.menu.close(); box = null; } }
  });
  const getIt = () => { mine = true; io.err(''); void getModel(); };
  // The one question, and while the model comes how far it is
  const askModel = () => {
    const form = h('form', { class: 'pf-form rn' }), draw = () => {
      if (ear.need === 'coming') { const bar = h('span', { class: 'k-bar', 'aria-hidden': 'true' }); bar.style.setProperty('--of', String(ear.of ?? 0)); form.replaceChildren(h('div', {}, far()), bar); return; }
      const yes = h('button', { class: 'k-btn go', type: 'button', 'data-k': 'mic-get' }, 'Get it'), no = h('button', { class: 'k-btn ghost', type: 'button', 'data-k': 'mic-no' }, 'Not now');
      yes.addEventListener('click', () => { box = null; m?.close(true); getIt(); }); no.addEventListener('click', () => { box = null; m?.close(true); });
      form.replaceChildren(h('div', {}, `Dictation needs a speech model. ${ear.mb} MB, only once.`), h('div', { class: 'pf-ft' }, yes, no));
    };
    draw(); const m = openMenu(mic, 'Dictation', [{ body: form }]); box = m && ear.need === 'coming' ? { menu: m, draw } : null;
  };
  mic.addEventListener('click', async () => {
    if (rec) { rec.stop(); return; }
    if (ear.need) {   // another window may have asked meanwhile
      const h = await fresh(); if (gone) return;
      if (h.need === 'ask' || h.need === 'coming') { askModel(); return; }
      if (h.need) { getIt(); return; }
    }
    let stream: MediaStream;
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); } catch { io.err('The microphone is not allowed here'); return; }
    if (gone) { for (const t of stream.getTracks()) t.stop(); return; }
    const parts: Blob[] = [], r = new MediaRecorder(stream);
    rec = r; micState('on');
    r.ondataavailable = (e) => parts.push(e.data);
    r.onstop = async () => {
      for (const t of stream.getTracks()) t.stop();
      rec = null;
      if (gone) return;
      micState('wait');
      try {
        const sound = await new OfflineAudioContext(1, 1, 16000).decodeAudioData(await new Blob(parts, { type: r.mimeType }).arrayBuffer()), f = sound.getChannelData(0), pcm = new Int16Array(f.length);
        for (let i = 0; i < f.length; i++) pcm[i] = Math.max(-1, Math.min(1, f[i]!)) * 32767;
        const a = await post('dictate', { data: b64(pcm.buffer) });
        if (!a.ok) throw new Error(a.error);
        if (a.data) { ta.value = `${ta.value}${ta.value && !/\s$/.test(ta.value) ? ' ' : ''}${a.data}`; ta.dispatchEvent(new Event('input')); }
      } catch (e) { io.err(e instanceof Error && e.message ? e.message : 'Nothing was heard'); }
      micState(''); ta.focus({ preventScroll: true });
    };
    r.start();
  });

  drawChips();
  const me = { agent, draw: drawChips, err: (t: string) => { if (t || cerr.textContent?.startsWith(LATE)) io.err(t); } };
  bars.add(me);
  return { el, draw, chips: list, set, zone, dispose() { gone = true; bars.delete(me); shut(); deaf(); rec?.stop(); } };
}

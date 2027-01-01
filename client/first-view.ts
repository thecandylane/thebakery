// The screens of the first run, drawn from one state. Nothing here asks the desk or keeps anything: first-run.ts does, and tests and pictures give a state of their own.
import { h } from './el.ts';
import { pixelIcon } from './icons.ts';
import './icons-first.ts';
import { picks, type Pick } from './kit.choice.ts';
import { toggleBar } from './kit.ts';
import { iconEl } from './marks.ts';
import { STEPS, W, type Step } from './first-words.ts';

export interface Program { id: string; label: string; state: 'in' | 'out' | 'missing' | 'here' | 'key'; ready: boolean; sign?: boolean }   // sign: its sign-in can be started from here. ready: the engine can start it now
export interface Trouble { what: string; text: string; go: string; label: string }   // go: what the one way on does
export interface Task { id: string; title: string; text: string }
export interface Change { file: string; plus: number; minus: number }
export type Live = 'start' | 'works' | 'asks' | 'look' | 'none' | 'stopped';
export interface First {
  step: Step; phone?: boolean; busy?: string; of?: number;   // of: how much of the engine is fetched, from 0 to 1
  trouble?: Trouble | null;
  programs?: Program[]; ai: string; signing?: string; work: string; address: string; project?: string; tasks: Task[]; task: string; own: string;
  aside?: boolean; dialog?: boolean; live?: Live; changes?: Change[]; files?: number; end?: 'kept' | 'dropped' | 'looked' | ''; usage: boolean;
}
export type Act = (what: string, value?: string) => void;

const button = (act: Act, what: string, text: string, cls: string, more: Record<string, string> = {}) => { const b = h('button', { class: cls, type: 'button', 'data-k': `first-${what}`, ...more }, text); b.addEventListener('click', () => act(what)); return b; };
export const setBar = (el: HTMLElement, of: number): void => { el.style.setProperty('--of', String(of)); el.setAttribute('aria-valuenow', String(Math.round(of * 100))); };
export const labelOf = (s: First, id = s.ai): string => s.programs?.find((p) => p.id === id)?.label ?? 'Your AI';
const p = (cls: string, text: string) => h('p', { class: cls }, text);
const pic = (id: string) => (id === 'key' ? pixelIcon('keys', 2) : iconEl(id, 'idle'));

// What the main button of a screen says and does.
export function mainOf(s: First): { go: string; label: string; off?: boolean } {
  if (s.trouble) return { go: s.trouble.go, label: s.trouble.label };
  if (s.phone) return { go: 'phone', label: W.phone.go };
  if (s.busy === 'start') return { go: 'next', label: s.of === undefined ? W.starting : W.fetching, off: true };
  if (s.step === 'hello') return { go: 'next', label: W.hello.go };
  if (s.step === 'ai') {
    if (s.signing) return { go: 'unsign', label: W.ai.stop };
    if (s.ai === 'key') return { go: 'keys', label: W.ai.keys };
    const x = s.programs?.find((q) => q.id === s.ai);
    if (!x) return { go: 'use', label: W.ai.use('it'), off: true };
    if (s.busy) return { go: 'use', label: W.ai.use(x.label), off: true };
    return x.state === 'missing' ? { go: 'get', label: W.ai.get(x.label) } : x.state === 'out' ? { go: 'sign', label: W.ai.signIn(x.label) } : { go: 'use', label: W.ai.use(x.label) };
  }
  if (s.step === 'work') return s.busy ? { go: 'work', label: W.work.busy[s.busy as 'practice'] ?? '...', off: true } : { go: 'work', label: s.work === 'folder' ? W.work.choose : s.work === 'address' ? W.work.fetch : W.work.make, off: (s.work === 'address' || (s.work === 'folder' && s.dialog === false)) && !s.address.trim() };
  if (s.step === 'task') return { go: 'task', label: W.task.go, off: !!s.busy || (s.task === 'own' && !s.own.trim()) };
  return { go: 'close', label: W.done.go };
}

function body(s: First, act: Act): (Node | string)[] {
  if (s.phone) return [];
  if (s.of !== undefined && s.step !== 'hello') { const bar = h('span', { class: 'k-bar', role: 'progressbar', 'aria-label': W.fetching }); setBar(bar, s.of); return s.trouble ? [bar] : [h('p', { class: 'f-small', role: 'status' }, W.fetchingNote), bar]; }
  switch (s.step) {
    case 'hello': return [p('f-small', W.hello.small)];
    case 'ai': {
      if (s.busy === 'start') return [h('p', { class: 'f-small', role: 'status' }, W.startingNote)];
      if (!s.programs) return [h('p', { class: 'f-small', role: 'status' }, W.ai.looking)];
      const x = s.programs.find((q) => q.id === s.ai), list: Pick[] = s.programs.map((q) => ({ k: q.id, pic: pic(q.id), name: q.label, state: W.ai.states[q.state], good: q.state === 'in' || q.state === 'key' }));
      const note = s.signing ? W.ai.wait(labelOf(s, s.signing)) : s.ai === 'key' ? W.ai.keySafe : !x ? '' : x.state === 'missing' ? W.ai.page(x.label) : x.state === 'here' ? W.ai.here(x.label) : W.ai.own(x.label);
      return [picks(W.ai.title, 'first-ai-', [...list, { k: 'key', pic: pic('key'), name: W.ai.key, note: W.ai.keyNote }], s.ai, (k) => act('pick-ai', k)).el, h('p', { class: 'f-small', role: 'status' }, note), ...(x?.state === 'here' && !s.signing && x.sign ? [h('div', {}, button(act, 'sign', W.ai.signIn(x.label), 'k-btn sm ghost'))] : []), ...(s.signing ? [h('div', { class: 'f-term' })] : [])];
    }
    case 'work': {
      const list: Pick[] = [{ k: 'practice', pic: pixelIcon('loaf', 2), name: W.work.practice, note: W.work.practiceNote }, { k: 'folder', pic: pixelIcon('space', 2), name: W.work.folder, note: W.work.folderNote }, { k: 'address', pic: pixelIcon('map', 2), name: W.work.address, note: W.work.addressNote }];
      const path = s.work === 'folder' && s.dialog === false;   // no folder window on this system: its path is typed
      const field = h('input', { class: 'k-find', type: 'text', 'data-k': 'first-address', 'aria-label': path ? W.work.folder : W.work.field, placeholder: path ? W.work.pathHint : W.work.hint, spellcheck: 'false', autocomplete: 'off' }); field.value = s.address;
      field.addEventListener('input', () => act('address', field.value)); field.addEventListener('keydown', (e) => { if (e.key === 'Enter' && field.value.trim()) { e.preventDefault(); act('work'); } });
      return [picks(W.work.title, 'first-work-', list, s.work, (k) => act('pick-work', k)).el, ...(s.work === 'address' || path ? [field] : [])];
    }
    case 'task': {
      const own = h('textarea', { class: 'k-find', rows: '2', 'data-k': 'first-own', 'aria-label': W.task.ownHint, placeholder: W.task.ownHint }); own.value = s.own; own.addEventListener('input', () => act('own', own.value));
      const x = s.programs?.find((q) => q.id === s.ai);
      return [picks(W.task.title, 'first-task-', [...s.tasks.map((t) => ({ k: t.id, name: t.title })), { k: 'own', name: W.task.own }], s.task, (k) => act('pick-task', k)).el, ...(s.task === 'own' ? [own] : []),
        h('p', { class: 'f-small' }, h('b', {}, W.task.pays(x?.state === 'key' ? W.task.key : W.task.plan(x?.label ?? 'AI'))), ' ', W.task.safe)];
    }
    case 'done': {
      const door = (k: string, icon: string, name: string, note: string) => { const b = h('button', { class: 'k-btn big', type: 'button', 'data-k': `first-door-${k}` }, pixelIcon(icon, 2), h('span', {}, name), h('small', {}, note)); b.addEventListener('click', () => act('door', k)); return b; };
      return [h('div', { class: 'f-doors' }, door('phone', 'phone', W.done.phone, W.done.phoneNote), door('apps', 'mods', W.done.apps, W.done.appsNote), door('sea', 'scenes', W.done.sea, W.done.seaNote), door('presets', 'toolkit', W.done.presets, W.done.presetsNote)),
        h('div', { class: 'f-ask' }, h('div', {}, h('b', {}, W.done.ask), p('f-small', W.done.askNote), p('f-small', W.done.sent)), toggleBar(W.done.ask, 'first-usage-', [['no', W.done.no], ['yes', W.done.yes]], s.usage ? 'yes' : 'no', (k) => act('usage', k)).el)];
    }
  }
}

function saysOf(s: First): [string, string] {
  if (s.phone) return [W.phone.title, W.phone.line];
  if (s.step !== 'done') return [W[s.step].title, W[s.step].line];
  const who = labelOf(s), n = s.files ?? s.changes?.length ?? 0;
  return [s.end ? W.done.title : W.done.skipped.split('. ')[0]! + '.', s.end === 'kept' ? W.done.kept(who, n) : s.end === 'dropped' ? W.done.dropped(who) : s.end === 'looked' ? W.done.looked(who) : W.done.skipped.split('. ')[1]!];
}

// One screen: the chef with what it says, the choice, and the row with Later, the five marks and the one main button.
export function screen(s: First, act: Act): HTMLElement {
  const [title, line] = saysOf(s), at = STEPS.indexOf(s.step), main = mainOf(s);
  const go = button(act, main.go, main.label, 'k-btn main', { 'data-main': '' }); if (main.off) go.setAttribute('disabled', '');
  return h('section', { class: 'f-card', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'f-title', 'aria-describedby': 'f-line', 'data-step': s.phone ? 'phone' : s.step },
    h('header', { class: 'f-says' }, h('div', { class: 'f-chef' }, pixelIcon('chef', 5)), h('div', {}, h('h1', { id: 'f-title', tabindex: '-1' }, title), h('p', { id: 'f-line' }, line))),
    h('div', { class: 'f-body' }, ...(s.trouble ? [h('div', { class: 'f-bad', role: 'alert' }, s.trouble.text)] : []), ...body(s, act)),
    h('footer', { class: 'f-foot' }, ...(s.phone || s.step === 'done' ? [] : [button(act, 'later', W.later, 'k-btn ghost')]), ...(at > 0 && at < 4 && !s.phone ? [button(act, 'back', W.back, 'k-btn ghost')] : []),
      s.phone ? h('span', { class: 'grow' }) : h('span', { class: 'f-dots grow', role: 'img', 'aria-label': W.step(at + 1) }, ...STEPS.map((_, i) => h('i', { class: i < at ? 'was' : i === at ? 'now' : '' }))), go));
}

// While the task runs the guide stands small beside the real chat: what happens now, the four marks, and what there is to press.
export function dock(s: First, act: Act, diff?: Node): HTMLElement {
  if (s.aside) return h('section', { class: 'f-dock', role: 'region', 'aria-label': W.guide }, h('header', { class: 'f-says' }, h('div', { class: 'f-chef' }, pixelIcon('chef', 3)), h('div', { role: 'status' }, h('h2', {}, W.aside.title), h('p', {}, W.aside.line))),
    h('footer', { class: 'f-foot' }, h('span', { class: 'grow' }), button(act, 'aside', W.aside.go, 'k-btn main')));
  const live = s.live ?? 'start', [title, line] = W.live[live], at = { start: 0, works: 0, asks: 1, look: 2, none: 3, stopped: 0 }[live], n = s.changes?.length ?? 0;
  const keys = s.trouble ? [button(act, s.trouble.go, s.trouble.label, 'k-btn main')] : s.busy ? [] : live === 'look' ? [button(act, 'drop', W.live.drop, 'k-btn stop'), button(act, 'keep', W.live.keep, 'k-btn main')]
    : live === 'none' ? [button(act, 'looked', W.live.next, 'k-btn main')] : live === 'stopped' ? [button(act, 'other', W.live.other, 'k-btn main')] : [button(act, 'show', W.live.show, live === 'asks' ? 'k-btn main' : 'k-btn')];
  return h('section', { class: `f-dock${live === 'look' ? ' wide' : ''}`, role: 'region', 'aria-label': W.guide, 'data-live': live },
    h('header', { class: 'f-says' }, h('div', { class: 'f-chef' }, pixelIcon('chef', 3)), h('div', { role: 'status' }, h('h2', {}, title), h('p', {}, s.trouble ? s.trouble.text : line))),
    h('ol', { class: 'f-marks' }, ...W.live.marks.map((m, i) => h('li', { class: i < at ? 'was' : i === at ? 'now' : '', ...(i === at ? { 'aria-current': 'step' } : {}) }, m))),
    ...(live === 'look' ? [h('div', { class: 'f-diff' }, ...(diff ? [diff] : [h('b', {}, W.live.files(n))]))] : []),
    h('footer', { class: 'f-foot' }, button(act, 'later', W.later, 'k-btn ghost'), h('span', { class: 'grow' }), ...keys));
}

// The Project picker: a glass popover under the button that opened it, with the kit's tabs Folder | Clone | New. Each tab runs its action
// (project.add, project.clone, project.create), so it is logged like any other; the app's native picker asks for the folder. A tab whose action
// this window cannot run is left out. With more than one machine a row of them stands on top: the native picker is this Mac's, any other folder is typed,
// with what that machine has under the field; In is the folder a clone or a new project lands in. On success the new project is opened with `go`; an error stays in the popover, first line only.
import { find, homeOf, machines, run } from './actions.ts';
import { rove, toggleBar } from './kit.ts';
import { pixelIcon } from './icons.ts';
import { getState } from './store.ts';
import { h } from './tiles.ts';
import { HOME } from './types.ts';

const TABS = [['project.add', 'Folder'], ['project.clone', 'Clone'], ['project.create', 'New']] as const;
export interface Picker { open(from: HTMLElement, machine?: string): void; close(): void; isOpen(): boolean }

const can = (id: string) => { const a = find(id); return !!a && (!a.when || a.when()); };
export const pickerReady = (): boolean => can('project.add');

const app = () => (globalThis as { bakery?: { repos?: { folders?(q: string, machine: string): Promise<{ ok?: boolean; data?: unknown; error?: string }> } } }).bakery?.repos;

export function createPicker(go: (kind: string, id: string) => void): Picker {
  const tabs = h('div', { class: 'k-tabs', role: 'tablist', 'aria-label': 'Project' });
  const choose = h('button', { class: 'pk-row', type: 'button', 'data-k': 'pk-folder' }, pixelIcon('space', 1), h('span', {}, 'Choose folder…'));
  const seg = h('div', { class: 'pk-seg' });
  const path = h('input', { class: 'k-find pk-field', type: 'text', 'data-k': 'pk-path', 'aria-label': 'Folder', placeholder: 'Folder', spellcheck: 'false', autocomplete: 'off' });
  const found = h('div', { class: 'pk-found', role: 'group', 'aria-label': 'Folders' });
  const into = h('input', { class: 'k-find pk-field', type: 'text', 'data-k': 'pk-into', 'aria-label': 'In', spellcheck: 'false', autocomplete: 'off' }), intoRow = h('label', { class: 'pk-in' }, 'In', into);
  const url = h('input', { class: 'k-find pk-field', type: 'text', 'data-k': 'pk-url', 'aria-label': 'URL', placeholder: 'URL', spellcheck: 'false', autocomplete: 'off' });
  const name = h('input', { class: 'k-find pk-field', type: 'text', 'data-k': 'pk-name', 'aria-label': 'Name', placeholder: 'Name', spellcheck: 'false', autocomplete: 'off', maxlength: '60' });
  const err = h('div', { class: 'pk-err', 'data-k': 'pk-err', role: 'alert', hidden: '' });
  const cancel = h('button', { class: 'k-btn ghost', type: 'button', 'data-k': 'pk-cancel' }, 'Cancel');
  const add = h('button', { class: 'k-btn go', type: 'button', 'data-k': 'pk-go' }, 'Add');
  const acts = h('div', { class: 'pk-acts' }, cancel, add);
  const body = h('div', { class: 'pk-b' }, seg, choose, path, found, url, name, intoRow, err, acts);
  const root = h('div', { class: 'pk', role: 'dialog', 'aria-label': 'Project', hidden: '' }, tabs, body);
  document.body.append(root);

  let shown = false, at = 'project.add', from: HTMLElement | null = null, busy = false, on = HOME, asks = 0;
  const field = () => (at === 'project.clone' ? url : at === 'project.create' ? name : path);
  const typed = () => !!app()?.folders;   // this window can reach a folder by its path
  // What the machine has that fits the words typed so far. An answer that comes after a later question is dropped.
  async function look() {
    const n = ++asks, q = path.value.trim();
    if (!typed() || at !== 'project.add') return;
    const r = await app()!.folders!(q || '~/', on).catch(() => null);
    if (n !== asks || !shown) return;
    found.replaceChildren(...(Array.isArray(r?.data) ? r.data as string[] : []).map((p) => {
      const b = h('button', { class: 'pk-row', type: 'button', 'data-folder': p, title: p }, pixelIcon('space', 1), h('span', {}, p.length > 34 ? `…${p.slice(-33)}` : p));
      b.addEventListener('click', () => { path.value = p; void submit(); });
      return b;
    }));
    if (r && !r.ok) { err.textContent = r.error ?? 'failed'; err.hidden = false; }
  }
  function to(machine: string) { on = machine; path.value = ''; into.value = homeOf(getState().projects, on); err.hidden = true; found.replaceChildren(); paint(); void look(); }
  function paint() {
    const list = TABS.filter(([id]) => can(id));
    if (!list.some(([id]) => id === at)) at = list[0]?.[0] ?? 'project.add';
    tabs.replaceChildren(...list.map(([id, label]) => {
      const b = h('button', { class: 'k-tab', type: 'button', role: 'tab', 'data-k': `pk-${id.slice(8)}`, 'aria-selected': String(id === at) }, label);
      b.addEventListener('click', () => { at = id; err.hidden = true; paint(); void look(); });
      return b;
    }));
    rove(tabs);
    const all = machines(); seg.hidden = !all.length;
    seg.replaceChildren(toggleBar('Machine', 'pk-m-', all.map((m) => [m.value, m.label] as const), on, (m) => { to(m); (choose.hidden ? field() : choose).focus({ preventScroll: true }); }).el);
    choose.hidden = at !== 'project.add' || on !== HOME;
    path.hidden = found.hidden = at !== 'project.add' || !typed();
    intoRow.hidden = at === 'project.add' || !typed();
    url.hidden = at !== 'project.clone';
    name.hidden = at !== 'project.create';
    acts.hidden = false;
    add.hidden = at === 'project.add' && !typed();
    add.textContent = busy ? (at === 'project.clone' ? 'Cloning…' : 'Adding…') : 'Add';
    (add as HTMLButtonElement).disabled = busy || !field().value.trim();
  }
  async function submit(native = false) {
    if (busy || (!native && !field().value.trim())) return;
    busy = true; err.hidden = true; paint();
    const its = { ...(machines().length ? { machine: on } : {}), ...(typed() && at !== 'project.add' ? { into: into.value } : {}) };
    const e = native ? await run('project.add', {}, 'you') : await run(at === 'project.add' ? 'project.folder' : at, at === 'project.clone' ? { url: url.value, ...its } : at === 'project.create' ? { name: name.value, ...its } : { path: path.value, ...its }, 'you');
    busy = false;
    if (!shown) return;
    if (e.ok && e.go) { close(); go(e.go[0], e.go[1]); return; }
    if (!e.ok) { err.textContent = e.text; err.hidden = false; }
    paint();
  }
  function open(el: HTMLElement, machine = HOME) {
    if (shown) { close(); return; }
    shown = true; from = el; at = 'project.add'; busy = false; url.value = ''; name.value = '';
    to(machine);
    root.hidden = false;
    const r = el.getBoundingClientRect(), w = globalThis.innerWidth || 0;
    root.style.left = `${Math.max(8, Math.min(Math.round(r.left), w ? w - 348 : Math.round(r.left)))}px`;
    root.style.top = `${Math.round(r.bottom) + 4}px`;
    (choose.hidden ? field() : choose).focus({ preventScroll: true });
    document.addEventListener('pointerdown', outside, true);
  }
  function close() {
    if (!shown) return;
    shown = false;
    root.hidden = true;
    document.removeEventListener('pointerdown', outside, true);
    const b = from; from = null;
    if (b?.isConnected) b.focus({ preventScroll: true });
  }
  function outside(e: Event) { const t = e.target as Node | null; if (shown && t && !root.contains(t) && !from?.contains(t)) close(); }

  choose.addEventListener('click', () => { void submit(true); });
  add.addEventListener('click', () => { void submit(); });
  cancel.addEventListener('click', close);
  let wait: ReturnType<typeof setTimeout> | undefined;
  path.addEventListener('input', () => { clearTimeout(wait); wait = setTimeout(() => { void look(); }, 150); });
  for (const f of [url, name, path, into]) {
    f.addEventListener('input', paint);
    f.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); void submit(); } });
  }
  root.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); } });
  return { open, close, isOpen: () => shown };
}

// Real git in the space panel: the Changes drawer and the diff pane of a real space (a space with a path). Demo spaces never come here.
// The node does the git (window.bakery.git, preload); this file asks, draws and refreshes. Nothing here runs a command of its own.
//
// Interface:
//   gitDrawer(sp, io)       -> { el, dispose() }   the Changes drawer: branch, message, the one primary button, STAGED and CHANGES, the undo row
//   gitDiff(sp, file)       -> { el, dispose() }   the diff pane of one file: hunks (unstaged first, then staged) with Keep and Undo
//   io: { open(file) }      for the drawer: the panel opens the diff pane of a file
// A space on another machine: what changed, as one list (its engine does not tell staged from not), and its diffs; Commit takes every change, Push uses that machine's own git sign-in. No Keep or Undo there.
// Both watch the project's status: on open, after every action, on window focus and every 3 s while one of them is on screen.
import { h } from './el.ts';
import { hunkLines } from './hunk-lines.ts';
import { baseName, dirName, lastLine, primary } from './panes-core.ts';
import { setGitStatus } from './store.ts';
import { unsent } from './unsent.ts';
import { dragFile } from './file-drag.ts';
import { far } from './types.ts';
import { trashBox } from './trash-view.ts';
import type { GitStatus, Space } from './types.ts';
// The control whose data-k is k (a file name may hold a quote, so no attribute selector).
const byKey = (root: ParentNode, k: string | undefined) => [...root.querySelectorAll<HTMLElement>('[data-k]')].find((e) => e.dataset.k === k);

export interface GitIo { open(file: string): void; look?: boolean }   // look: read only, nothing that writes is shown or asked (a phone)
export interface GitPiece { el: HTMLElement; dispose(): void }

// ---- the preload's answers: {ok, data} or {ok: false, error}
type Res = { ok: boolean; data?: any; error?: unknown };
interface Bridge {
  status(id: string): Promise<Res>; diff(id: string, file: string, staged: boolean): Promise<Res>;
  stage(id: string, file: string, hunk?: string): Promise<Res>; unstage(id: string, file: string, hunk?: string): Promise<Res>;
  discard(id: string, file: string, hunk?: string): Promise<Res>; restore(id: string, token: string): Promise<Res>;
  commit(id: string, message: string): Promise<Res>; push(id: string): Promise<Res>; fetch(id: string): Promise<Res>;
}
export const hasGit = (): boolean => !!(globalThis as any).window?.bakery?.git;
async function ask(op: keyof Bridge, ...args: unknown[]): Promise<Res> {
  try {
    const g = (globalThis as any).window?.bakery?.git as Bridge | undefined;
    if (!g) return { ok: false, error: 'no git' };
    const r = await (g[op] as (...a: unknown[]) => Promise<Res>)(...args);
    return r && typeof r === 'object' && 'ok' in r ? r : { ok: false, error: 'no answer' };
  } catch (e) { return { ok: false, error: e instanceof Error ? e.message : String(e) }; }
}
const textOf = (v: unknown): string => lastLine(typeof v === 'string' ? v : v instanceof Error ? v.message : v == null ? '' : JSON.stringify(v)) || 'failed';

// ---- the status of a space (hub.project is its id), shared by every piece that shows it
interface Hub { project: string; space: string; status: GitStatus | null; sig: string; err: string; subs: Map<(changed: boolean, hub: Hub) => void, HTMLElement>; timer?: ReturnType<typeof setTimeout>; busy: boolean; again: boolean }
const hubs = new Map<string, Hub>();
let focusWired = false;

async function refresh(hub: Hub): Promise<void> {
  if (hub.busy) { hub.again = true; return; }
  hub.busy = true;
  try {
    const r = await ask('status', hub.project);
    const st = r.ok ? r.data as GitStatus | undefined : undefined;
    const sig = st && Array.isArray(st.files) ? JSON.stringify(st) : '';
    const err = sig ? '' : textOf(r.error);
    const changed = sig !== hub.sig || err !== hub.err;
    if (sig) { hub.status = st!; setGitStatus(hub.space, st!); }
    hub.sig = sig; hub.err = err;
    for (const f of [...hub.subs.keys()]) f(changed, hub);
  } finally {
    hub.busy = false;
    if (hub.again) { hub.again = false; void refresh(hub); }
  }
}
// On screen: in the page, nothing above it hidden (a panel put away, a closed drawer), the page itself visible.
function onScreen(el: HTMLElement): boolean {
  if (!el.isConnected || document.hidden) return false;
  for (let e: HTMLElement | null = el; e; e = e.parentElement) if (e.hidden) return false;
  return true;
}
// The first read always runs; after that git is asked only while a piece is on screen.
function tick(hub: Hub, first = false) {
  const go = first || [...hub.subs.values()].some(onScreen);
  void (go ? refresh(hub) : Promise.resolve()).then(() => { if (hubs.get(hub.project) === hub && hub.subs.size) hub.timer = setTimeout(() => tick(hub), 3000); });
}
function watch(sp: Space, el: HTMLElement, fn: (changed: boolean, hub: Hub) => void): { hub: Hub; stop(): void } {
  let hub = hubs.get(sp.id);
  if (!hub) { hub = { project: sp.id, space: sp.id, status: null, sig: '', err: '', subs: new Map(), busy: false, again: false }; hubs.set(sp.id, hub); }
  const mine = hub;
  mine.subs.set(fn, el);
  if (mine.subs.size === 1) tick(mine, true);
  else fn(false, mine);
  if (!focusWired && typeof addEventListener === 'function') {
    focusWired = true;
    addEventListener('focus', () => { for (const x of hubs.values()) if ([...x.subs.values()].some(onScreen)) void refresh(x); });
  }
  return {
    hub: mine,
    stop() {
      mine.subs.delete(fn);
      if (!mine.subs.size) { clearTimeout(mine.timer); if (hubs.get(mine.project) === mine) hubs.delete(mine.project); }
    },
  };
}

// ---- the undo row: the latest Undo of a project for 30 s, shown wherever git is shown
const undos = new Map<string, { token: string; name: string; timer: ReturnType<typeof setTimeout> }>();
const undoSubs = new Set<() => void>();
const UNDO_MS = 30000;
function setUndo(project: string, token: string, name: string) {
  const old = undos.get(project);
  if (old) clearTimeout(old.timer);
  undos.set(project, { token, name, timer: setTimeout(() => clearUndo(project), UNDO_MS) });
  undoSubs.forEach((f) => f());
}
function clearUndo(project: string) {
  const old = undos.get(project);
  if (!old) return;
  clearTimeout(old.timer);
  undos.delete(project);
  undoSubs.forEach((f) => f());
}
// Discard (a file, or one hunk), and offer the way back.
async function discard(project: string, file: string, hunk?: string): Promise<string> {
  const r = await ask('discard', project, file, hunk);
  const token = r.ok && r.data && typeof r.data.undo === 'string' ? r.data.undo : '';
  if (!r.ok || !token) return textOf(r.error);
  setUndo(project, token, baseName(file));
  return '';
}

function undoRow(project: string, after: (error: string) => void): GitPiece {
  const name = h('span', { class: 'gv-un' }), btn = h('button', { class: 'k-btn sm gv-restore', 'data-k': 'gv-restore', 'data-gv': 'restore' }, 'Restore');
  const el = h('div', { class: 'gv-undo', hidden: '' }, name, btn);
  const draw = () => {
    const u = undos.get(project);
    el.hidden = !u;
    name.textContent = u?.name ?? '';
  };
  btn.addEventListener('click', async () => {
    const u = undos.get(project);
    if (!u) return;
    clearUndo(project);
    const r = await ask('restore', project, u.token);
    if (!r.ok) setUndo(project, u.token, u.name);   // not restored: the way back stays
    after(r.ok ? '' : textOf(r.error));
  });
  undoSubs.add(draw);
  draw();
  return { el, dispose: () => { undoSubs.delete(draw); } };
}
// Escape dismisses the undo row; the panel is then not put away by the same key.
const escUndo = (project: string) => (e: KeyboardEvent) => { if (e.key === 'Escape' && undos.has(project)) { e.preventDefault(); clearUndo(project); } };

const LETTER: Record<string, string> = { M: 'M', A: 'A', D: 'D', R: 'R', '?': '?' };
const letter = (c: string) => h('b', { class: `gv-st s${c === '?' ? 'q' : c}`, 'aria-label': c }, LETTER[c] ?? c);
const draft = unsent('commit');   // the message not yet committed, by space

// ---- the Changes drawer
export function gitDrawer(sp: Space, io: GitIo): GitPiece {
  const project = sp.id, look = !!io.look, ro = look || far(sp);   // the space's id: the app runs git in that space's folder (a project's repo, or one of its worktrees); ro: no Keep or Undo
  const branch = h('span', { class: 'gv-br' }), chip = h('span', { class: 'gv-chip', hidden: '' });
  const msg = h('textarea', { class: 'gv-msg', 'data-k': 'gv-msg', rows: '2', 'aria-label': 'Message', placeholder: 'Message' });
  const go = h('button', { class: 'k-btn go gv-go', 'data-k': 'gv-go', hidden: '' });
  const err = h('div', { class: 'gv-err', hidden: '' }), list = h('div', { class: 'gv-list' });
  const undo = undoRow(project, (e) => { showErr(e); void refresh(w.hub); });
  const tr = trashBox(project);   // the work of deleted spaces (trash-view.ts)
  const el = h('div', { class: 'gv' }, h('div', { class: 'gv-top' }, branch, chip), ...(look ? [] : [msg, go]), err, list, ...(ro ? [] : [undo.el, tr.el]));
  msg.value = draft.get(project) ?? '';
  let working = false, shown: GitStatus | null = null, drawn = '';

  const showErr = (t: string) => { err.hidden = !t; err.textContent = t; };
  const fit = () => msg.setAttribute('rows', String(Math.min(6, Math.max(2, msg.value.split('\n').length))));
  const plan = () => (shown ? primary(shown, msg.value, ro) : null);
  function button() {
    const p = plan();
    go.hidden = !p;
    if (p) { go.textContent = p.label; go.toggleAttribute('disabled', !p.on || working); go.setAttribute('data-act', p.act); }
  }
  async function act(run: () => Promise<Res>) {
    if (working) return;
    working = true; button();
    const r = await run();
    working = false;
    showErr(r.ok && r.data?.ok !== false ? '' : textOf(r.ok ? r.data?.out : r.error));
    await refresh(w.hub);
    button();
  }
  async function primaryGo() {
    const p = plan();
    if (!p || !p.on || working) return;
    if (p.act === 'commit') {
      const text = msg.value.trim();
      await act(async () => { const r = await ask('commit', project, text); if (r.ok) { msg.value = ''; draft.delete(project); fit(); } return r; });
    } else await act(() => ask('push', project));
  }
  go.addEventListener('click', () => { void primaryGo(); });
  msg.addEventListener('input', () => { draft.set(project, msg.value); fit(); button(); });
  msg.addEventListener('keydown', (e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); if (plan()?.act === 'commit') void primaryGo(); } });   // commits, never pushes
  el.addEventListener('keydown', escUndo(project));

  const row = (f: string, side: 'staged' | 'unstaged', c: string) => {
    const dir = dirName(f);
    const name = h('button', { class: 'gv-name', 'data-k': `gr-${side}-${f}`, 'data-file': f, 'data-side': side, title: f }, letter(c), h('span', { class: 'gv-p' }, dir ? `${dir}/` : ''), baseName(f));
    name.addEventListener('click', () => io.open(f));
    dragFile(name, sp, f);   // into a chat
    const mk = (key: string, label: string, text: string, run: () => Promise<Res | string>) => {
      const b = h('button', { class: 'cb-i sm gv-act', 'data-k': `${key}-${side}-${f}`, 'data-gv': key, 'aria-label': `${label} ${baseName(f)}`, title: label }, text);
      b.addEventListener('click', async () => {
        const r = await run();
        if (typeof r === 'string') showErr(r); else showErr(r.ok ? '' : textOf(r.error));
        await refresh(w.hub);
        if (undos.has(project)) undo.el.querySelector<HTMLElement>('.gv-restore')?.focus({ preventScroll: true });   // so Escape reaches the row
      });
      return b;
    };
    const acts = ro ? [] : side === 'staged' ? [mk('unstage', 'Unstage', '−', () => ask('unstage', project, f))]
      : [mk('keep', 'Keep', '✓ Keep', () => ask('stage', project, f)), mk('undo', 'Undo', '✗ Undo', () => discard(project, f))];
    return h('div', { class: 'gv-row' }, name, h('span', { class: 'gv-acts' }, ...acts));
  }
  function draw() {
    const st = shown, had = el.contains(document.activeElement) ? (document.activeElement as HTMLElement).dataset.k : '';
    branch.textContent = st ? `⎇ ${st.branch}` : '';
    const parts = st ? [st.ahead ? `↑${st.ahead}` : '', st.behind ? `↓${st.behind}` : '', st.behindMain ? `${st.behindMain} behind` : ''].filter(Boolean) : [];
    chip.hidden = !parts.length;
    chip.textContent = parts.join(' '); chip.title = st?.behindMain ? `Commits of main that are not in it: ${st.behindMain}` : '';
    const kids: Node[] = [];
    if (st) {
      const staged = st.files.filter((f) => f.staged), loose = st.files.filter((f) => f.unstaged);
      if (staged.length) kids.push(h('h4', { class: 'gv-cap' }, 'STAGED'), ...staged.map((f) => row(f.path, 'staged', f.staged)));
      if (loose.length) kids.push(h('h4', { class: 'gv-cap' }, 'CHANGES'), ...loose.map((f) => row(f.path, 'unstaged', f.unstaged)));
    }
    list.replaceChildren(...kids);
    button();
    if (had) byKey(el, had)?.focus({ preventScroll: true });
  }
  const w = watch(sp, el, (changed, hub) => {
    shown = hub.status;
    if (hub.err && !hub.status) showErr(hub.err);
    const sig = JSON.stringify(shown);
    if (changed || sig !== drawn) { drawn = sig; draw(); }
    if (!ro) void tr.load();
  });
  shown = w.hub.status;
  draw();
  if (!ro) void ask('fetch', project).then(() => refresh(w.hub));   // the ↓ count comes from the remote: one fetch when the drawer opens
  return { el, dispose() { w.stop(); undo.dispose(); } };
}

// ---- the diff pane of one file
interface DHunk { id: string; header: string; lines: { k: ' ' | '+' | '-'; t: string }[]; plus: number; minus: number }
const hunksOf = (r: Res): DHunk[] => (r.ok && r.data && Array.isArray(r.data.hunks) ? r.data.hunks as DHunk[] : []);

export function gitDiff(sp: Space, file: string, look = false): GitPiece {
  const project = sp.id, away = far(sp), ro = look || away;   // the space's id: the app runs git in that space's folder (a project's repo, or one of its worktrees)
  const err = h('div', { class: 'gv-err', hidden: '' }), body = h('div', { class: 'gv-hunks' });
  const undo = undoRow(project, (e) => { showErr(e); void load(); void refresh(w.hub); });
  const el = h('div', { class: 'diff gv-diff' }, err, body, ...(ro ? [] : [undo.el]));
  let seq = 0, drawn = '';
  const showErr = (t: string) => { err.hidden = !t; err.textContent = t; };
  el.addEventListener('keydown', escUndo(project));

  function hunk(x: DHunk, staged: boolean): HTMLElement {
    const run = async (key: string, f: () => Promise<Res | string>) => {
      const r = await f();
      showErr(typeof r === 'string' ? r : r.ok ? '' : textOf(r.error));
      await Promise.all([load(), refresh(w.hub)]);
      if (key === 'undo' && undos.has(project)) undo.el.querySelector<HTMLElement>('.gv-restore')?.focus({ preventScroll: true });
    };
    const mk = (key: string, label: string, text: string, alt: boolean, f: () => Promise<Res | string>) => {
      const b = h('button', { class: alt ? 'k-btn sm' : 'k-btn go sm', 'data-k': `${key}-${x.id}`, 'data-gv': key, 'data-hunk': key, 'aria-label': label, title: label }, text);
      b.addEventListener('click', () => { void run(key, f); });
      return b;
    };
    const acts = ro ? [] : staged ? [mk('unstage', 'Unstage', '−', true, () => ask('unstage', project, file, x.id))]
      : [mk('keep', 'Keep', '✓ Keep', false, () => ask('stage', project, file, x.id)), mk('undo', 'Undo', '✗ Undo', true, () => discard(project, file, x.id))];
    return h('div', { class: 'hunk gv-hunk', 'data-hunk-id': x.id },
      h('div', { class: 'hh' }, h('span', {}, x.header), h('span', { class: 'grow' }), h('span', { class: 'good' }, `+${x.plus}`), h('span', { class: 'bad' }, `-${x.minus}`), ...acts), hunkLines(x));
  }
  async function load() {
    const n = ++seq;
    const [a, b] = await Promise.all([ask('diff', project, file, false), away ? Promise.resolve<Res>({ ok: true, data: { hunks: [] } }) : ask('diff', project, file, true)]);
    if (n !== seq) return;
    const loose = hunksOf(a), staged = hunksOf(b), sig = JSON.stringify([loose, staged]);
    if (!a.ok && !b.ok) showErr(textOf(a.error)); else if (a.ok && a.data?.whole === false && !loose.length) showErr('Too large to show');
    if (sig === drawn) return;
    drawn = sig;
    const top = el.scrollTop, had = el.contains(document.activeElement) ? (document.activeElement as HTMLElement).dataset.k : '';
    body.replaceChildren(
      ...(loose.length ? [h('h4', { class: 'gv-cap' }, 'CHANGES'), ...loose.map((x) => hunk(x, false))] : []),
      ...(staged.length ? [h('h4', { class: 'gv-cap' }, 'STAGED'), ...staged.map((x) => hunk(x, true))] : []));
    el.scrollTop = top;
    if (had) byKey(el, had)?.focus({ preventScroll: true });
  }
  const w = watch(sp, el, () => { void load(); });
  void load();
  return { el, dispose() { seq++; w.stop(); undo.dispose(); } };
}

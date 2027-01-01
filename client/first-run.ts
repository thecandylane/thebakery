// The guide of the first run on the desk: it asks the desk how things stand (/live/first, desk/first-run.ts), draws that (first-view.ts) and does what is pressed. Where it is, the desk keeps:
// closed or crashed, it goes on there. What happens to the task comes from the engine alone; there is no clock and no film here.
// What it wants of the desk page it says as an event, 'first-go' (desktop.ts): show a space with its chat, open a window.
import { h } from './el.ts';
import { dock, mainOf, screen, setBar, type Act, type First, type Program, type Trouble } from './first-view.ts';
import { STEPS, type Step } from './first-words.ts';
import { hunkLines } from './hunk-lines.ts';
import { post } from './live-bridge.ts';
import { defaults } from './settings.ts';

type Got = Partial<First> & { show: boolean; engine?: 'up' | 'starting' | 'missing' | 'fetching'; mine?: boolean; dialog?: boolean; space?: string; chat?: string; diff?: string; end?: First['end']; usage?: boolean | null; what?: string };
let on: { stop(): void } | null = null;
const tell = (detail: Record<string, string>): boolean => !document.dispatchEvent(new CustomEvent('first-go', { detail, cancelable: true }));   // yes: the desk page heard it. As the page starts there is none yet
const nap = (ms: number) => new Promise((r) => setTimeout(r, ms));

// One file's part of a diff, as the desk draws a change everywhere.
export function diffView(diff: string): HTMLElement {
  const box = h('div', { class: 'diff gv-diff', tabindex: '0', role: 'group' });
  for (const f of diff.split(/^diff --git /m).slice(1)) {
    const lines = f.split('\n'), name = /^\+\+\+ (?:b\/)?(.*)$/m.exec(f)?.[1], was = /^--- (?:a\/)?(.*)$/m.exec(f)?.[1];
    box.append(h('h4', { class: 'gv-cap' }, (name && name !== '/dev/null' ? name : was) || lines[0]!.split(' b/').at(-1)!));
    for (const part of f.split(/^(?=@@ )/m).slice(1)) {
      const [header = '', ...rest] = part.replace(/\n$/, '').split('\n');
      box.append(h('div', { class: 'hunk gv-hunk' }, hunkLines({ header, lines: rest.filter((l) => /^[ +-]/.test(l)).map((l) => ({ k: l[0] as ' ' | '+' | '-', t: l.slice(1) })) })));
    }
  }
  return box;
}

// Opens it with what the desk said. The promise is kept once the engine is up, or the guide is closed: then the desk may start behind it.
export function open(first: Got): Promise<void> {
  on?.stop();
  if (!document.querySelector('[data-first]')) document.head.append(Object.assign(h('link', { rel: 'stylesheet', 'data-first': '' }), { href: 'first.css' }));
  let up!: () => void; const ready = new Promise<void>((r) => { up = r; });
  const s: First & { dialog: boolean; space: string; chat: string; diff: string; engine: string } = { step: 'hello', ai: '', work: 'practice', address: '', tasks: [], task: '', own: '', usage: false, dialog: true, space: '', chat: '', diff: '', engine: 'up' };
  const back = h('div', { class: 'f-back' }), ring = h('div', { class: 'f-ring', hidden: '' }); let small: HTMLElement | null = null;
  let gone = false, drawn = '', stepWas = '', shown = '', retry: (() => void) | null = null, term: { dispose(): void } | null = null, slow = 0;
  const live = () => s.step === 'task' && !!s.chat && !s.end;

  const take = (d: Got) => {
    if (d.show === false) { stop(); return; }   // it holds projects after all, or the guide was closed in another window
    const { show: _s, engine, usage, trouble, mine, ...rest } = d, began = engine === 'up' && s.engine !== 'up' && rest.step === 'ai';
    if (rest.step === 'ai' && s.ai) delete rest.ai;   // marked here, and not taken yet
    Object.assign(s, { of: undefined, live: undefined, changes: s.changes, diff: '' }, rest, { usage: usage === true });
    s.engine = engine ?? 'up'; if (!s.tasks.some((t) => t.id === s.task) && s.task !== 'own') s.task = s.tasks[0]?.id ?? 'own';
    if (engine === 'up') { slow = 0; up(); if (s.busy === 'start') s.busy = ''; if (began) void programs(); if (s.trouble && ['engine', 'start'].includes(s.trouble.what)) s.trouble = null; }
    else if (s.step !== 'hello' || slow) {   // Hello needs no engine
      if (engine === 'fetching') slow = Date.now(); else slow ||= Date.now();   // while it is fetched nothing is slow
      s.trouble = trouble ?? (Date.now() - slow > 45000 ? { what: 'start', text: 'Paseo does not answer.', ...(mine ? { go: 'again', label: 'Try again' } : { go: 'paseo', label: 'Open Paseo' }) } : null); s.busy = s.trouble ? '' : 'start';
    }
  };
  const get = async () => { try { const r = await fetch('/live/first'); if (r.ok) take(await r.json()); } catch { /* the desk's server is away: the next look tells */ } };
  // One call of the desk: what went wrong comes back as a sentence with one way on.
  const call = async (op: string, more: Record<string, unknown> = {}): Promise<{ ok: boolean; data?: any }> => {
    const r = await post('first', { op, ...more }) as { ok: boolean; data?: any; trouble?: Trouble; error?: unknown };
    if (!r.ok) { s.trouble = r.trouble ?? { what: 'other', text: String(r.error ?? 'That did not work.'), go: 'again', label: 'Try again' }; retry = () => { void run(op, more); }; }
    return r;
  };
  const run = async (op: string, more: Record<string, unknown> = {}, busy = op) => {
    if (s.busy) return; s.busy = busy; s.trouble = null; draw();
    const r = await call(op, more); s.busy = ''; if (r.ok) await get(); draw(); return r;
  };
  const programs = async () => {
    const r = await post('first', { op: 'programs' }); if (!r.ok || gone) return; s.programs = r.data as Program[];
    if (!s.programs.some((p) => p.id === s.ai) && s.ai !== 'key') s.ai = (s.programs.find((p) => p.state === 'in' || p.state === 'key') ?? s.programs.find((p) => p.state !== 'missing') ?? s.programs[0])?.id ?? 'key';
    draw();
  };
  const unsign = () => { s.signing = ''; term?.dispose(); term = null; };
  const sign = async () => {   // in a terminal of the owner's own, where they see what is typed: the Bakery reads nothing of it
    const id = s.ai, r = await call('login', { ai: id }); if (!r.ok) { retry = () => { void sign(); }; draw(); return; }
    s.trouble = null; s.signing = id; draw();
    const { mountTermPanel, ipcBackend, closeTerms } = await import('./term-panel.ts'), box = back.querySelector<HTMLElement>('.f-term'); if (!box || s.signing !== id) return;
    const mine = ipcBackend(), backend = { ...mine, open: (t: string, o: object) => mine.open(t, { ...o, own: true } as Parameters<typeof mine.open>[1]) };
    const off = backend.onExit((t) => { if (t.includes('first')) void done(); });
    const panel = mountTermPanel(box, { key: 'first', backend, cwd: '~', name: 'Sign in', run: `${r.data.run}; exit` });
    term = { dispose: () => { off(); panel.dispose(); closeTerms('first', backend); } }; panel.focus();
    const done = async () => { if (s.signing !== id) return; await programs(); const now = s.programs?.find((p) => p.id === id)?.state; unsign(); if (now === 'out') { s.trouble = { what: 'sign', text: 'The sign-in stopped before it was done.', go: 'sign', label: 'Try again' }; } draw(); };
    while (!gone && s.signing === id) { await nap(2500); if (s.signing !== id) return; const q = await post('first', { op: 'programs' }); if (q.ok && (q.data as Program[]).find((p) => p.id === id)?.state === 'in') { s.programs = q.data as Program[]; unsign(); draw(); } }
  };
  const go = async (step: Step) => { s.step = step; s.trouble = null; s.busy = ''; unsign(); draw(); await call('step', { step }); await get(); draw(); if (step === 'ai') void programs(); };
  const close = async (then?: Record<string, string>) => { await post('first', { op: 'close' }); stop(); if (then) tell(then); };

  const act: Act = (what, v = '') => {
    if (what.startsWith('page:')) { window.open(what.slice(5), '_blank', 'noopener'); if (s.trouble) s.trouble = { ...s.trouble, go: 'again', label: 'Try again' }; draw(); return; }
    switch (what) {
      case 'next': void go('ai'); break;
      case 'back': void go(STEPS[Math.max(0, STEPS.indexOf(s.step) - 1)]!); break;
      case 'later': if (s.step === 'hello') void close(); else void go(s.step === 'ai' ? 'work' : s.step === 'work' && s.project && s.ai && s.ai !== 'key' ? 'task' : 'done'); break;
      case 'close': void close(); break;
      case 'again': { const f = retry; s.trouble = null; retry = null; if (s.engine !== 'up') { slow = Date.now(); void get().then(draw); } else if (f && s.step !== 'work') f(); else draw(); break; }
      case 'paseo': slow = Date.now(); s.trouble = null; s.busy = 'start'; draw(); void post('paseo', {}); break;
      case 'engine': void run('engine'); break;
      case 'pick-ai': s.ai = v; s.trouble = null; unsign(); draw(); break;
      case 'use': void run('use', { ai: s.ai }); break;
      case 'sign': void sign(); break;
      case 'unsign': unsign(); draw(); break;
      case 'get': void call('page', { ai: s.ai }).then((r) => { if (r.ok) window.open(r.data.page, '_blank', 'noopener'); }); break;
      case 'keys': void run('keys').then((r) => { if (r?.ok) { s.aside = true; draw(); tell({ go: 'window', id: 'keys' }); } }); break;
      case 'aside': s.aside = false; tell({ go: 'shut', id: 'keys' }); s.ai = ''; void programs(); draw(); break;
      case 'pick-work': s.work = v; s.trouble = null; draw(); break;
      case 'address': s.address = v; main(); break;
      case 'work': void run('work', { kind: s.work, url: s.address, path: s.address }, s.work); break;
      case 'getgit': void post('first', { op: 'getgit' }); if (s.trouble) s.trouble = { ...s.trouble, go: 'again', label: 'Try again' }; draw(); break;
      case 'gitstart': void run('gitstart', {}, s.work); break;
      case 'pick-task': s.task = v; s.trouble = null; draw(); break;
      case 'own': s.own = v; main(); break;
      case 'task': { const t = s.tasks.find((x) => x.id === s.task); void run('task', t ? { text: t.text, title: t.title } : { text: s.own, title: '' }); break; }
      case 'show': shown = ''; showChat(); break;
      case 'keep': case 'drop': case 'looked': case 'other': void run(what); break;
      case 'usage': s.usage = v === 'yes'; void call('usage', { yes: s.usage }); draw(); break;
      case 'door': void close({ go: 'door', id: v }); break;
    }
  };
  const main = () => { const m = mainOf(s), b = back.querySelector<HTMLButtonElement>('[data-main]'); if (b) b.disabled = !!m.off; };   // while somebody types only the button changes, and the field keeps its place
  function draw(): void {
    if (gone) return;
    const as = live() ? 'dock' : s.aside ? 'aside' : s.step, sig = JSON.stringify([as, { ...s, of: s.of !== undefined }, slow > 0]), bar = back.querySelector<HTMLElement>('.k-bar'); if (bar && s.of !== undefined) setBar(bar, s.of); if (sig === drawn) return; drawn = sig;   // the bar grows in its place, and nothing is read out again
    const focus = (document.activeElement as HTMLElement | null)?.dataset?.k, had = back.contains(document.activeElement) || !!small?.contains(document.activeElement), field = document.activeElement as HTMLTextAreaElement | null, at = had && typeof field?.selectionStart === 'number' ? field.selectionStart : -1;
    const box = as === 'dock' || as === 'aside';
    for (const x of document.querySelectorAll<HTMLElement>('body > main, body > footer')) x.inert = !box;
    if (box) {
      back.remove(); const next = dock(s, act, s.diff ? diffView(s.diff) : undefined); if (small) small.replaceWith(next); else document.body.append(next); small = next; if (!ring.isConnected) document.body.append(ring);
      showChat();
    } else {
      small?.remove(); small = null; ring.remove(); if (!back.isConnected) document.body.append(back);
      const held = s.signing ? back.querySelector('.f-term') : null; back.replaceChildren(screen(s, act)); if (held?.childElementCount) back.querySelector('.f-term')?.replaceWith(held);   // the terminal goes on
    }
    const now = box ? small! : back, same = focus ? [...now.querySelectorAll<HTMLElement>('[data-k]')].find((x) => x.dataset.k === focus) : null;
    if (as !== stepWas && !box) now.querySelector<HTMLElement>('#f-title')?.focus({ preventScroll: true });   // a new screen is read from its title
    else if (had) { (same ?? now.querySelector<HTMLElement>('.k-btn.main:not(:disabled), .k-btn'))?.focus({ preventScroll: true }); if (same && at >= 0) (same as HTMLTextAreaElement).setSelectionRange?.(at, at); }
    stepWas = as; point();
  }
  const showChat = () => { if (live() && !s.aside && shown !== s.chat && tell({ go: 'space', id: s.space, chat: s.chat })) shown = s.chat; };
  // The frame around what matters now: the question while it asks, else the chat.
  function point(): void {
    const pane = small && !s.aside && s.chat ? document.querySelector<HTMLElement>(`.apane[data-thread="${CSS.escape(s.chat)}"]`) : null, at = s.live === 'asks' ? pane?.querySelector<HTMLElement>('.acard') ?? pane : pane, r = at?.getBoundingClientRect();
    ring.hidden = !r?.width || s.live === 'look'; if (r?.width) Object.assign(ring.style, { left: `${r.left - 4}px`, top: `${r.top - 4}px`, width: `${r.width + 8}px`, height: `${r.height + 8}px` });
  }
  const keys = (e: KeyboardEvent) => {
    if (small || !back.isConnected || (e.target as HTMLElement | null)?.closest?.('.f-term')) return;
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); void close(); return; }
    if (e.key !== 'Tab') return;
    const all = [...back.querySelectorAll<HTMLElement>('button:not(:disabled), input, textarea')].filter((x) => x.tabIndex >= 0), a = document.activeElement;
    if (!all.length) return; const out = !back.contains(a) || a?.id === 'f-title';
    if (e.shiftKey ? a === all[0] || out : a === all.at(-1) || !back.contains(a)) { e.preventDefault(); (e.shiftKey ? all.at(-1) : all[0])!.focus(); }
  };
  const seen = () => { if (!document.hidden && s.step === 'ai' && !s.signing && !s.busy) void programs(); };   // back from the maker's page
  const beat = setInterval(() => { showChat(); point(); }, 250), look = setInterval(() => { if (!document.hidden && !s.busy && (live() || s.engine !== 'up') || s.busy === 'start') void get().then(() => { draw(); }); }, 1500);
  function stop(): void {
    if (gone) return; gone = true; on = null; clearInterval(beat); clearInterval(look); unsign(); back.remove(); small?.remove(); ring.remove(); up();
    document.removeEventListener('keydown', keys, true); window.removeEventListener('focus', seen);
    for (const x of document.querySelectorAll<HTMLElement>('body > main, body > footer')) x.inert = false;
  }
  document.addEventListener('keydown', keys, true); window.addEventListener('focus', seen);
  on = { stop }; take(first); draw(); if (s.step !== 'hello' && s.engine === 'up') void programs();
  document.documentElement.dataset.text ??= defaults().text;   // the desk sets it from the settings when it comes
  if (s.engine !== 'up') { let here = false, sea: (() => void) | null = null; void ready.then(() => { here = true; sea?.(); }); void import('./first-sea.ts').then((m) => { if (!here) sea = m.firstSea(); }).catch(() => { /* the guide stands without it */ }); }
  return ready;
}
// From ⌘K and from the Baker. It goes on where it was; one that was finished starts anew.
export async function reopen(): Promise<{ ok: boolean; text: string }> {
  const r = await post('first', { op: 'open' }); if (!r.ok) return { ok: false, text: 'The guide did not open' };
  const d = await fetch('/live/first').then((x) => x.json()) as Got; void open(d); return { ok: true, text: 'First steps' };
}

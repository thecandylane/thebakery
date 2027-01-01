// The owner's job search on the page: Due, Board and List, and one job large beside them, every field of it edited where it stands. The Jobs window is all of it; a phone shows Due and one job (small), as a script of its own.
// The desk keeps the records (desk/jobs.ts). A change names what it saw: when another hand was there first, both texts are shown and the owner picks. All words are text and never markup; a link is https and opens with noreferrer.
import { el } from './el-on.ts';
import type { Child } from './el-on.ts';
import { clock, dayTime, dueGroups, dueOf, finds, LABEL, PAPERS, REASONS, safeUrl, STATES, stateName } from './jobs-core.ts';
import type { Book, Day, Due, Job, Paper, State } from './jobs-core.ts';
import { pill, toggleBar } from './kit.ts';
import { large, size } from './media.ts';
import { closeMenus, openMenu } from './menu.ts';
import type { Menu, Part } from './menu.ts';
import { ago } from './units.ts';

const CSS = `
.jb { --tx: var(--ink2); --qt: #4B5563; --ln: rgba(0, 0, 0, .10); --hv: rgba(0, 0, 0, .045); --sel: rgba(11, 87, 208, .10); --ac: #0B57D0; --on: #fff; --bg: #fff; --bad: #B3261E; --ui: var(--k-ui);
  position: relative; display: flex; flex-direction: column; height: 100%; min-height: 0; font: 400 14px/20px var(--ui); font-variant-ligatures: none; color: var(--tx); background: var(--bg) }
html[data-win="glass"] .jb { --qt: #B4C0D4; --ln: rgba(255, 255, 255, .10); --hv: rgba(255, 255, 255, .06); --sel: rgba(140, 200, 255, .16); --ac: #8CC8FF; --on: #06142E; --bg: rgba(10, 14, 32, .88); --bad: #FF9C94; color-scheme: dark }
.jb [hidden] { display: none !important }
.jb b, .jb .t > :first-child { font-weight: 600 }
.jb :is(.open, .m, .jb-more, th button, .lk, summary):focus-visible { outline: 2px solid var(--ac); outline-offset: 1px; box-shadow: none }
.jb-bar { flex: none; display: flex; flex-wrap: wrap; align-items: center; gap: 8px 10px; padding: 12px 20px 10px }
.jb-bar .k-find { flex: 0 1 230px; min-width: 110px; margin-left: auto }
/* what was done, with the way back */
.jb-say { position: absolute; z-index: 5; left: 50%; bottom: 18px; transform: translateX(-50%); max-width: calc(100% - 32px); display: flex; align-items: center; gap: 10px; padding: 7px 8px 7px 14px; color: #fff; background: #20263A; border-radius: 9px; box-shadow: 0 6px 24px rgba(0, 0, 0, .35); white-space: nowrap }
.jb-say:empty { display: none } .jb-say .w { min-width: 0; padding-right: 6px; overflow: hidden; text-overflow: ellipsis }
.jb-say.bad { color: #FFB4AE }
.jb-two { flex: 1; min-height: 0; display: flex }
.jb :is(.jb-main, .jb-one) { scrollbar-width: thin; scrollbar-color: var(--ln) transparent }
.jb-main { flex: 1; min-width: 0; min-height: 0; overflow: auto; padding: 0 10px 20px }
.jb-none { margin: 0; padding: 22px 10px; color: var(--qt) }
.jb-g { display: flex; align-items: center; gap: 8px; padding: 20px 10px 6px; font-weight: 600; font-size: 13px; color: var(--qt) } .jb-main > .jb-g:first-child { padding-top: 10px }
.jb-g.over { color: var(--bad) } .jb-g .k-btn { margin-left: auto }
.jb-fold { width: 100%; font: 600 13px/20px var(--ui); text-align: left; background: none; border: 0; cursor: pointer } .jb-fold:hover { color: var(--tx) }
.jb-r { display: flex; align-items: center; gap: 8px; min-height: 54px; padding: 0 10px; border-radius: 9px }
.jb .open { font: inherit; color: inherit; text-align: left; background: none; border: 0; border-radius: 7px; cursor: pointer }
.jb-r > .open { flex: 1; min-width: 0; display: flex; align-items: center; gap: 16px; padding: 7px 0 }
.jb-r:hover, .jb-tb tbody tr:hover td { background: var(--hv) }
.jb-r.on, .jb-tb tbody tr.on td { background: var(--sel) }
.jb-r .wh { flex: none; width: 126px; font-size: 13px; font-variant-numeric: tabular-nums; color: var(--qt) } .jb-r .wh.over { color: var(--bad) }
.jb-r .t { flex: 1; min-width: 0; display: grid }
.jb-r .t > * { overflow: hidden; text-overflow: ellipsis; white-space: nowrap }
.jb .co { font-size: 13px; color: var(--qt) }
.jb-st { flex: none; display: inline-flex; align-items: center; gap: 7px; white-space: nowrap } .jb-r .jb-st { width: 86px }
.jb-st b { font-weight: 400; font-size: 13px } .jb-dot { flex: none; width: 8px; height: 8px; border-radius: 50%; background: #8A94A6 }
.jb-dot.preparing { background: #D9932F } .jb-dot.ready { background: #26B3C6 } .jb-dot.applied { background: #5B8DFF } .jb-dot.interview { background: #B673F0 } .jb-dot.offer { background: #35B76B } .jb-dot.closed { background: none; box-shadow: inset 0 0 0 2px #8A94A6 }
.jb-q { flex: none; justify-self: start; padding: 1px 8px; font-weight: 600; font-size: 13px; color: #1A1A00; background: #FFE45C; border-radius: 6px }
/* the board: a column for each state, side by side while there is room */
.jb-bd { display: flex; gap: 8px; height: 100%; min-width: 100%; width: max-content }
.jb-col { flex: 1 1 148px; width: 148px; min-width: 148px; display: flex; flex-direction: column; min-height: 0; background: var(--hv); border-radius: 9px }
.jb-col.to { outline: 2px solid var(--ac); outline-offset: -2px }
.jb-col h2 { flex: none; display: flex; align-items: center; gap: 7px; margin: 0; padding: 9px 10px; font: 600 13px/20px var(--ui) }
.jb-col h2 span { margin-left: auto; color: var(--qt) }
.jb-col .l { flex: 1; min-height: 0; overflow: auto; scrollbar-width: thin; display: flex; flex-direction: column; gap: 6px; padding: 0 6px 6px }
.jb-c { position: relative; flex: none; display: flex; background: var(--bg); border-radius: 7px } .jb-c.on { outline: 2px solid var(--ac) }
.jb-c .open { flex: 1; min-width: 0; display: grid; gap: 1px; padding: 7px 9px 8px }
.jb-c .open .ti { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; overflow: hidden; padding-right: 14px; overflow-wrap: anywhere; font-weight: 600 }
.jb-c .open .co { overflow: hidden; text-overflow: ellipsis; white-space: nowrap }
.jb-c .du { font-size: 13px; color: var(--qt) } .jb-c .du.over { color: var(--bad) }
.jb-c .jb-q { margin-top: 3px }
.jb-c .m { position: absolute; top: 2px; right: 2px; width: 24px; height: 24px; padding: 0; color: var(--qt); background: none; border: 0; border-radius: 6px; cursor: pointer } .jb-c .m:hover { background: var(--hv) }
.jb-c.drag { opacity: .45 }
.jb-more { flex: none; padding: 8px 10px; font: 600 13px/20px var(--ui); color: var(--ac); text-align: left; background: none; border: 0; border-radius: 7px; cursor: pointer }
/* the list */
.jb-tb { width: 100%; border-collapse: collapse; table-layout: fixed }
.jb-tb th { position: sticky; top: 0; z-index: 1; padding: 0; background: var(--bg); text-align: left } html[data-win="glass"] .jb-tb th { background: #0A0E20 }
.jb-tb th button { width: 100%; padding: 8px 10px; font: 600 13px/20px var(--ui); color: var(--qt); text-align: left; background: none; border: 0; border-radius: 7px; cursor: pointer; white-space: nowrap } .jb-tb th[aria-sort] button { color: var(--tx) }
.jb-tb td { height: 40px; padding: 0 10px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap } .jb-tb td:first-child { border-radius: 9px 0 0 9px } .jb-tb td:last-child { border-radius: 0 9px 9px 0 }
.jb-tb td .open { display: block; width: 100%; padding: 6px 0; font-weight: 600; overflow: hidden; text-overflow: ellipsis } .jb-tb td .open:focus-visible { outline-offset: -2px }
.jb-tb .c-company { width: 26% } .jb-tb .c-state { width: 120px } .jb-tb .c-due { width: 156px; font-size: 13px; font-variant-numeric: tabular-nums; color: var(--qt) }
.jb.has .jb-tb .c-due { display: none } .jb.has .jb-tb td.c-state { border-radius: 0 9px 9px 0 }
/* one job */
.jb-one { flex: none; width: min(500px, 50%); min-height: 0; overflow: auto; padding: 4px 24px 40px; border-left: 1px solid var(--ln) }
.jb-hd { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; margin-bottom: 10px } .jb-hd .sp { flex: 1 }
.jb-ask { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin: 0 0 12px; padding: 9px 9px 9px 14px; color: #1A1A00; background: #FFE45C; border-radius: 9px }
.jb-ask .x { flex: 1 1 140px; font-weight: 600 }
.jb-f { display: grid; grid-template-columns: 1fr 1fr; gap: 12px } .jb-f > * { min-width: 0 } .jb-f > .w { grid-column: 1 / -1 }
.jb-f + .jb-f { margin-top: 12px } .jb-f.step { margin: 12px 0 16px; padding: 12px 14px 14px; background: var(--hv); border-radius: 11px }
.jb-fd { display: grid; align-content: start; gap: 3px }
.jb-fd > .n { display: flex; align-items: baseline; gap: 8px; font-size: 13px; color: var(--qt) } .jb-fd .n .s { margin-left: auto } .jb-fd .n .s.bad { color: var(--bad) }
.jb-in { box-sizing: border-box; width: 100%; min-width: 0; min-height: 32px; padding: 6px 10px; font: inherit; color: var(--tx); background: var(--hv); border: 0; border-radius: 7px }
.jb-in::placeholder { color: var(--qt); opacity: 1 }
.jb-in:hover { box-shadow: inset 0 0 0 1px var(--ln) } .jb-in:focus { outline: 0; box-shadow: inset 0 0 0 2px var(--ac) }
textarea.jb-in { display: block; min-height: 32px; max-height: 420px; resize: none; field-sizing: content; overflow-wrap: anywhere }
.jb-in.big { font-weight: 600; font-size: 20px; line-height: 26px } .jb-fd:has(> .big) > .n { position: absolute; opacity: 0; pointer-events: none } .jb-fd:has(> .big) > .n:has(.s:not(:empty)) { position: static; opacity: 1 }
.jb-in.big:not(:focus) { background: transparent } .jb-in.big { margin: 0 -10px; width: calc(100% + 20px) }
.jb-dy { display: flex; flex-wrap: wrap; gap: 6px } .jb-dy .d { flex: 1 1 126px; width: 126px } .jb-dy .h { flex: 0 1 66px; width: 66px } .jb-dy .z { flex: 2 1 150px; width: 150px }
.jb-cf { display: grid; gap: 8px; padding: 10px 12px; border-radius: 9px; box-shadow: inset 0 0 0 1px var(--bad) } .jb-cf p { margin: 0; max-height: 120px; overflow: auto; white-space: pre-wrap; overflow-wrap: anywhere } .jb-cf div { display: flex; gap: 8px }
.jb-h { margin: 20px 0 6px; font-weight: 600; font-size: 13px; color: var(--qt) } summary.jb-h { margin: 6px 0; padding: 4px 0; border-radius: 7px; cursor: pointer } .jb-folds { margin-top: 18px; padding-top: 8px; border-top: 1px solid var(--ln) }
.jb-pp { display: flex; align-items: center; gap: 10px; min-height: 38px } .jb-pp .x { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap }
.jb :is(.jb-pp, .jb-us) .lk { max-width: 100%; padding: 2px 0; font: inherit; color: var(--tx); text-align: left; overflow: hidden; text-overflow: ellipsis; background: none; border: 0; cursor: pointer } .jb .lk:hover { text-decoration: underline }
.jb-us { display: grid; justify-items: start }
.jb.file .jb-two { outline: 2px dashed var(--ac); outline-offset: -6px }
.jb-ab { margin: 0; white-space: pre-wrap; overflow-wrap: anywhere }
.jb-hs { margin: 0 0 10px; padding: 0; list-style: none; display: grid; gap: 8px }
.jb-hs li { display: grid; grid-template-columns: 126px 1fr; gap: 0 10px } .jb-hs .v { grid-column: 2; max-height: 62px; overflow: auto; white-space: pre-wrap; overflow-wrap: anywhere; font-size: 13px; color: var(--qt) } .jb-hs .t { font-size: 13px; color: var(--qt); font-variant-numeric: tabular-nums }
@container jobs (max-width: 759px) { .jb.has .jb-main, .jb.has .jb-bar, .jb-shut { display: none } .jb-one { width: 100%; padding-top: 14px; border-left: 0 } .jb-bar .k-find { order: 1; flex: 1 1 100%; margin-left: 0 } .jb-bar .k-seg { margin-right: auto } .jb-tb .c-company { width: 23% } .jb-tb .c-state { width: 106px } .jb-tb .c-due { width: 142px } }
@container jobs (max-width: 519px) { .jb-bar { padding: 10px 12px 8px } .jb-tb .c-due { display: none } .jb-tb .c-state { width: 104px } .jb-r .wh { width: 84px } .jb-r > .open { gap: 10px } .jb-r .jb-st { width: auto } .jb-r .jb-st b { display: none } .jb-col { width: 200px; min-width: 200px } .jb-one { padding-inline: 14px } }
@container jobs (min-width: 760px) { .jb-back { display: none } }
.jb-wrap { container: jobs / inline-size; height: 100%; min-height: 0 }
/* under a finger: 44 px, no text under 16 px in a field (a phone zooms in on less) */
.jb.small { font-size: 16px; line-height: 21px; background: transparent }
.jb.small :is(.k-btn, .cb-i, .k-sel) { min-height: 44px; min-width: 44px; justify-content: center }
.jb.small .jb-r { min-height: 60px } .jb.small .jb-r > .open { min-height: 44px } .jb.small .jb-fold { min-height: 44px }
.jb.small .jb-bar .k-find { flex: 1 1 100%; height: 44px } .jb.small.has .jb-bar { display: none }
.jb.small .jb-in { min-height: 44px; font-size: 16px } .jb.small .jb-in.big { font-size: 20px } .jb.small .jb-dy .z { flex-basis: 100% }
.jb.small .jb-pp { min-height: 52px } .jb.small summary.jb-h { min-height: 44px; line-height: 36px }
.jb.small .jb-hs li { grid-template-columns: 1fr } .jb.small .jb-hs .v { grid-column: 1; max-height: none }
`;
const dot = (s: State) => el('i', { class: `jb-dot ${s}` });
const DRAG = 'application/x-bakery-job', NONE = {}, FEW = 60;   // cards a column draws before More
const b = (cls: string, text: Child, run: (e: Event) => void, more: Record<string, string | boolean | null> = {}) => el('button', { type: 'button', class: cls, onclick: run, ...more }, text);
const same = (x: unknown, y: unknown) => x !== NONE && y !== NONE && JSON.stringify(x ?? null) === JSON.stringify(y ?? null);
const nameOf = (j: Pick<Job, 'title' | 'company'>): string => j.title || j.company || 'No name';
type Said = { ok: boolean; data?: any; error?: string; now?: unknown };
type View = 'due' | 'board' | 'list' | 'papers';
type Kind = Paper['kind'];
export interface JobsPage { el: HTMLElement; read(): Promise<void>; open(id: string): void; dispose(): void }

export function jobsPage(o: { small?: boolean; opened?: (id: string) => void } = {}): JobsPage {
  if (!document.querySelector('#jobs-css')) document.head.append(el('style', { id: 'jobs-css' }, CSS));
  let book: Book | null = null, view: View = 'due', at = '', q = '', filter = 'open', sort = 'due', down = false, wrong = '', dragging = false, stale = false, gone = false, cardAt = '', rowAt = '', tops = new Map<string, [number, number]>();
  const more = new Set<string>();
  const KEY = 'bakery.jobs.v1'; if (!o.small) try { const s = JSON.parse(localStorage.getItem(KEY) ?? '{}'); if (typeof s.sort === 'string') sort = s.sort; down = s.down === true; } catch { /* as it comes */ }
  const keepLook = () => { try { localStorage.setItem(KEY, JSON.stringify({ sort, down })); } catch { /* not kept */ } };
  const jobs = () => book?.jobs ?? [], job = (id: string) => jobs().find((j) => j.id === id);

  // ---- the desk
  const post = async (body: object, last = false): Promise<Said> => { try { return await (await fetch('/live/job', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), keepalive: last })).json(); } catch { return { ok: false, error: 'Not saved' }; } };
  let reading: Promise<void> | null = null, again = false;
  const once = async () => {
    try {
      const r = await fetch(`/live/jobs${book ? `?v=${book.v}` : ''}`); if (r.status === 204) { if (wrong) { wrong = ''; draw(); } return; }
      const d = await r.json(); if (!Array.isArray(d?.jobs)) throw new Error(typeof d?.error === 'string' ? d.error : 'No answer');
      book = d; wrong = d.error ?? ''; draw(); if (at) await one?.read();
    } catch (e) { const w = e instanceof Error && !(e instanceof TypeError) && !(e instanceof SyntaxError) ? e.message : 'No answer'; if (w !== wrong) { wrong = w; draw(); } }
  };
  // One question at a time; one that is asked meanwhile is asked after it, so what a press changed is always seen.
  const read = (): Promise<void> => { if (reading) { again = true; return reading; } return reading = (async () => { do { again = false; await once(); } while (again && !gone); })().finally(() => { reading = null; }); };

  // ---- the line that says what was done, with the way back
  const say = el('div', { class: 'jb-say', role: 'status' }); let quiet: ReturnType<typeof setTimeout> | undefined;
  const tell = (text: string, undo?: () => Promise<Said>, bad = false) => {
    clearTimeout(quiet); say.className = `jb-say${bad ? ' bad' : ''}`;
    say.replaceChildren(el('span', { class: 'w' }, text), ...(undo ? [b('k-btn ghost sm', 'Undo', () => { tell('Undoing'); void undo().then((r) => { tell(r.ok ? 'Undone' : r.error ?? 'Not undone', undefined, !r.ok); void read(); }); })] : []));
    quiet = setTimeout(() => say.replaceChildren(), undo ? 15000 : 5000);
  };
  const did = async (body: object, text: string, undo?: () => Promise<Said>): Promise<Said> => { const r = await post(body); tell(r.ok ? text : r.error ?? 'Not saved', r.ok ? undo : undefined, !r.ok); await read(); return r; };

  const move = async (j: Job, state: State, reason = '') => {
    if (state === j.state && reason === j.reason) return;
    await one?.flush();
    await did({ op: 'set', id: j.id, set: { state, reason }, was: { state: j.state } }, `${nameOf(j)}: ${stateName(state)}`, () => post({ op: 'set', id: j.id, set: { state: j.state, reason: j.reason }, was: { state } }));
  };
  const answer = (list: Job[], yes: boolean) => did({ op: 'answer', list: list.map((j) => ({ id: j.id, asked: j.ask!.at })), yes }, yes ? `${list.length} changed` : 'Left as it was');
  // The states of a job as a menu; Closed asks why. The same one stands on a card, on the open job and where a card is dropped on Closed.
  const reasons = (j: Job): Part[] => [{ head: 'Closed because' }, ...REASONS.map((r) => ({ id: r, label: r, on: j.state === 'closed' && j.reason === r, run: () => { void move(j, 'closed', r); } }))];
  const states = (from: HTMLElement, j: Job, where?: { x: number; y: number }) => {
    let menu: Menu | null = null;
    menu = openMenu(from, 'State', STATES.map(([id, name]) => ({ id, label: name, on: j.state === id, icon: el('i', { class: `jb-dot ${id}`, style: 'display:block' }), more: id === 'closed', run: () => { if (id === 'closed') { menu?.set(reasons(j)); return false; } void move(j, id); return undefined; } })), undefined, where);
  };

  // ---- parts
  const chip = (s: State) => el('span', { class: 'jb-st' }, dot(s), el('b', null, stateName(s)));
  const over = (d: Due | null) => !!d && d.at < Date.now();
  const proposed = (j: Job) => (j.ask ? el('span', { class: 'jb-q', title: `Proposed by ${j.ask.by}` }, `${stateName(j.ask.state)}?`) : null);
  const opener = (j: Job, kids: Child, more_: Record<string, string> = {}) => b('open', kids, () => open(j.id), { 'data-k': `j-${j.id}`, 'aria-current': j.id === at ? 'true' : null, ...more_ });
  const two = (j: Job) => el('span', { class: 't' }, el('span', null, nameOf(j)), el('span', { class: 'co' }, j.title ? j.company : ''));

  // ---- Due: what is proposed, what is late and what this week brings. Later and No date are folded, with their number.
  const FOLDED = ['Later', 'No date'];
  function due(list: Job[]): Child[] {
    const asks = list.filter((j) => j.ask), groups = dueGroups(list, Date.now());
    return [
      asks.length > 0 && [el('div', { class: 'jb-g' }, `Proposed ${asks.length}`, asks.length > 1 && b('k-btn warn', 'Yes to all', () => { void answer(asks, true); }, { 'data-k': 'yes-all' })),
        asks.map((j) => el('div', { class: `jb-r${j.id === at ? ' on' : ''}` }, opener(j, [el('span', { class: 'wh' }, proposed(j)), two(j)]), b('k-btn warn', 'Yes', () => { void answer([j], true); }, { 'aria-label': `Yes, ${nameOf(j)}: ${stateName(j.ask!.state)}` }), b('k-btn ghost sm', 'No', () => { void answer([j], false); }, { 'aria-label': `No, ${nameOf(j)}` })))],
      groups.every((g) => FOLDED.includes(g.name)) && !asks.length && groups.length > 0 && !q && el('p', { class: 'jb-none' }, 'Nothing due this week'),
      groups.map((g) => { const folds = FOLDED.includes(g.name) && !q, shut_ = folds && !more.has(g.name); return [folds ? b('jb-g jb-fold', `${shut_ ? '▸' : '▾'} ${g.name} ${g.list.length}`, () => { if (!more.delete(g.name)) more.add(g.name); draw(); }, { 'data-k': `g-${g.name}`, 'aria-expanded': shut_ ? 'false' : 'true' }) : el('div', { class: `jb-g${g.name === 'Overdue' ? ' over' : ''}` }, `${g.name} ${g.list.length}`), !shut_ && g.list.map(({ job: j, due: d }) => el('div', { class: `jb-r${j.id === at ? ' on' : ''}` },
        opener(j, [el('span', { class: `wh${over(d) ? ' over' : ''}` }, d ? dayTime(d.at) : ''), el('span', { class: 't' }, el('span', null, d?.what === 'next' || !d ? j.next || nameOf(j) : nameOf(j)), el('span', { class: 'co' }, [d?.what === 'deadline' ? 'Deadline' : j.next && nameOf(j), j.title && j.company].filter(Boolean).join(' · '))), chip(j.state)])))]; }),
      !asks.length && !groups.length && el('p', { class: 'jb-none' }, q ? 'Nothing found' : 'Nothing due'),
    ];
  }

  // ---- Board. A card is dragged with the pointer; on the keyboard the arrows go from card to card, Enter opens one and M opens its states.
  function board(list: Job[]): Child[] {
    const cols = STATES.map(([s]) => list.filter((j) => j.state === s).sort((x, y) => (dueOf(x)?.at ?? Infinity) - (dueOf(y)?.at ?? Infinity) || y.score - x.score || y.at - x.at)), shown = cols.map((l, i) => (more.has(STATES[i]![0]) ? l : l.slice(0, FEW)));
    if (!shown.flat().some((j) => j.id === cardAt)) cardAt = shown.flat()[0]?.id ?? '';
    return [el('div', { class: 'jb-bd' }, STATES.map(([s, name], i) => {
      const col = el('section', { class: 'jb-col', 'aria-label': name }, el('h2', null, dot(s), name, el('span', null, String(cols[i]!.length))),
        el('div', { class: 'l', 'data-scroll': s }, shown[i]!.map((j) => card(j)), cols[i]!.length > shown[i]!.length && b('jb-more', `${cols[i]!.length - shown[i]!.length} more`, () => { more.add(s); draw(); })));
      col.addEventListener('dragover', (e) => { if (e.dataTransfer?.types.includes(DRAG)) { e.preventDefault(); col.classList.add('to'); } });
      col.addEventListener('dragleave', (e) => { if (!col.contains(e.relatedTarget as Node | null)) col.classList.remove('to'); });
      col.addEventListener('drop', (e) => {
        col.classList.remove('to'); const j = job(e.dataTransfer?.getData(DRAG) ?? ''); if (!j) return; e.preventDefault(); if (j.state === s) return;
        if (s === 'closed') openMenu(col, 'Closed because', reasons(j), undefined, { x: e.clientX, y: e.clientY }); else void move(j, s);
      });
      return col;
    }))];
  }
  function card(j: Job): HTMLElement {
    const d = dueOf(j), c = el('article', { class: `jb-c${j.id === at ? ' on' : ''}`, draggable: 'true' },
      opener(j, [el('span', { class: 'ti' }, nameOf(j)), j.title && el('span', { class: 'co' }, j.company), d && el('span', { class: `du${over(d) ? ' over' : ''}` }, dayTime(d.at)), j.state === 'closed' && j.reason && el('span', { class: 'du' }, j.reason), proposed(j)], { tabindex: j.id === cardAt ? '0' : '-1', 'aria-keyshortcuts': 'M', 'aria-label': [nameOf(j), j.company, stateName(j.state), d && dayTime(d.at)].filter(Boolean).join(', ') }),
      b('m', '⋯', (e) => states(e.currentTarget as HTMLElement, j), { 'aria-label': `State of ${nameOf(j)}`, title: 'Move (M)', tabindex: '-1' }));
    c.addEventListener('dragstart', (e) => { closeMenus(); dragging = true; c.classList.add('drag'); e.dataTransfer?.setData(DRAG, j.id); if (e.dataTransfer) e.dataTransfer.effectAllowed = 'move'; });
    c.addEventListener('dragend', () => { dragging = false; c.classList.remove('drag'); if (stale) draw(); });
    c.addEventListener('contextmenu', (e) => { e.preventDefault(); const k = e.button !== 2; states(c.querySelector<HTMLElement>('.open')!, j, k ? undefined : { x: e.clientX, y: e.clientY }); });
    return c;
  }

  // ---- List
  const COLS: [string, string, (j: Job) => string | number][] = [['title', 'Role', (j) => nameOf(j).toLowerCase()], ['company', 'Company', (j) => j.company.toLowerCase()], ['state', 'State', (j) => STATES.findIndex(([s]) => s === j.state)], ['due', 'Due', (j) => dueOf(j)?.at ?? Infinity]];
  function table(list: Job[]): Child[] {
    const by = COLS.find(([k]) => k === sort) ?? COLS[3]!, l = list.filter((j) => (filter === 'open' ? j.state !== 'closed' : filter === 'all' || j.state === filter)).sort((x, y) => { const p = by[2](x), r = by[2](y); return (p < r ? -1 : p > r ? 1 : y.score - x.score) * (down ? -1 : 1); }), shown = more.has('list') ? l : l.slice(0, 200);
    if (!l.length) return [el('p', { class: 'jb-none' }, q ? 'Nothing found' : 'No jobs')];
    return [el('table', { class: 'jb-tb' }, el('thead', null, el('tr', null, COLS.map(([k, name]) => el('th', { class: `c-${k}`, 'aria-sort': k === sort ? (down ? 'descending' : 'ascending') : null }, b('', `${name}${k === sort ? (down ? ' ▾' : ' ▴') : ''}`, () => { if (sort === k) down = !down; else { sort = k; down = false; } keepLook(); draw(); }, { 'data-k': `s-${k}` }))))),
      el('tbody', null, shown.map((j) => { const d = dueOf(j); return el('tr', { class: j.id === at ? 'on' : '' }, el('td', { class: 'c-title' }, opener(j, nameOf(j))), el('td', { class: 'c-company co' }, j.company), el('td', { class: 'c-state' }, chip(j.state)), el('td', { class: 'c-due' }, d ? el('span', { style: over(d) ? 'color:var(--bad)' : null }, dayTime(d.at)) : '')); }))),
    l.length > shown.length && b('jb-more', `${l.length - shown.length} more`, () => { more.add('list'); draw(); })];
  }

  // ---- Resumes, letters and other papers. A PDF is a copy the desk keeps; a new version is a new paper, so a job keeps the one it was sent with.
  const paper = (id: string) => book?.papers.find((p) => p.id === id), kindName = (k: Kind) => PAPERS.find(([id]) => id === k)?.[1] ?? 'Other', users = (id: string) => jobs().filter((j) => j.papers.includes(id)), named = (n: number, one_: string, more_: string) => `${n} ${n === 1 ? one_ : more_}`;
  const show = (p: Paper) => large(`/live/media?paper=${encodeURIComponent(p.id)}`, `${p.name}.pdf`, 'pdf');
  function papers(): Child[] {
    const l = (book?.papers ?? []).filter((p) => !q || `${p.name} ${p.for}`.toLowerCase().includes(q.toLowerCase()));
    if (!l.length) return [el('p', { class: 'jb-none' }, q ? 'Nothing found' : 'No papers yet. Drop a PDF here')];
    return PAPERS.map(([k, name]) => { const of = l.filter((p) => p.kind === k); return of.length > 0 && [el('div', { class: 'jb-g' }, `${name} ${of.length}`), of.map((p) => el('div', { class: `jb-r${at === `p ${p.id}` ? ' on' : ''}` },
      b('open', [el('span', { class: 't' }, el('span', null, p.name), el('span', { class: 'co' }, p.for || ' ')), el('span', { class: 'co' }, named(users(p.id).length, 'job', 'jobs'))], () => open(`p ${p.id}`), { 'data-k': `p-${p.id}` }), p.file ? b('k-btn ghost', 'Open PDF', () => show(p), { 'aria-label': `Open PDF of ${p.name}` }) : null))]; });
  }
  // The file goes up as its own bytes and becomes a paper; with a job, that job uses it.
  const send = async (files: File[], kind: Kind, to: { job?: string; id?: string }) => {
    let last = '', n = 0;
    for (const f of files) {
      if (!/\.pdf$/i.test(f.name)) { tell(`${f.name}: not a PDF`, undefined, true); continue; }
      tell(`Adding ${f.name}`); let up: Said; try { up = await (await fetch(`/live/upload?${new URLSearchParams({ name: f.name, type: 'application/pdf' })}`, { method: 'POST', headers: { 'Content-Type': 'application/octet-stream' }, body: f })).json(); } catch { up = { ok: false, error: 'No answer' }; }
      const r = up.ok ? await post({ op: 'paper', upload: up.data.id, ...(to.id ? { id: to.id, set: {} } : { set: { kind }, ...(to.job ? { job: to.job } : {}) }) }) : up;
      if (r.ok) { last = r.data.id; n++; } else tell(`${f.name}: ${r.error ?? 'not saved'}`, undefined, true);
    }
    if (n) tell(`${n} added`); await read(); if (last && !to.job && !to.id) open(`p ${last}`, true);
  };
  const choose = (kind: Kind, to: { job?: string; id?: string }) => { const i = el('input', { type: 'file', accept: 'application/pdf,.pdf' }); i.multiple = !to.id; i.addEventListener('change', () => { void send([...(i.files ?? [])], kind, to); }); i.click(); };
  const linked = async (kind: Kind, job_?: string) => { const r = await post({ op: 'paper', set: { kind, name: `New ${kindName(kind).toLowerCase()}` }, ...(job_ ? { job: job_ } : {}) }); if (!r.ok) { tell(r.error ?? 'Not saved', undefined, true); return; } await read(); open(`p ${r.data.id}`, true); };
  // What can be added: a PDF from the disk or only a link, of each kind; for a job also what is there already.
  const kinds = (from: HTMLElement, j?: Job) => {
    const there = j ? (book?.papers ?? []).filter((p) => !j.papers.includes(p.id)) : [];
    openMenu(from, 'Add', [...(j ? PAPERS.flatMap(([k, name]): Part[] => { const l = there.filter((p) => p.kind === k); return l.length ? [{ head: name }, ...l.map((p) => ({ id: p.id, label: p.name, run: () => { void did({ op: 'use', id: j.id, paper: p.id, on: true }, `${p.name} added`, () => post({ op: 'use', id: j.id, paper: p.id, on: false })); } }))] : []; }) : []),
      { head: 'New PDF' }, ...PAPERS.map(([k, name]) => ({ id: `pdf-${k}`, label: name, run: () => choose(k, j ? { job: j.id } : {}) })), { head: 'Only a link' }, ...PAPERS.map(([k, name]) => ({ id: `link-${k}`, label: name, run: () => { void linked(k, j?.id); } }))], there.length > 8 ? 'Search' : undefined);
  };

  // ---- the bar and the page
  const seg = toggleBar('View', 'v-', [['due', 'Due'], ['list', 'List'], ['board', 'Board'], ['papers', 'Resumes']] as const, view, (v) => { view = v; draw(); main.scrollTop = 0; });
  const find = el('input', { class: 'k-find', type: 'search', placeholder: 'Search', 'aria-label': 'Search jobs', spellcheck: 'false', oninput: () => { q = find.value.trim(); draw(); } });
  const only = pill('jb-only', 'Show', (v) => { filter = v; draw(); });
  const plus = b('k-btn go', 'Add', () => { if (view === 'papers') kinds(plus); else form(); }, { 'data-k': 'add' });
  // The projects whose chats may work with all this. None may until it is turned on here.
  type May = { path: string; name: string; on: boolean };
  const chats = b('cb-i', '⋯', () => { let menu: Menu | null = null; menu = openMenu(chats, 'More', [{ id: 'chats', label: 'Chats', more: true, run: () => { may(menu); return false; } }]); }, { 'data-k': 'more', 'aria-haspopup': 'menu', 'aria-label': 'More', title: 'More' });
  const may = (menu: Menu | null) => {
    menu?.set([{ id: 'wait', label: 'Loading', off: true }]);
    const rows = (l: May[]): Part[] => [{ head: 'Chats may use Jobs in' }, ...l.map((p) => ({ id: p.path, label: p.name, on: p.on, run: () => { void post({ op: 'allow', project: p.path, on: !p.on }).then((r) => { if (r.ok) p.on = !p.on; else tell(r.error ?? 'Not saved', undefined, true); menu?.set(rows(l)); [...(menu?.el.querySelectorAll<HTMLElement>('.k-mi') ?? [])].find((x) => x.dataset.value === p.path)?.focus({ preventScroll: true }); void read(); }); return false; } }))];
    void fetch('/live/jobs?projects').then((r) => r.json()).then((l) => { if (!Array.isArray(l)) throw new Error('no list'); menu?.set(rows(l)); }).catch(() => menu?.set([{ id: 'none', label: 'No answer', off: true }]));
  };
  const main = el('div', { class: 'jb-main', 'data-scroll': 'main' }), side = el('aside', { class: 'jb-one', 'aria-label': 'Job', hidden: true }), root = el('div', { class: `jb${o.small ? ' small' : ''}` }, el('div', { class: 'jb-bar' }, !o.small && seg.el, find, only.el, !o.small && plus, !o.small && chats), el('div', { class: 'jb-two' }, main, side), say), wrap = el('div', { class: 'jb-wrap' }, root);
  side.hidden = true;
  // A PDF dropped on the window goes to the open job, else to the papers.
  const onto = (): { job?: string } | null => (job(at) ? { job: at } : view === 'papers' ? {} : null), isFile = (e: DragEvent) => !!e.dataTransfer?.types.includes('Files');
  root.addEventListener('dragover', (e) => { if (!isFile(e)) return; e.preventDefault(); const ok = !!onto(); e.dataTransfer!.dropEffect = ok ? 'copy' : 'none'; root.classList.toggle('file', ok); });
  root.addEventListener('dragleave', (e) => { if (!root.contains(e.relatedTarget as Node | null)) root.classList.remove('file'); });
  root.addEventListener('drop', (e) => {
    if (!isFile(e)) return; e.preventDefault(); root.classList.remove('file'); const to = onto(), files = [...(e.dataTransfer?.files ?? [])]; if (!to || !files.length) return;
    openMenu(root, 'Kind', [{ head: files.length === 1 ? files[0]!.name : `${files.length} files` }, ...PAPERS.map(([k, name]) => ({ id: k, label: name, run: () => { void send(files, k, to); } }))], undefined, { x: e.clientX, y: e.clientY });
  });
  main.addEventListener('keydown', (e) => {
    const c = (e.target as HTMLElement).closest('.jb-c'); if (!c || e.metaKey || e.ctrlKey || e.altKey) return;
    const cols = [...main.querySelectorAll('.jb-col')].map((x) => [...x.querySelectorAll<HTMLElement>('.jb-c > .open')]), i = cols.findIndex((l) => l.some((x) => c.contains(x))), n = cols[i]!.findIndex((x) => c.contains(x));
    if (e.key === 'm' || e.key === 'M') { e.preventDefault(); const j = job(c.querySelector<HTMLElement>('.open')!.dataset.k!.slice(2)); if (j) states(c.querySelector<HTMLElement>('.open')!, j); return; }
    const step = e.key === 'ArrowDown' ? cols[i]![n + 1] : e.key === 'ArrowUp' ? cols[i]![n - 1] : e.key === 'ArrowRight' ? cols.slice(i + 1).find((l) => l.length) : e.key === 'ArrowLeft' ? cols.slice(0, i).findLast((l) => l.length) : undefined, to = Array.isArray(step) ? step[Math.min(n, step.length - 1)] : step;
    if (!/^Arrow/.test(e.key)) return; e.preventDefault(); if (!to) return;
    main.querySelector('.jb-c > .open[tabindex="0"]')?.setAttribute('tabindex', '-1'); to.setAttribute('tabindex', '0'); cardAt = to.dataset.k!.slice(2); to.focus({ preventScroll: true }); to.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  });
  const rows = () => (view === 'board' ? [] : [...main.querySelectorAll<HTMLElement>('.open')]);
  const goTo = (r: HTMLElement | undefined) => { if (!r) return; for (const x of rows()) x.setAttribute('tabindex', x === r ? '0' : '-1'); rowAt = r.dataset.k!; r.focus({ preventScroll: true }); r.scrollIntoView({ block: 'nearest' }); };
  const keys = (e: KeyboardEvent) => {
    if (o.small || e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || document.querySelector('.k-menu, .mv')) return;
    const t = e.target === document ? document.body : e.target as HTMLElement, types = t.matches('input, textarea, select');
    if (e.key === 'Escape') { if (at) { e.preventDefault(); shut(); goTo(rows().find((x) => x.dataset.k === rowAt)); } else if (t === find) { find.value = q = ''; draw(); goTo(rows()[0]); } return; }
    if (e.key === '/' && !types) { e.preventDefault(); find.focus({ preventScroll: true }); find.select(); return; }
    if (!/^Arrow(Up|Down)$/.test(e.key) || (types && t !== find) || t.closest('[role=radiogroup], .jb-one')) return;
    const l = rows(), i = l.indexOf(t); if (!l.length) return; e.preventDefault();
    if (e.key === 'ArrowUp' && i === 0) find.focus({ preventScroll: true }); else goTo(i < 0 ? (t === find && e.key === 'ArrowUp' ? undefined : l.find((x) => x.dataset.k === rowAt && t !== find) ?? l[0]) : l[i + (e.key === 'ArrowDown' ? 1 : -1)]);
  };
  document.addEventListener('keydown', keys);
  function draw() {
    if (dragging) { stale = true; return; } stale = false;
    const had = document.activeElement as HTMLElement | null, key = had && main.contains(had) ? had.dataset.k : undefined;
    if (main.offsetWidth) tops = new Map([main, ...main.querySelectorAll<HTMLElement>('[data-scroll]')].map((x) => [x.dataset.scroll!, [x.scrollLeft, x.scrollTop]]));   // behind an open job it has no place to tell
    root.classList.toggle('has', !!at); side.hidden = !at; only.el.hidden = view !== 'list' || !!o.small;
    only.set([['open', `Open ${jobs().filter((j) => j.state !== 'closed').length}`], ...STATES.map(([s, name]) => [s, `${name} ${jobs().filter((j) => j.state === s).length}`] as const), ['all', `All ${jobs().length}`]], filter);
    seg.set(view);
    const list = q ? jobs().filter((j) => finds(j, q)) : jobs();
    main.style.overflowY = view === 'board' ? 'hidden' : 'auto';
    main.replaceChildren(...[wrong && el('p', { class: 'jb-none', role: 'alert', style: 'color:var(--bad)' }, wrong), !book ? !wrong && el('p', { class: 'jb-none' }, 'Loading') : view === 'due' ? due(list) : view === 'board' ? board(list) : view === 'papers' ? papers() : table(list)].flat(6).filter((x): x is HTMLElement => x instanceof Node));
    { const l = rows(), on = l.find((x) => x.dataset.k === (at ? `j-${at}` : rowAt)) ?? l[0]; if (at && on?.dataset.k === `j-${at}`) rowAt = on.dataset.k; if (!o.small) for (const x of l) x.setAttribute('tabindex', x === on ? '0' : '-1'); }
    for (const x of [main, ...main.querySelectorAll<HTMLElement>('[data-scroll]')]) { const t = tops.get(x.dataset.scroll!); if (t) [x.scrollLeft, x.scrollTop] = t; }
    if (key) [...main.querySelectorAll<HTMLElement>('[data-k]')].find((x) => x.dataset.k === key)?.focus({ preventScroll: true });
  }

  // ---- one job
  interface One { id: string; read(): Promise<void>; flush(last?: boolean): Promise<void> }
  let one: One | null = null;
  function open(id: string, stay = false) { if (id === at && one) { if (!o.small && !stay) shut(); return; } void one?.flush(); at = id; one = !id ? null : id.startsWith('p ') ? sheet(id.slice(2)) : detail(id); draw(); side.scrollTop = 0; if (id) o.opened?.(id); }
  function shut() { const was = at; void one?.flush(); at = ''; one = null; side.replaceChildren(); draw(); [...main.querySelectorAll<HTMLElement>('[data-k]')].find((x) => x.dataset.k === (was.startsWith('p ') ? `p-${was.slice(2)}` : `j-${was}`))?.focus({ preventScroll: true }); }

  function form() {
    void one?.flush(); at = ' new'; one = null;
    const f = Object.fromEntries((['url', 'title', 'company'] as const).map((k) => [k, el('input', { class: 'jb-in', 'aria-label': LABEL[k], placeholder: k === 'url' ? 'https://' : null })])) as Record<'url' | 'title' | 'company', HTMLInputElement>, bad = el('span', { role: 'alert', style: 'color:var(--bad)' });
    const ok = el('button', { class: 'k-btn go', type: 'submit' }, 'Add');
    side.replaceChildren(el('div', { class: 'jb-hd' }, el('b', null, 'New job'), el('span', { class: 'sp' }), b('k-btn ghost', 'Close', shut)), el('form', { class: 'jb-f', onsubmit: (e) => {
      e.preventDefault(); if (ok.disabled) return; ok.disabled = true;
      void post({ op: 'add', list: [Object.fromEntries(Object.entries(f).map(([k, x]) => [k, x.value.trim()]))] }).then(async (r) => {
        ok.disabled = false; const a = r.data?.[0]; if (!r.ok || !a || a.error) { bad.textContent = r.ok ? String(a?.error ?? 'Not saved').replace(/^\d+: /, '') : r.error ?? 'Not saved'; return; }
        await read(); at = ''; open(a.id); if (a.there) tell('It is there already');
      });
    } }, (['url', 'title', 'company'] as const).map((k) => el('label', { class: 'jb-fd w' }, el('span', { class: 'n' }, LABEL[k]), f[k])), el('div', { class: 'jb-hd w' }, ok, bad)));
    draw(); f.url.focus({ preventScroll: true });
  }

  interface Field { el: HTMLElement; sync(j: Job | Paper): void; save(last?: boolean): Promise<void> }
  function fieldsOf(put: (key: string, to: unknown, base: unknown, last: boolean) => Promise<Said>) {
    // A field is one value of the record. What the owner typed and is not saved yet is never taken away by what comes from the desk.
    const field = (key: string, name: string, wide: boolean, body: HTMLElement, get: () => unknown, set: (v: any) => void, foot?: HTMLElement): Field => {
      const s = el('span', { class: 's', role: 'status' }), quarrel = el('div', { class: 'jb-cf', hidden: true }), box = el('div', { class: `jb-fd${wide ? ' w' : ''}`, 'data-f': key }, el('span', { class: 'n' }, name, s), body, quarrel, foot); quarrel.hidden = true;
      let base: unknown = null, sent: unknown = NONE, busy: Promise<void> | null = null, late: ReturnType<typeof setTimeout> | undefined, fight = false, known = false;
      const mark = (t: string, bad = false) => { s.textContent = t; s.classList.toggle('bad', bad); };
      const now = (): unknown => { const v = get(); return typeof v === 'string' ? v.trim() : v; };
      const dirty = () => { try { const v = now(); return !same(v, base) && !same(v, sent); } catch { return true; } };
      const ask = (by: string, theirs: unknown) => {
        fight = true; quarrel.hidden = false; mark('');
        quarrel.replaceChildren(el('span', null, by), el('p', null, typeof theirs === 'string' ? theirs || 'Empty' : theirs ? [(theirs as Day).date, (theirs as Day).time, (theirs as Day).zone].filter(Boolean).join(' ') : 'Empty'),
          el('div', null, b('k-btn sm', 'Keep mine', () => { base = theirs; fight = false; quarrel.hidden = true; void save(); }), b('k-btn ghost sm', 'Take theirs', () => { base = theirs; sent = NONE; set(theirs); fight = false; quarrel.hidden = true; mark(''); void read(); })));
      };
      const save = async (last = false): Promise<void> => {
        clearTimeout(late); if (busy) { await busy; } if (!known || fight || !dirty()) return;
        let to: unknown; try { to = now(); } catch (e) { mark((e as Error).message, true); return; }
        mark('Saving'); const run = put(key, to, base, last).then((r) => {
          if (r.ok) { base = r.data?.[key] ?? to; sent = to; if (!dirty()) { if (document.activeElement !== body && !body.contains(document.activeElement)) set(base); mark('Saved'); setTimeout(() => { if (s.textContent === 'Saved') mark(''); }, 2000); } } else if ('now' in r) ask(r.error ?? 'Changed', r.now); else mark(r.error ?? 'Not saved', true);
          return r.ok;
        }, () => { mark('Not saved', true); return false; });
        let good = false; busy = run.then((x) => { good = x; }); await busy; busy = null;
        if (good) { void read(); if (dirty()) void save(last); }
      };
      box.addEventListener('input', () => { clearTimeout(late); late = setTimeout(() => { let ok = true; try { now(); } catch { ok = false; } if (ok && key !== 'url' && key !== 'link') void save(); }, 900); });   // half a link or half a time says nothing yet
      box.addEventListener('change', () => { void save(); });
      return { el: box, save, sync(j) { const v = (j as any)[key]; if (!known) { known = true; base = v; set(v); return; } if (busy || fight || same(v, base)) return; if (dirty()) return; base = v; sent = NONE; set(v); } };   // typed and not saved: the save itself finds the other hand
    };
    const text = (key: string, wide = false, big = false): Field => { const i = el('input', { class: `jb-in${big ? ' big' : ''}`, 'aria-label': LABEL[key]!, spellcheck: 'false' }); return field(key, LABEL[key]!, wide, i, () => i.value, (v) => { i.value = v; }); };
    const area = (key: string): Field => { const i = el('textarea', { class: 'jb-in', 'aria-label': LABEL[key]!, rows: 2 }); return field(key, LABEL[key]!, true, i, () => i.value, (v) => { i.value = v; }); };
    const link = (key = 'url'): Field => { const i = el('input', { class: 'jb-in', 'aria-label': LABEL[key]!, spellcheck: 'false', placeholder: 'https://', inputmode: 'url' }); return field(key, LABEL[key]!, true, i, () => { const t = i.value.trim(); if (t && !safeUrl(t)) throw new Error('Starts with https://'); return t && safeUrl(t); }, (v) => { i.value = v; }); };
    return { field, text, area, link };
  }

  function detail(id: string): One {
    const { field, text, area, link } = fieldsOf((key, to, base, last) => post({ op: 'set', id, set: { [key]: to }, was: { [key]: base } }, last)); let full: Job | null = null; const fields: Field[] = [];
    const day = (key: 'deadline' | 'nextDay', zoned: boolean): Field => {
      const d = el('input', { class: 'jb-in d', type: 'date', 'aria-label': `${LABEL[key]}: date` }), h = el('input', { class: 'jb-in h', 'aria-label': `${LABEL[key]}: time`, placeholder: '17:00', inputmode: 'numeric', maxlength: 5 }), z = el('input', { class: 'jb-in z', 'aria-label': `${LABEL[key]}: time zone`, placeholder: book?.zone ?? 'Zone', list: 'jb-zones', spellcheck: 'false' }), here = el('span', { class: 'co' });
      let zone = '';
      if (zoned && !document.querySelector('#jb-zones')) document.body.append(el('datalist', { id: 'jb-zones' }, Intl.supportedValuesOf('timeZone').map((x) => el('option', { value: x }))));
      const f = field(key, LABEL[key]!, true, el('div', { class: 'jb-dy' }, d, h, zoned && z), () => {
        const t = clock(h.value), at_ = zoned ? z.value.trim() : zone; if (t === null) throw new Error('Time like 17:00'); if (!d.value) { if (t) throw new Error('Date?'); return null; }
        if (at_) try { new Intl.DateTimeFormat('en', { timeZone: at_ }); } catch { throw new Error('Unknown zone'); }
        return { date: d.value, time: t, zone: at_ } satisfies Day;
      }, (v: Day | null) => { d.value = v?.date ?? ''; h.value = v?.time ?? ''; zone = v?.zone ?? ''; z.value = zone; }, zoned ? here : undefined);
      const sync = f.sync; f.sync = (j_) => { const j = j_ as Job; sync(j); here.textContent = zoned && j.deadline?.zone && j.deadlineAt ? `Here ${dayTime(j.deadlineAt)}` : ''; here.hidden = !here.textContent; };
      return f;
    };
    const part = (cls: string, ...l: Field[]) => { fields.push(...l); return el('div', { class: `jb-f${cls}` }, l.map((f) => f.el)); };
    const name = part('', text('title', true, true)), firm = part('', text('company'), text('place')), step = part(' step', text('next', true), day('nextDay', false), day('deadline', true)), words = part('', area('why'), area('watch'), area('contacts'), area('notes')), rest = part('', text('pay'), text('via'), link());
    const st = b('k-sel', '', () => { if (full) states(st, full); }, { 'data-k': 'state', 'aria-haspopup': 'menu' }), go = el('a', { class: 'k-btn ghost sm', target: '_blank', rel: 'noreferrer noopener', style: 'text-decoration:none' }, 'Open link ↗'), top = el('div'), about = el('div'), mine = el('div'), past = el('ol', { class: 'jb-hs' }), remove = () => { void one?.flush().then(() => post({ op: 'drop', id })).then((r) => { if (r.ok) shut(); tell(r.ok ? 'Removed' : r.error ?? 'Not removed', r.ok ? () => post({ op: 'back', id }) : undefined, !r.ok); void read(); }); }, rm = b('cb-i sm', '⋯', () => { openMenu(rm, 'More', [{ id: 'remove', label: 'Remove', run: remove }]); }, { 'data-k': 'job-more', 'aria-haspopup': 'menu', 'aria-label': 'More for this job', title: 'More' });
    side.replaceChildren(el('div', { class: 'jb-hd' }, !o.small && b('k-btn ghost sm jb-back', '‹ Back', shut), st, go, el('span', { class: 'sp' }), !o.small && rm, !o.small && b('k-btn ghost sm jb-shut', 'Close', shut)), top, name, step, firm, words, mine, el('div', { class: 'jb-folds' }, el('details', { 'data-k': 'rest' }, el('summary', { class: 'jb-h' }, 'Pay, source and link'), rest), about, el('details', null, el('summary', { class: 'jb-h' }, 'History'), past)));
    let told = '';
    const draws = (j: Job) => {
      full = j; for (const f of fields) f.sync(j);
      st.replaceChildren(chip(j.state), j.state === 'closed' && j.reason ? ` ${j.reason}` : '', el('span', { class: 'k-ar', 'aria-hidden': 'true' }, '▾')); st.setAttribute('aria-label', `State: ${stateName(j.state)}`);
      const u = safeUrl(j.url); go.hidden = !u; if (u) go.href = u; else go.removeAttribute('href');
      top.replaceChildren(...(j.ask ? [el('div', { class: 'jb-ask' }, el('span', { class: 'x' }, `${j.ask.by}: ${[stateName(j.ask.state), j.ask.reason].filter(Boolean).join(', ')}?`), b('k-btn go', 'Yes', () => { void answer([j], true); }), b('k-btn', 'No', () => { void answer([j], false); }))] : []));
      const key = mine.contains(document.activeElement) ? (document.activeElement as HTMLElement).dataset.k : '', plus_ = b('k-btn ghost sm', 'Add', () => { if (full) kinds(plus_, full); }, { 'data-k': 'paper-add', 'aria-haspopup': 'menu', 'aria-label': 'Add a paper' });
      mine.replaceChildren(el('div', { class: 'jb-hd', style: 'margin:18px 0 2px' }, el('span', { class: 'co', style: 'font-weight:600' }, 'Papers'), el('span', { class: 'sp' }), !o.small && plus_), ...j.papers.map(paper).filter((p) => !!p).map((p) => el('div', { class: 'jb-pp' }, el('span', { class: 'co' }, kindName(p.kind)), el('span', { class: 'x' }, o.small ? p.name : b('lk', p.name, () => open(`p ${p.id}`), { 'data-k': `pp-${p.id}` })), p.file && b('k-btn ghost sm', 'Open PDF', () => show(p), { 'aria-label': `Open PDF of ${p.name}` }), safeUrl(p.link) && el('a', { class: 'k-btn ghost sm', href: safeUrl(p.link), target: '_blank', rel: 'noreferrer noopener', style: 'text-decoration:none' }, 'Docs'),
        !o.small && b('k-btn ghost sm', '×', () => { void did({ op: 'use', id, paper: p.id, on: false }, `${p.name} taken off`, () => post({ op: 'use', id, paper: p.id, on: true })); }, { 'aria-label': `Take ${p.name} off this job` }))));
      if (key) [...mine.querySelectorAll<HTMLElement>('[data-k]')].find((x) => x.dataset.k === key)?.focus({ preventScroll: true });
      if (j.about !== told) { told = j.about; about.replaceChildren(...(j.about ? [el('details', null, el('summary', { class: 'jb-h' }, 'Job text'), el('p', { class: 'jb-ab' }, j.about))] : [])); }   // drawn anew only when it changed, so it stays open
      const short = (v: string) => (v.length > 300 ? `${v.slice(0, 300)}…` : v);
      past.replaceChildren(...[...(j.history ?? [])].reverse().map((w) => el('li', null, el('span', { class: 't', title: ago(w.at) }, dayTime(w.at)), el('span', null, `${w.by}: ${LABEL[w.what] ?? w.what}`), (w.from || w.to) && el('span', { class: 'v' }, [short(w.from) || 'Empty', short(w.to) || 'Empty'].join(' → ')))));
    };
    const me: One = {
      id,
      async read() { const r = await fetch(`/live/jobs?id=${encodeURIComponent(id)}`).then(async (x) => (x.ok ? await x.json() as Job : x.status === 404 ? 'gone' as const : null), () => null); if (one !== me) return; if (r === 'gone') { if (o.small) { one = null; history.back(); } else shut(); } else if (r?.id === id) draws(r); },
      async flush(last = false) { await Promise.all(fields.map((f) => f.save(last))); },
    };
    const first = job(id); if (first) draws(first);
    void Promise.resolve().then(() => me.read());
    return me;
  }

  // ---- one paper: what it is for, its PDF, its link, and the jobs that use it
  function sheet(id: string): One {
    const { text, link } = fieldsOf((key, to, base, last) => post({ op: 'paper', id, set: { [key]: to }, was: { [key]: base } }, last)), fields = [text('name', true, true), text('for', true), link('link')];
    const top = el('div', { class: 'jb-hd' }), used = el('div', { class: 'jb-us' });
    side.replaceChildren(top, el('div', { class: 'jb-f' }, fields.map((f) => f.el)), used);
    const draws = (p: Paper) => {
      for (const f of fields) f.sync(p); const key = top.contains(document.activeElement) ? (document.activeElement as HTMLElement).dataset.k : '', u = safeUrl(p.link), l = users(id);
      const kind = b('k-sel', [kindName(p.kind), el('span', { class: 'k-ar', 'aria-hidden': 'true' }, '▾')], () => { openMenu(kind, 'Kind', PAPERS.map(([k, name]) => ({ id: k, label: name, on: p.kind === k, run: () => { void did({ op: 'paper', id, set: { kind: k } }, name); } }))); }, { 'data-k': 'kind', 'aria-haspopup': 'menu' });
      const rm = b('k-btn ghost sm', 'Remove', () => { void me.flush().then(() => post({ op: 'unpaper', id })).then((r) => { if (r.ok) { one = null; shut(); } tell(r.ok ? 'Removed' : r.error ?? 'Not removed', r.ok ? () => post({ op: 'repaper', id }) : undefined, !r.ok); void read(); }); }, { 'data-k': 'rm' });
      top.replaceChildren(b('k-btn ghost sm jb-back', '‹ Back', shut), kind, p.file ? b('k-btn ghost sm', 'Open PDF', () => show(p), { 'data-k': 'pdf', title: size(p.size) }) : b('k-btn ghost sm', 'Add PDF', () => choose(p.kind, { id }), { 'data-k': 'pdf' }), u ? el('a', { class: 'k-btn ghost sm', href: u, target: '_blank', rel: 'noreferrer noopener', style: 'text-decoration:none' }, 'Open Docs') : '', el('span', { class: 'sp' }), rm, b('k-btn ghost sm jb-shut', 'Close', shut));
      if (key) [...top.querySelectorAll<HTMLElement>('[data-k]')].find((x) => x.dataset.k === key)?.focus({ preventScroll: true });
      used.replaceChildren(el('div', { class: 'jb-h', style: 'cursor:default' }, l.length ? `Used for ${named(l.length, 'job', 'jobs')}` : 'Not used yet'), ...l.map((j) => b('lk', [nameOf(j), j.title && j.company].filter(Boolean).join(' · '), () => open(j.id))));
    };
    const me: One = { id, async read() { if (one !== me || !book) return; const p = paper(id); if (p) draws(p); else shut(); }, async flush(last = false) { await Promise.all(fields.map((f) => f.save(last))); } };
    const p = paper(id); if (p) draws(p); return me;
  }

  // What was typed goes out when the window is shut or the page is left.
  const leave = () => { void one?.flush(true); }, blur = () => closeMenus();
  addEventListener('pagehide', leave); addEventListener('blur', blur); document.addEventListener('visibilitychange', leave);
  draw(); void read();
  return { el: wrap, read, open: (id) => open(id, true), dispose() { gone = true; leave(); removeEventListener('pagehide', leave); removeEventListener('blur', blur); document.removeEventListener('visibilitychange', leave); document.removeEventListener('keydown', keys); clearTimeout(quiet); } };
}

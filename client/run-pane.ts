// The pane of a workflow run: its steps with the state of each, what the chosen step said, and, while the run waits for the owner, the question with its answers.
// Without a run it is the form that starts one, under the runs this space had. All of it comes from the desk's state (State.flows); an answer goes back through the bridge.
import { h } from './tiles.ts';
import { bake, hasBake } from './bake-icons.ts';
import { markEl } from './marks.ts';
import type { MarkState } from './marks.ts';
import { ago, hhmm } from './units.ts';
import { pill } from './kit.ts';
import { openMenu } from './menu.ts';
import { registry } from './registry.ts';
import { getState, runtimeName, subscribe } from './store.ts';
import { unsent } from './unsent.ts';
import type { Piece } from './edit-pane.ts';
import type { Res } from './live-bridge.ts';
import { machineName } from './types.ts';
import type { FlowRun, FlowTrigger, Space } from './types.ts';
import { choiceOf } from './flow-choice.ts';
import { backOf, markOfStep } from './run-view.ts';
import { copyOf, editor } from './run-edit.ts';
import type { KindInfo } from './run-edit.ts';
export { backOf, markOfStep };

export type StepId = string;
const SHIP: [StepId, string][] = [['build', 'Build'], ['review', 'Review'], ['you', 'You'], ['commit', 'Commit']], ROUNDS = 3;
const stepsOf = (r: FlowRun): [StepId, string][] => r.recipe?.length ? r.recipe.map((s) => [s.id, s.name]) : SHIP;
const tasks = unsent('task');   // what to do, by space, and what is wrong with a run
const MARK: Record<string, MarkState> = { running: 'working', needs: 'needs', failed: 'needs', done: 'done', stopped: 'stopped' };
export const span = (ms: number): string => { const s = Math.round(ms / 1000); return s < 60 ? `${s}s` : s < 3600 ? `${Math.floor(s / 60)}m ${String(s % 60).padStart(2, '0')}s` : `${Math.floor(s / 3600)}h ${String(Math.floor(s / 60) % 60).padStart(2, '0')}m`; };
export const nowOf = (r: FlowRun): StepId => r.need?.step ?? r.parts.at(-1)?.step ?? stepsOf(r)[0]![0];
export const costOf = (r: FlowRun): { turns: number; ms: number } => ({ turns: r.parts.reduce((n, p) => n + p.turns, 0), ms: r.parts.reduce((n, p) => n + p.spent, 0) });
export const markOfRun = (r: FlowRun): MarkState => (r.state === 'failed' ? 'needs' : MARK[r.state] ?? 'idle');
const ON: Record<FlowTrigger['on'], [string, string]> = { clock: ['Clock', 'later'], ticket: ['Ticket started', 'issue'], agent: ['Agent done', 'agent'] };   // what starts a run by itself: its name and its picture
const DAYS = [['all', 'Every day'], ['work', 'Weekdays'], ['1', 'Mondays'], ['2', 'Tuesdays'], ['3', 'Wednesdays'], ['4', 'Thursdays'], ['5', 'Fridays'], ['6', 'Saturdays'], ['0', 'Sundays']] as const;
const clockOf = (ms: number): string => (Date.now() - ms < 864e5 ? hhmm(ms) : `${ago(ms)} ago`);
const count = (n: number, one: string): string => `${n} ${one}${n === 1 ? '' : 's'}`;
const flow = (op: string, o: object = {}): Promise<Res> => (globalThis as any).window.bakery.flow(op, o);

export interface RunApi { open(run: string): void; chat(agent: string): void; changes(): void }
export function runPane(sp: Space, id: string, api: RunApi): Piece {
  const el = h('div', { class: 'apane flow' }), head: Node[] = [];
  const btn = (cls: string, k: string, label: string, act: () => void) => { const b = h('button', { class: `k-btn ${cls}`, type: 'button', 'data-k': k }, label); b.addEventListener('click', act); return b; };
  const err = h('div', { class: 'cerr', role: 'alert', hidden: '' }), wrong = (r: Res): boolean => { err.hidden = r.ok; err.textContent = r.ok ? '' : r.error ?? 'It did not work'; return !r.ok; };
  let picked: StepId | '' = '', drawn = '', back = false, busy = false;
  const title = h('span', { class: 'atitle' }), live = h('span', { class: 'art' }), mark = h('span', { class: 'amark' }); head.push(h('div', { class: 'idn' }, mark, title, live));   // the bar reads as a chat's does

  // ---- a run
  const words = h('textarea', { class: 'ta', rows: '2', 'aria-label': 'What is wrong', placeholder: 'What is wrong', 'data-k': 'run-words' });
  words.value = tasks.get(`run ${id}`) ?? ''; words.addEventListener('input', () => tasks.set(`run ${id}`, words.value));
  const answer = async (r: FlowRun, what: string, o: object = {}) => {
    if (busy) return; busy = true; el.toggleAttribute('data-busy', true);
    const bad = wrong(await flow('answer', { id: r.id, need: r.need?.id, do: what, ...o }));
    busy = false; el.toggleAttribute('data-busy', false); if (!bad) { back = false; words.value = ''; tasks.delete(`run ${r.id}`); } drawn = ''; draw();
  };
  const node = (r: FlowRun, [step, name]: [StepId, string]) => {
    const l = r.parts.filter((p) => p.step === step);
    const spec = r.recipe?.find((s) => s.id === step), kind = spec?.kind ?? step, prog = spec?.who ?? (kind === 'review' ? r.who.review : kind === 'build' || kind === 'plan' ? r.who.build : undefined);
    const who = kind === 'commit' ? r.commit || 'No push' : kind === 'you' ? 'Approve' : kind === 'check' ? 'Command' : prog ? runtimeName(prog.runtime) : '', rt = prog?.runtime ?? '';
    const st = markOfStep(r, step), b = h('button', { class: `fl-n ${st}${picked === step ? ' on' : ''}`, type: 'button', 'data-k': `step-${step}`, 'aria-pressed': String(picked === step) },
      h('span', { class: 'glyph' }, bake(kind === 'you' ? 'edit' : kind === 'commit' ? 'branch' : kind === 'check' ? 'term' : hasBake(rt) ? rt : 'agent')), h('span', { class: 'fl-t' }, h('b', {}, name), h('span', {}, who)), ...(l.length > 1 ? [h('span', { class: 'fl-x', title: count(l.length, 'round') }, `×${l.length}`)] : []), markEl(st, name));
    b.addEventListener('click', () => { picked = picked === step ? '' : step; drawn = ''; draw(); el.querySelector<HTMLElement>(`[data-k="step-${step}"]`)?.focus({ preventScroll: true }); });
    return b;
  };
  function card(r: FlowRun): HTMLElement[] {
    const n = r.need; if (r.state !== 'needs' || !n) return [];
    const ask = n.kind === 'approve', asks = (r.recipe?.find((s) => s.id === n.step)?.kind ?? n.step) === 'build' && n.back, q = ask ? r.title : `${stepsOf(r).find(([s]) => s === n.step)?.[1] ?? n.step} stopped`;
    const top = h('div', { class: 'ahd' }, h('span', { class: 'need', 'aria-hidden': 'true' }, '!'), h('span', { class: 'cap' }, ask ? 'Commit' : asks ? 'Question' : 'Failed'));
    const files = (n.files ?? []).map((f) => h('div', { class: 'fl-f' }, h('span', { class: 'nm', title: f.path }, f.path), ...(f.whole ? [h('span', { class: 'good' }, `+${f.plus}`), ...(f.minus ? [h('span', { class: 'bad' }, `−${f.minus}`)] : [])] : [h('span', { class: 'mut' }, 'Not text')])));
    words.placeholder = asks ? 'Your answer' : 'What is wrong'; words.setAttribute('aria-label', words.placeholder);
    const say = h('div', { class: 'fl-say' }, words), kids: Node[] = [top, h('div', { class: 'q' }, q), ...(n.why ? [h('div', { class: 'fl-why' }, n.why)] : []), ...(n.secret ? [h('div', { class: 'fl-why bad' }, `Maybe a key or password in ${n.secret}`)] : []), ...(files.length ? [h('div', { class: 'fl-fs' }, ...files)] : [])];
    const row = back ? [btn(asks ? 'go' : 'warn', 'run-back-go', asks ? 'Send' : 'Send back', () => { if (words.value.trim()) void answer(r, 'back', { words: words.value }); else words.focus(); }), btn('ghost', 'run-back-no', 'Cancel', () => { back = false; drawn = ''; draw(); })]
      : asks ? [btn('go', 'run-back', 'Answer', () => { back = true; drawn = ''; draw(); words.focus(); }), btn('ghost', 'run-again', 'Try again', () => { void answer(r, 'again'); })]   // the builder could not go on, most often for a question
      : [ask ? btn('go', 'run-approve', 'Approve', () => { void answer(r, 'approve', { sign: n.sign }); }) : btn('go', 'run-again', 'Try again', () => { void answer(r, 'again'); }),
        ...(n.back ? [btn('warn', 'run-back', 'Send back', () => { back = true; drawn = ''; draw(); words.focus(); })] : []), ...(ask ? [btn('ghost', 'run-changes', 'Changes', () => api.changes())] : [])];
    return [h('div', { class: 'acard', role: 'group', 'aria-label': 'Needs You' }, ...kids, ...(back ? [say] : []), h('div', { class: 'row' }, ...row))];
  }
  const stop = (r: FlowRun) => btn('stop', 'run-stop', 'Stop', () => { void answer(r, 'stop'); });
  // From the archive it comes back to the sidebar: the owner asked for it.
  const chat = async (agent: string) => { if (getState().threads.some((t) => t.id === agent) || !wrong(await (globalThis as any).window.bakery.agents.restore(agent))) api.chat(agent); };
  // What was done and said, newest first; of the chosen step alone, or of all.
  function said(r: FlowRun, step: StepId | ''): HTMLElement[] {
    const name = (x: string) => stepsOf(r).find(([s]) => s === x)?.[1] ?? x, l = r.parts.filter((p) => (step ? p.step === step : p.words || p.turns || p.out)).reverse(), agent = (step && l.find((p) => p.agent)?.agent) || '', here = getState().threads.some((t) => t.id === agent);
    return [...(step ? [h('div', { class: 'fl-h' }, h('b', {}, name(step)), h('span', { class: 'grow' }), ...(agent && (here || r.put) ? [btn('ghost sm', 'run-chat', 'Chat', () => { void chat(agent); })] : []))] : []),
      ...(l.length ? l.map((p) => h('div', { class: `fl-r ${p.state}` },
        h('div', { class: 'fl-rh' }, ...(step ? [] : [h('b', {}, name(p.step))]), h('span', {}, `Round ${p.round}`), ...(p.turns ? [h('span', {}, count(p.turns, 'turn')), h('span', {}, span(p.spent))] : []), ...(p.state === 'running' && p.tries > 1 ? [h('span', {}, `Try ${p.tries} of 3`)] : []), ...(p.out === 'again' ? [h('span', { class: 'bad' }, 'Sent back')] : p.out === 'pass' ? [h('span', { class: 'good' }, 'Pass')] : p.out === 'approved' ? [h('span', { class: 'good' }, 'Approved')] : [])),
        ...(p.words ? [h('div', { class: 'fl-w' }, p.words)] : []))) : step ? [h('div', { class: 'mut' }, 'Not yet')] : [])];
  }
  function draw() {
    const s = getState(), r = s.flows?.runs.find((x) => x.id === id);
    if (id && !r) { el.replaceChildren(h('div', { class: 'fl-none' }, 'This run is gone')); return; }
    if (!r) { form(); return; }
    const sig = JSON.stringify([r, picked, back, s.threads.filter((t) => r.parts.some((p) => p.agent === t.id)).length]); if (sig === drawn) return; drawn = sig;
    const c = costOf(r), backTo = backOf(r), top = el.querySelector('.fl-body')?.scrollTop ?? 0, k = el.contains(document.activeElement) ? (document.activeElement as HTMLElement).dataset.k : '';
    mark.replaceChildren(markEl(markOfRun(r))); title.textContent = r.title; title.title = r.title; live.replaceChildren(r.state === 'running' && r.stopping ? 'Stopping' : r.state === 'done' ? 'Done' : r.state === 'stopped' ? 'Stopped' : r.state === 'failed' ? 'Failed' : `Round ${Math.max(1, r.round)}${r.round <= ROUNDS ? ` of ${ROUNDS}` : ''}`);
    const graph = h('div', { class: `fl-g${backTo ? ' back' : ''}${r.state === 'running' && nowOf(r) === stepsOf(r).find(([id]) => (r.recipe?.find((s) => s.id === id)?.kind ?? id) === 'build')?.[0] && r.round > 1 ? ' now' : ''}`, ...(backTo ? { style: `--back-to:${backTo.to};--back-from:${backTo.from}` } : {}) }, ...stepsOf(r).map((x) => node(r, x)));
    const foot = h('div', { class: 'fl-foot' }, h('span', {}, count(c.turns, 'turn')), h('span', {}, span(c.ms)), ...(r.by ? [h('span', {}, ON[r.by][0])] : []), ...(sp.machine && sp.machine !== 'laptop' ? [h('span', {}, machineName(s, sp.machine))] : []), h('span', { class: 'grow' }), ...(r.away ? [h('span', { class: 'bad' }, r.away)] : r.state === 'failed' && r.why ? [h('span', { class: 'bad' }, r.why)] : []), ...(r.state === 'needs' || (r.state === 'running' && !r.stopping) ? [stop(r)] : r.state === 'running' ? [] : [btn('ghost', 'run-new', 'New', () => api.open(''))]));
    const body = h('div', { class: 'fl-body' }, graph, h('div', { class: 'fl-d' }, ...said(r, picked)));
    el.replaceChildren(body, h('div', { class: 'adock' }, ...card(r), err), foot);
    body.scrollTop = top; if (k) [...el.querySelectorAll<HTMLElement>('[data-k]')].find((x) => x.dataset.k === k)?.focus({ preventScroll: true });
  }

  // ---- the form of a new one
  const kinds: KindInfo[] = [], who = { build: '', review: '' }, text = h('textarea', { class: 'ta', rows: '3', 'aria-label': 'What to do', placeholder: 'What to do', 'data-k': 'run-text' });
  let shaping = false;
  const pB = pill('run-build', 'Build', (v) => { who.build = v; }), pR = pill('run-review', 'Review', (v) => { who.review = v; });
  // the same card edits a trigger; edit: which one, or a new one of that kind
  let edit: { on: FlowTrigger['on']; id: string } | null = null, days = 'work';
  const pD = pill('run-days', 'Days', (v) => { days = v; }), time = h('input', { class: 'k-find sm fl-time', type: 'text', inputmode: 'numeric', maxlength: '5', size: '5', placeholder: '09:00', 'aria-label': 'Time', 'data-k': 'run-time', required: '' }), kind = h('div', { class: 'fl-kind', hidden: '' });
  const save = btn('go sm', 'run-save', 'Save', () => { void keep(); }), no = btn('ghost sm', 'run-no', 'Cancel', () => mode(null)), del = btn('stop sm', 'run-del', 'Remove', () => { void flow('untrigger', { id: edit!.id }).then((r) => { if (!wrong(r)) mode(null); }); });
  const go = h('button', { class: 'cb-i go', type: 'button', title: 'Start', 'aria-label': 'Start', 'data-k': 'run-start' }, bake('send'));
  const begin = async () => {
    if (busy) return; if (!text.value.trim()) { text.focus(); return; }
    busy = true; go.toggleAttribute('disabled', true); const r = await flow('start', { project: sp.project, space: sp.id, text: text.value, build: who.build, review: who.review });
    busy = false; go.toggleAttribute('disabled', false); if (!wrong(r)) { text.value = ''; tasks.delete(sp.id); api.open(r.data.id); }
  };
  go.addEventListener('click', () => { void begin(); });
  text.addEventListener('input', () => { if (!edit) tasks.set(sp.id, text.value); });
  text.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); void (edit ? keep() : begin()); } });
  const lB = h('span', { class: 'fl-l' }, 'Build'), card_ = h('div', { class: 'comp live' }, kind, text, err, h('div', { class: 'crow' }, pD.el, time, lB, pB.el, h('span', { class: 'fl-l' }, 'Review'), pR.el, h('span', { class: 'fl-end' }, del, no, save, go)));
  function mode(t: { on: FlowTrigger['on']; id?: string } | null) {
    const was = getState().flows?.triggers.find((x) => x.id === t?.id); edit = t && { on: t.on, id: t.id ?? '' }; wrong({ ok: true });
    const show = (e: Element, on: boolean) => e.toggleAttribute('hidden', !on);
    show(kind, !!t); kind.replaceChildren(...(t ? [bake(ON[t.on][1]), ON[t.on][0]] : [])); show(text, !t || t.on === 'clock'); for (const e of [pD.el, time]) show(e, t?.on === 'clock');
    show(lB, t?.on !== 'agent'); show(pB.el, t?.on !== 'agent'); show(go, !t); show(save, !!t); show(no, !!t); show(del, !!was);
    text.value = t ? was?.text ?? '' : tasks.get(sp.id) ?? ''; days = was?.days ?? 'work'; pD.set(DAYS, days); time.value = was?.time ?? '09:00'; if (was) { who.build = was.build || who.build; who.review = was.review; pB.set(rows(), who.build, 'None'); pR.set(rows(), who.review, 'None'); }
    if (t) (t.on === 'clock' ? text : save).focus({ preventScroll: true });
  }
  const keep = async () => {
    if (busy || !edit) return; if (edit.on === 'clock' && !text.value.trim()) { text.focus(); return; }
    busy = true; const r = await flow('trigger', { ...(edit.id ? { id: edit.id } : {}), on: edit.on, project: sp.project, space: sp.id, text: text.value, days, time: time.value.trim().padStart(5, '0'), ...who }); busy = false; if (!wrong(r)) mode(null);
  };
  const list = h('div', { class: 'fl-list' }), fetchIt = h('div', { class: 'adock' });
  async function programs() {
    const r: Res = await (globalThis as any).window.bakery.agents.runtimes(sp.machine); if (!r.ok) { wrong({ ok: false, error: 'No agent program answered' }); return; }
    kinds.splice(0, Infinity, ...r.data); const picked = choiceOf(kinds);
    who.build = picked.build; who.review = picked.review;
    pB.set(rows(), who.build, 'None'); pR.set(rows(), who.review, 'None');
    if (!id) { drawn = ''; form(); }
  }
  const rows = () => kinds.map((k) => [k.runtime, runtimeName(k.runtime)] as const);
  // One trigger: its switch, what it is, when it last ran, and why it did not since.
  function trigger(t: FlowTrigger): HTMLElement {
    const on = !t.off, sw = h('button', { class: 'k-sw', type: 'button', role: 'switch', 'aria-checked': String(on), 'aria-label': ON[t.on][0], 'data-k': `sw-${t.id}` }), b = h('button', { class: 'fl-run', type: 'button', 'data-k': `trigger-${t.id}` }, h('span', { class: 'glyph' }, bake(ON[t.on][1])), h('span', { class: 'nm' }, t.on === 'clock' ? `${DAYS.find(([d]) => d === t.days)?.[1]} ${t.time}` : ON[t.on][0]), h('span', { class: 'mut nm r' }, t.text.split('\n')[0]!));
    sw.addEventListener('click', () => { void flow('turn', { id: t.id, on: !on }).then(wrong); }); b.addEventListener('click', () => mode(t));
    const ran = t.ran && btn('ghost sm', `ran-${t.id}`, `Ran ${clockOf(t.ran.at)}`, () => api.open(t.ran!.run)); if (ran && !getState().flows?.runs.some((r) => r.id === t.ran!.run)) ran.toggleAttribute('disabled', true);
    return h('div', { class: `fl-tr${on ? '' : ' off'}` }, h('div', { class: 'fl-row' }, sw, b), h('div', { class: 'fl-last' }, ...(ran ? [ran] : [h('span', { class: 'mut' }, 'Never ran')]), ...(t.not ? [h('span', { class: 'bad' }, `Not at ${clockOf(t.not.at)}: ${t.not.why}`.replace(' at ' + ago(t.not.at) + ' ago', ` ${ago(t.not.at)} ago`))] : [])));
  }
  const plus = h('button', { class: 'cb-i sm', type: 'button', title: 'New trigger', 'aria-label': 'New trigger', 'aria-haspopup': 'menu', 'data-k': 'trigger-new' }, bake('plus'));
  plus.addEventListener('click', () => {   // a ticket starts in the project itself, and only where there are tickets
    const has = (on: string) => getState().flows?.triggers.some((t) => t.on === on && t.space === sp.id), kindsOf: FlowTrigger['on'][] = ['clock', ...(sp.id === `${sp.project}-main` && registry.some((r) => r.id === 'today') ? ['ticket' as const] : []), 'agent'];
    openMenu(plus, 'New trigger', kindsOf.map((on) => ({ id: `new-${on}`, label: ON[on][0], icon: bake(ON[on][1]), off: on !== 'clock' && has(on), run: () => mode({ on }) })));
  });
  function form() {
    if (!mark.firstChild) { mark.append(bake('run')); title.textContent = 'Workflow'; }
    const f = getState().flows, runs = (f?.runs ?? []).filter((r) => r.space === sp.id), starts = (f?.triggers ?? []).filter((t) => t.space === sp.id), saved = f?.recipes?.[sp.project] ?? f?.recipes?.['*'], sig = JSON.stringify([f?.ready, f?.fetching, shaping, saved, runs.map((r) => [r.id, r.state, ago(r.at)]), starts, starts.map((t) => [t.ran && clockOf(t.ran.at), t.not && clockOf(t.not.at)])]);
    if (sig === drawn) return; drawn = sig;
    if (shaping) {
      const box = editor({
        list: copyOf(saved), kinds, who,
        save: (recipe) => { void flow('recipe', { project: sp.project, space: sp.id, recipe }).then((r) => { if (!wrong(r)) { shaping = false; drawn = ''; form(); } }); },
        ship: () => { void flow('recipe', { project: sp.project, space: sp.id, ship: true }).then((r) => { if (!wrong(r)) { shaping = false; drawn = ''; form(); } }); },
        cancel: () => { shaping = false; drawn = ''; form(); },
      });
      el.replaceChildren(h('div', { class: 'fl-body' }, box), h('div', { class: 'adock' }, err));
      return;
    }
    const k = list.contains(document.activeElement) ? (document.activeElement as HTMLElement).dataset.k : '';
    const edit = btn('ghost sm', 'run-edit', 'Edit', () => { shaping = true; drawn = ''; form(); });
    list.replaceChildren(...(f?.ready ? [h('div', { class: 'fl-hd' }, 'Steps', h('span', { class: 'grow' }), edit), h('div', { class: 'fl-none' }, (saved ?? [['build', 'Build'], ['review', 'Review'], ['you', 'You'], ['commit', 'Commit']].map(([id, name]) => ({ id, name }))).map((s: { name: string }) => s.name).join(' · ')), h('div', { class: 'fl-hd' }, 'Triggers', h('span', { class: 'grow' }), plus), ...(starts.length ? starts.map(trigger) : [h('div', { class: 'fl-none' }, 'Only you start runs here')])] : []), h('div', { class: 'fl-hd' }, 'Runs'), ...(runs.length ? runs.map((r) => {
      const over = ['done', 'stopped', 'failed'].includes(r.state), b = h('button', { class: 'fl-run', type: 'button', 'data-k': `run-${r.id}` }, markEl(markOfRun(r)), h('span', { class: 'nm' }, r.title), ...(r.by ? [h('span', { class: 'glyph', title: ON[r.by][0] }, bake(ON[r.by][1]))] : []), h('span', { class: 'mut' }, r.commit ?? ''), h('span', { class: 'mut' }, ago(r.at))), x = h('button', { class: 'k-x', type: 'button', 'aria-label': 'Remove', title: 'Remove' }, '×');
      b.addEventListener('click', () => api.open(r.id)); x.addEventListener('click', () => { void flow('drop', { id: r.id }).then(wrong); });
      return h('div', { class: 'fl-row' }, b, ...(over ? [x] : []));
    }) : [h('div', { class: 'fl-none' }, 'No runs in this space')]));
    if (k) [...list.querySelectorAll<HTMLElement>('[data-k]')].find((x) => x.dataset.k === k)?.focus({ preventScroll: true });
    const get = btn('go', 'run-fetch', f?.fetching ? 'Fetching' : 'Fetch', () => { void flow('install').then(wrong); drawn = ''; }); get.toggleAttribute('disabled', !!f?.fetching);
    fetchIt.replaceChildren(...(f?.ready ? [] : [h('div', { class: 'acard' }, h('div', { class: 'q' }, 'Mastra, the engine'), h('div', { class: 'fl-why' }, 'About 120 MB from npm, kept in the Bakery’s own folder'), h('div', { class: 'row' }, get))]));
    card_.toggleAttribute('hidden', !f?.ready); if (!f?.ready) fetchIt.append(err); else if (!card_.contains(err)) text.after(err);
    if (!el.contains(card_)) el.replaceChildren(h('div', { class: 'fl-body' }, list), fetchIt, card_);
  }
  if (!id) { mode(null); void programs(); }
  const off = subscribe(() => { if (el.isConnected) draw(); }); draw();
  const seen = typeof ResizeObserver === 'function' ? new ResizeObserver(() => draw()) : null; seen?.observe(el);   // shown again after it was away
  return { el, head, focus: () => (id ? el.querySelector<HTMLElement>('[data-k="run-approve"], [data-k="run-again"], .fl-n.on') : text)?.focus({ preventScroll: true }), dispose() { off(); seen?.disconnect(); } };
}

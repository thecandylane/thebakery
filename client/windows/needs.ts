import { connect, on, send, el } from './window.ts';
import { answerButtons } from './answers.ts';
import { needBody, whoLine } from '../flow-card.ts';
import { markEl } from '../marks.ts';
import { machineName, runNeeds, waits } from '../types.ts';
import type { Answered, FlowRun, State } from '../types.ts';
import { post } from '../live-bridge.ts';
import { hhmm } from '../units.ts';

const app = document.getElementById('app')!;
const approvalErrors = new Map<string, string>();
const flowFails = new Map<string, string>();
const approvalError = (id: string, error: string) => {
  const e = [...document.querySelectorAll<HTMLElement>('[data-approval]')].find((x) => x.dataset.approval === id);
  if (e) { e.textContent = error; e.toggleAttribute('hidden', !error); }
};
const chatOf = (id: string, s?: State) => (s ?? last)?.threads.find((t) => t.id === (id.startsWith('ra:') ? id.split(':')[1] : ''))?.title ?? '';
export function noteFail(id: string, error: string, s?: State) {
  const title = chatOf(id, s), text = title && !error.startsWith(title + ':') ? `${title}: ${error}` : error;
  approvalErrors.set(id, text);
  if (id.includes(':flow-') || id.startsWith('flow-')) flowFails.set(id, text);
  approvalError(id, text);
}
export function clearFail(id: string) { approvalErrors.delete(id); flowFails.delete(id); approvalError(id, ''); }
on('approval.said', (m) => { noteFail(String(m.id), String(m.error)); paintLast(); });
const decide = (id: string, decision: string) => () => { clearFail(id); send({ t: 'approve', id, decision }); };

const wrong = new Map<string, string>();   // what an answer to a run came back with, until its question is another one
on('run.said', (m) => { const e = document.querySelector(`[data-run="${CSS.escape(String(m.id))}"]`); wrong.set(String(m.id), String(m.error)); if (e) { e.textContent = String(m.error); e.removeAttribute('hidden'); } });
// A run of a workflow that waits: what it asks, and the answers that need no words. The rest is in its pane.
const run = (r: FlowRun) => {
  const n = r.need!, ask = n.kind === 'approve', say = (what: string) => () => { wrong.delete(r.id); send({ t: 'run', id: r.id, need: n.id, do: what, sign: n.sign }); }, look = () => send({ t: 'nav', kind: 'run', id: r.id }), plus = (n.files ?? []).reduce((a, f) => a + f.plus, 0), minus = (n.files ?? []).reduce((a, f) => a + f.minus, 0);
  return el('div', { class: 'blk' },
    el('div', { class: 'hrow' }, markEl('needs', r.title), el('button', { class: 'link ttl', title: r.title, onclick: look }, r.title.length > 48 ? `${r.title.slice(0, 47).trimEnd()}…` : r.title), ask ? 'to commit' : 'stopped'),
    el('div', { class: 'cmd bg-yellow' }, n.secret ? `Maybe a key or password in ${n.secret}` : ask ? `${n.files?.length ?? 0} files  +${plus} −${minus}` : n.why.split('\n')[0]!.slice(0, 160)),
    el('p', { class: 'none', 'data-run': r.id, hidden: wrong.has(r.id) ? null : '' }, wrong.get(r.id) ?? ''),
    el('div', { class: 'acts' }, el('button', { class: 'k-btn go', onclick: say(ask ? 'approve' : 'again') }, ask ? 'Approve' : 'Try again'), el('button', { class: 'k-btn', onclick: look }, 'Look')));
};

// A phone that was let in (desk/phone-door.ts): it stands here until the owner has looked.
const done = new Set<string>();
const phone = (p: NonNullable<State['phones']>[number]) => {
  const say = (op: string) => () => { void post('phone', { op, id: p.id }).then((r) => { if (r.ok) { done.add(p.id); box.remove(); } else box.querySelector('.cmd')!.textContent = r.error ?? 'It did not work'; }); };
  const box = el('div', { class: 'blk', hidden: done.has(p.id) ? '' : null }, el('div', { class: 'hrow' }, markEl('needs', p.name), el('span', { class: 'ttl' }, p.name)), el('div', { class: 'cmd bg-yellow' }, `Let in at ${hhmm(p.made)}`),
    el('div', { class: 'acts' }, el('button', { class: 'k-btn go', onclick: say('seen') }, 'OK'), el('button', { class: 'k-btn', onclick: say('remove') }, 'Remove')));
  return box;
};

// One that another chat answered (desk/answered.ts): it waits for nobody, so it has no buttons and is not counted.
const off = new Set<string>();
const answered = (a: Answered) => {
  const pre = `Answered by ${a.name}`, x = el('button', { class: 'k-x', type: 'button', 'aria-label': 'Close', onclick: () => { off.add(a.id); box.remove(); void post('answered', { id: a.id }); } }, '×');
  const box = el('div', { class: 'blk quiet' }, el('span', null, ...(a.by && a.name && a.line.startsWith(pre) ? ['Answered by ', el('button', { class: 'link', onclick: () => send({ t: 'nav', kind: 'thread', id: a.by }) }, a.name), a.line.slice(pre.length)] : [a.line])), x);
  return box;
};

let last: State | undefined;
const paintLast = () => { if (last) paint(last); };
export function paint(s: State) {
  last = s;
  for (const id of approvalErrors.keys()) if (!flowFails.has(id) && !s.approvals.some((a) => a.id === id)) approvalErrors.delete(id);
  const title = (id: string) => s.threads.find((t) => t.id === id)?.title ?? id;
  const quiet = (s.answered ?? []).filter((a) => !off.has(a.id)).map(answered);
  app.replaceChildren(waits(s) || quiet.length || flowFails.size
    ? el('div', null, (s.phones ?? []).map(phone), runNeeds(s).map(run), s.approvals.map((a) => el('div', { class: 'blk' },
      el('div', { class: 'hrow' },
        markEl('needs', title(a.thread)),
        el('button', { class: 'link ttl', onclick: () => send({ t: 'nav', kind: 'thread', id: a.thread }) }, title(a.thread)),
        a.flow ? 'Start a workflow?' : a.paper ? 'Change waits' : 'held on', ...(a.flow || a.paper ? [] : [el('button', { class: 'link lk', onclick: () => send({ t: 'nav', kind: 'machine', id: a.where }) }, machineName(s, a.where))])),
      a.flow
        ? needBody(a.flow.text, 72, a.id)
        : a.paper ? el('div', { class: 'cmd bg-yellow' }, [a.question, a.paper.note].filter(Boolean).join('  '))
        : el('div', { class: 'cmd bg-yellow' }, s.demo ? a.command : `${a.question}  ${a.command === a.question ? '' : a.command.split('\n')[0]!.slice(0, 160)}`.trim()),
      ...(a.flow ? [el('div', { class: 'q' }, whoLine(a.flow.build, a.flow.review))] : []),
      ...(a.flow || a.gate || a.paper ? [el('p', { class: 'none', 'data-approval': a.id, hidden: approvalErrors.has(a.id) ? null : '' }, approvalErrors.get(a.id) ?? '')] : []),
      el('div', { class: a.gate ? 'acts gate-acts' : 'acts' }, answerButtons(a, s.demo, (decision) => decide(a.id, decision), (kind, id) => () => send({ t: 'nav', kind, id }))))), [...flowFails].filter(([id]) => !s.approvals.some((a) => a.id === id)).map(([id, error]) => {
          const box = el('div', { class: 'blk', 'data-flow-fail': id }, el('div', { class: 'hrow' }, chatOf(id, s) || 'Start a workflow?'), el('p', { class: 'none' }, error), el('button', { class: 'k-btn', type: 'button', onclick: () => { clearFail(id); box.remove(); } }, 'Close'));
          return box;
        }), quiet)
    : el('p', { class: 'none' }, 'Nothing needs you'));
}
connect(paint);

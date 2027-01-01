// The card a chat puts up to start a workflow: the same card as any other ask, with Start and No only.
import { h } from './el.ts';
import type { AskView } from './agent-run.ts';

const NAMES: Record<string, string> = { claude: 'Claude Code', codex: 'Codex', grok: 'Grok', omp: 'oh-my-pi' };
export const programName = (runtime: string): string => NAMES[runtime] ?? runtime;
export const whoLine = (build: string, review: string): string => `Build ${programName(build)} · Review ${programName(review)}`;
const FOLD = 180;

// Needs You is a small window. A long task folds, and More shows the rest before Start. What is cut is never the only thing on the card.
const open = new Set<string>();
export function needBody(text: string, limit = 72, id = ''): HTMLElement {
  const lines = text.split('\n'), cut = text.length > limit, many = lines.length > 4, unfolded = !!id && open.has(id);
  const long = !unfolded && (cut || many);
  const shown = !long ? text : cut ? text.slice(0, limit).trimEnd() + '…' : lines.slice(0, 4).join('\n') + '…';
  const body = h('div', { class: 'cmd' }, shown);
  if (!long) return body;
  const more = h('button', { class: 'k-btn sm', type: 'button', 'data-k': 'flow-more' }, 'More');
  more.addEventListener('click', () => { if (id) open.add(id); body.textContent = text; more.remove(); });
  body.append(more);
  return body;
}

export function flowCard(a: AskView, say: (a: AskView, decision: string, text?: string) => void): HTMLElement | null {
  if (!a.ask.startsWith('flow-') || !a.flow) return null;
  const text = a.command ?? '', cut = text.length > FOLD;
  const body = h('div', { class: 'cmd' }, cut ? text.slice(0, FOLD).trimEnd() + '…' : text);
  const more = h('button', { class: 'k-btn ghost sm', type: 'button', 'data-k': 'flow-more' }, 'More');
  more.addEventListener('click', () => { body.textContent = text; more.remove(); });
  const press = (decision: string, shown?: string) => { const b = h('button', { class: `k-btn ${decision === 'action:start' ? 'warn' : 'ghost'}`, type: 'button', 'data-decide': decision }, decision === 'action:start' ? 'Start' : 'No'); b.addEventListener('click', () => say(a, decision, shown)); return b; };
  return h('div', { class: 'acard', 'data-ask': a.ask, role: 'group', 'aria-label': 'Needs You' },
    h('div', { class: 'ahd' }, h('span', { class: 'need', 'aria-hidden': 'true' }, '!'), h('span', { class: 'cap' }, 'Workflow')),
    h('div', { class: 'q' }, 'Start a workflow?'),
    body,
    ...(cut ? [more] : []),
    h('div', { class: 'where' }, whoLine(a.flow.build, a.flow.review)),
    h('div', { class: 'row' }, press('action:start', JSON.stringify({ text, build: a.flow.build, review: a.flow.review })), press('action:no')));
}

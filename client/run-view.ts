// What the run pane shows of each step, without the page: the mark, and where the arrow of a send-back runs.
// Called by client/run-pane.ts and client/flows.check.ts. Reads a FlowRun; writes nothing.
import type { MarkState } from './marks.ts';
import type { FlowRun } from './types.ts';
import type { Kind, RecipeStep } from '../flows/types.ts';

export const STEPS: RecipeStep[] = [
  { id: 'build', kind: 'build', name: 'Build' },
  { id: 'review', kind: 'review', name: 'Review' },
  { id: 'you', kind: 'you', name: 'You' },
  { id: 'commit', kind: 'commit', name: 'Commit' },
];
const KINDS: Kind[] = ['plan', 'build', 'review', 'check', 'you', 'commit'];
const ID = /^[a-z][a-z0-9-]{0,31}$/;
// Same refusals as the desk. Builders side by side are not offered.
export function whyNot(list: unknown): string {
  if (!Array.isArray(list) || !list.length) return 'No steps';
  if (list.length > 12) return 'At most 12 steps';
  const steps: RecipeStep[] = [];
  for (const raw of list) {
    if (!raw || typeof raw !== 'object') return 'A step is not a step';
    const s = raw as RecipeStep;
    if (!ID.test(s.id) || steps.some((x) => x.id === s.id)) return 'Two steps share a name';
    if (!KINDS.includes(s.kind)) return 'Unknown step';
    if (typeof s.name !== 'string' || !s.name.trim()) return 'A step has no name';
    if (s.name.length > 40) return 'A name is too long';
    if (s.words !== undefined && (typeof s.words !== 'string' || s.words.length > 4000)) return 'The words are too long';
    if (s.command !== undefined && (typeof s.command !== 'string' || s.command.length > 2000)) return 'The command is too long';
    if (s.kind === 'check' && (typeof s.command !== 'string' || !s.command.trim())) return 'A command is empty';
    steps.push(s);
  }
  if (steps.filter((s) => s.kind === 'build').length !== 1) return 'One builder';
  if (steps.filter((s) => s.kind === 'you').length !== 1) return 'One approval';
  if (steps.filter((s) => s.kind === 'commit').length !== 1) return 'One commit';
  if (steps.at(-2)?.kind !== 'you' || steps.at(-1)?.kind !== 'commit') return 'Approve, then commit';
  const build = steps.findIndex((s) => s.kind === 'build');
  if (steps.some((s, i) => (s.kind === 'review' || s.kind === 'check') && i < build)) return 'Review before any build';
  if (steps.some((s, i) => s.kind === 'plan' && i > build)) return 'A plan comes before the build';
  return '';
}

const MARK: Record<string, MarkState> = { running: 'working', needs: 'needs', failed: 'needs', done: 'done', stopped: 'stopped' };
const SHIP: [string, string][] = [['build', 'Build'], ['review', 'Review'], ['you', 'You'], ['commit', 'Commit']];
const stepsOf = (r: FlowRun): [string, string][] => r.recipe?.length ? r.recipe.map((s) => [s.id, s.name]) : SHIP;
const kindOf = (r: FlowRun, step: string) => r.recipe?.find((s) => s.id === step)?.kind ?? step;

// A plan is done in the first round and stays done. Other steps done in an earlier round are to do again.
export const markOfStep = (r: FlowRun, step: string): MarkState => {
  const l = r.parts.filter((p) => p.step === step), p = l.at(-1), old = !!p && p.round < r.round && r.state !== 'done' && kindOf(r, step) !== 'plan';
  return !r.parts.length && step === stepsOf(r)[0]![0] && r.state === 'running' ? 'working' : !p || old ? 'idle' : MARK[p.state]!;
};
// The arrow runs from the step that sent the work back to the builder.
export const backOf = (r: FlowRun): { from: number; to: number } | null => {
  const steps = stepsOf(r), to = steps.findIndex(([id]) => kindOf(r, id) === 'build');
  const sent = r.parts.filter((p) => p.out === 'again').at(-1), from = sent ? steps.findIndex(([id]) => id === sent.step) : -1;
  return from > to && to >= 0 ? { from, to } : null;
};

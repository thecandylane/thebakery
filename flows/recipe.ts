// A workflow as a list of steps. Ship is the default list: build, review, you, commit.
import { createHash } from 'node:crypto';
import type { Kind, RecipeStep, Who } from './types.ts';

export const SHIP: RecipeStep[] = [
  { id: 'build', kind: 'build', name: 'Build' },
  { id: 'review', kind: 'review', name: 'Review' },
  { id: 'you', kind: 'you', name: 'You' },
  { id: 'commit', kind: 'commit', name: 'Commit' },
];

const KINDS: Kind[] = ['plan', 'build', 'review', 'check', 'you', 'commit'];
const ID = /^[a-z][a-z0-9-]{0,31}$/;

export function recipeOf(r: { recipe?: RecipeStep[] }): RecipeStep[] {
  return r.recipe?.length ? r.recipe : SHIP;
}

export function fill(recipe: RecipeStep[], who: { build: Who; review: Who }): RecipeStep[] {
  return recipe.map((s) => s.kind === 'build' || s.kind === 'plan' ? { ...s, who: s.who ?? who.build } : s.kind === 'review' ? { ...s, who: s.who ?? who.review } : s);
}

// Only the known fields of a step, at most 12, with a limit on each text. The mode is left for the desk to pick. A string is why it cannot be taken.
export function clean(list: unknown): RecipeStep[] | string {
  if (!Array.isArray(list) || !list.length) return 'No steps';
  if (list.length > 12) return 'At most 12 steps';
  const out: RecipeStep[] = [];
  for (const raw of list) {
    if (!raw || typeof raw !== 'object') return 'A step is not a step';
    const s = raw as RecipeStep;
    if (typeof s.name !== 'string' || s.name.length > 40) return 'A name is too long';
    if (s.words !== undefined && (typeof s.words !== 'string' || s.words.length > 4000)) return 'The words are too long';
    if (s.command !== undefined && (typeof s.command !== 'string' || s.command.length > 2000)) return 'The command is too long';
    const who = s.who && typeof s.who === 'object' ? { runtime: String(s.who.runtime ?? ''), model: String(s.who.model ?? ''), mode: '', effort: String(s.who.effort ?? '') } : undefined;
    out.push({ id: s.id, kind: s.kind, name: s.name, ...(who ? { who } : {}), ...(typeof s.words === 'string' ? { words: s.words } : {}), ...(typeof s.command === 'string' ? { command: s.command } : {}) });
  }
  return out;
}

// The command on its own lines, so a comment or an open quote cannot swallow what follows. The trap ends children the command started.
export const scriptOf = (command: string, mark: string): string => `trap 'kill 0' EXIT HUP INT TERM\ntmp=$(mktemp)\ncat > "$tmp" << '${mark}'\n${command}\n${mark}\nsh "$tmp"\ncode=$?\nrm -f "$tmp"\nprintf '\\n${mark} %s\\n' "$code"\nsleep 600`;
export const cmdName = (run: string): string => `Check ${run}`;
export const leftBehind = (terminals: { id?: string; name?: string }[], run: string): string[] => terminals.filter((t) => t.name === cmdName(run) && t.id).map((t) => String(t.id));

// Why this list cannot work, or '' when it can. Builders side by side are not offered.
export function whyNot(list: unknown): string {
  const kept = clean(list); if (typeof kept === 'string') return kept;
  list = kept;
  if (!Array.isArray(list) || !list.length) return 'No steps';
  const steps: RecipeStep[] = [];
  for (const raw of list) {
    if (!raw || typeof raw !== 'object') return 'A step is not a step';
    const s = raw as RecipeStep;
    if (!ID.test(s.id) || steps.some((x) => x.id === s.id)) return 'Two steps share a name';
    if (!KINDS.includes(s.kind)) return 'Unknown step';
    if (typeof s.name !== 'string' || !s.name.trim()) return 'A step has no name';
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

export const keyOf = (recipe: RecipeStep[]): string => createHash('sha256').update(recipe.map((s) => s.id).join('\0')).digest('hex').slice(0, 16);

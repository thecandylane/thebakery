import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { planOf } from './limits.ts';

export interface SmallJobs { program: string; out: Record<string, number> }
export function smallProgram(v: unknown): string {
  if (typeof v !== 'string' || v.length > 261 || (v && !/^[\w.-]+\/[^\s\x00-\x1f]+$/.test(v))) throw new Error('Choose a program and model');
  return v;
}
const file = (home: string) => join(home, 'bakery-fence', 'small-jobs.json');
export function smallJobs(home: string): SmallJobs {
  if (!existsSync(file(home))) return { program: '', out: {} };
  const v = JSON.parse(readFileSync(file(home), 'utf8'));
  return { program: smallProgram(v.program), out: v.out ?? {} };
}
export function keepSmall(home: string, v: SmallJobs) {
  mkdirSync(join(home, 'bakery-fence'), { recursive: true, mode: 0o700 });
  writeFileSync(file(home) + '.new', JSON.stringify({ program: smallProgram(v.program), out: v.out }), { mode: 0o600 });
  renameSync(file(home) + '.new', file(home));
}
export function chooseSmall(home: string, own: string, explicit?: string) {
  if (explicit) return { program: explicit, note: 'Small job uses the requested ' + explicit + '.' };
  const { program, out } = smallJobs(home);
  if (!program || program === own) return { program: own, note: 'Small job uses the lead’s program (' + own + ').' };
  const slash = program.indexOf('/');
  if ((out[planOf(program.slice(0, slash), program.slice(slash + 1))] ?? 0) > Date.now()) return { program: own, note: program + ' is out of its plan. Small job uses the lead’s program (' + own + ').' };
  return { program, note: 'Small job uses ' + program + '.', fallback: own };
}

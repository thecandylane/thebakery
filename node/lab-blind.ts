// The reviewer runs this locally with the private answer file and reviewed claims.
// The hunter sees only the case list. A reviewer matches a claim to a public advisory after reviewing its replay.
import { chmodSync, linkSync, lstatSync, mkdirSync, readFileSync, unlinkSync } from 'node:fs';
import { join } from 'node:path';

export interface Answer { case: string; slug: string; version: string; advisory: string; issue: string; present: boolean }
export interface Claim { case: string; issue: string; proof: string; replayed: boolean }

export function compare(answers: Answer[], claims: Claim[]) {
  const byCase = new Map<string, Answer>();
  for (const a of answers) {
    if (!a.case || !a.slug || !a.version || !a.advisory || !a.issue || typeof a.present !== 'boolean' || byCase.has(a.case)) throw new Error('Invalid or duplicate answer case');
    byCase.set(a.case, a);
  }
  const found = new Set<string>(), falseClaims: { case: string; issue: string; reason: string }[] = [];
  for (const c of claims) {
    if (typeof c.case !== 'string' || typeof c.issue !== 'string' || typeof c.proof !== 'string' || typeof c.replayed !== 'boolean') throw new Error('Invalid claim');
    const a = byCase.get(c.case);
    const reason = !a ? 'Unknown case' : !a.present ? 'Patched control' : a.issue !== c.issue ? 'Different issue' : !c.replayed || !c.proof.trim() ? 'Replay evidence missing' : '';
    if (reason) falseClaims.push({ case: c.case, issue: c.issue, reason });
    else found.add(c.case);
  }
  const missed = answers.filter((a) => a.present && !found.has(a.case)).map((a) => a.case);
  return { found: [...found].sort(), missed, false: falseClaims, counts: { found: found.size, missed: missed.length, false: falseClaims.length } };
}

export const cases = (answers: Answer[]) => answers.map(({ case: id, slug, version }) => ({ case: id, slug, version }));

// Estate runs this from outside the fence. Move the staged, unreadable answer file into the desk's
// protected data folder before making it readable. A hard link cannot overwrite an existing rubric.
export function installAnswers(source: string, data: string): string {
  const info = lstatSync(source);
  if (!info.isFile() || info.nlink !== 1 || (info.mode & 0o777) !== 0) throw new Error('Expected an unreadable, private staged answer file');
  const dir = join(data, 'bounty-blind'), destination = join(dir, 'answers.json');
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  linkSync(source, destination);
  try { unlinkSync(source); } catch (e) { unlinkSync(destination); throw e; }
  chmodSync(destination, 0o600);
  return destination;
}

if (import.meta.main) {
  const [op, answerFile, claimsFile] = process.argv.slice(2);
  if (!answerFile || !['cases', 'score', 'install'].includes(op ?? '') || (op === 'score' && !claimsFile)) throw new Error('Usage: node node/lab-blind.ts cases ANSWERS | score ANSWERS CLAIMS | install STAGED_ANSWERS');
  if (op === 'install') {
    const { DATA } = await import('../desk/host-link.ts');
    console.log(`Answers moved to ${installAnswers(answerFile, DATA)}`);
  } else {
    const answers = JSON.parse(readFileSync(answerFile, 'utf8')) as Answer[];
    compare(answers, []);
    console.log(JSON.stringify(op === 'cases' ? cases(answers) : compare(answers, JSON.parse(readFileSync(claimsFile!, 'utf8'))), null, 2));
  }
}

// What the Lab pane and the desk's lab (desk/lab.ts, node/lab-*.ts) say to each other. Types only: nothing here runs.
// A lab is one closed network on one machine, with practice targets on it. What a test did is kept as a run: a folder of files with their hashes, never written again.

export type TargetState = 'none' | 'stopped' | 'running';          // none: its copy is not here yet (an image to get, a folder to build)
export type PracticeKind = 'wordpress' | 'crapi' | 'vampi';
export interface PracticeCopy { digest: string; copy: string }
export interface PluginCopy { slug: string; version: string; sha256: string }
export interface PracticeAccount { role: string; user: string; password: string }
export interface LabTarget {
  name: string;                                                     // its name on the lab's network
  image?: string; folder?: string;                                  // one of the two: an image, or a folder of the project with a Dockerfile
  port: number;                                                     // the port it listens on, inside the lab
  copy: string;                                                     // the id of the image it is made from, '' while there is none
  practice?: PracticeKind;
  images?: Record<string, PracticeCopy>;
  plugin?: PluginCopy;
}
export interface TargetNow extends LabTarget { state: TargetState; ended?: string; instance?: string }   // ended: the last words of one that stopped by itself

// One try of the fence test. want: what must happen. got: what did.
export interface Try { what: string; at: string; want: 'open' | 'shut'; got: string; ok: boolean }
export interface RunFile { name: string; size: number; sha256: string }
// What a kept folder holds. fence: the fence test. run: a command the owner named, run in the fence. replay: a finding's steps, run again against a fresh target.
export type RunKind = 'fence' | 'run' | 'replay' | 'outside';
// by: the account of this machine that ran it. cmd: the command, for a run. finding: which finding a replay is of. exit, ms: how it ended and how long it took.
export interface RunMeta { by: string; cmd?: string; finding?: string; account?: string; exit?: number; ms?: number }
// kept: every file is as it was written and the run before it is still the same; else what is wrong.
export interface RunHead { n: number; kind: RunKind; at: string; ok: boolean; kept: string; title: string; files: RunFile[] }
export interface Run extends RunHead { tries: Try[]; meta: RunMeta | null; texts: Record<string, string> }   // texts: the kept files that are words, by name; tries: only a fence has them

export type Sev = 'info' | 'low' | 'med' | 'high' | 'crit';
// A fault the tester means to prove. poc: the steps. proof: words that must be in what came back, or a clean run only ran. account: the identity on the target it uses.
// last: the newest replay. ok: the steps ended with 0. proved: those words were in what came back. Without that it ran, it was not reproduced. over: it was stopped at three minutes.
export interface Finding {
  id: string; made: string; title: string; target: string; sev: Sev;
  lang: 'bash' | 'node'; account?: string; poc: string; proof?: string; note?: string;
  last?: { n: number; at: string; ok: boolean; differs: boolean; proved?: boolean; over?: boolean };
}

// A written permission to test named hosts, between two dates, at a rate the door keeps.
// An outside run cannot start without every field, nor before the first day or after the last.
export interface Scope {
  id: string;
  name: string;
  permission: string;                                                 // a URL or a path of the written permission; it is never fetched
  hosts: string[];                                                    // exact host names: no wildcards, no addresses
  forbidden: string;                                                  // what must not be touched, in the owner's words
  rate: number;                                                       // new connections a second; the door keeps it. Requests inside one connection are not counted
  ports?: number[];                                                   // omitted: 80 and 443. The door refuses any other
  from: string;                                                       // YYYY-MM-DD, inclusive
  to: string;
}
// Outside start is on only when this Mac can ask the owner and the desk starts that helper itself. The page never sends a proof.
export const OUTSIDE_WHY = 'Outside start is off: an agent on this Mac can send the same call.';
export const HTTPS_SEES = 'HTTPS: the TLS name, not the path.';
export const HTTPS_BLIND = 'Inside an HTTPS connection the door knows the host of the TLS name, not each request\'s Host or path. A hello with an encrypted name is refused, and so is the filler some browsers send, so a browser used for a run needs that switched off.';

export interface Lab { id: string; name: string; made: string; targets: LabTarget[]; findings: Finding[]; scopes: Scope[] }
export interface LabNow extends Omit<Lab, 'targets'> { targets: TargetNow[]; runs: RunHead[]; doing: { what: string; target: string; line: string } | null; error: string }
export interface LabState {
  engine: { ok: boolean; why: string; name: string; tools: boolean };   // tools: the image the tests run in is here
  tools: string;                                                        // its name
  project: string; labs: LabNow[];
  today: string;                                                      // this machine's date, YYYY-MM-DD; a scope is judged against it
  outside: { on: boolean; why: string; holds?: { id: string; until: string }[]; ask?: { id: string; what: string }; run?: { scope: string; left: string; line: string; refused: string } };
}

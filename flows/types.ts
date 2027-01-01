// What a workflow run is, for the engine that runs it, the desk that serves it and the page that shows it. No code.
export type Kind = 'plan' | 'build' | 'review' | 'check' | 'you' | 'commit';
export type Step = string;   // the id of a step in the run's recipe; Ship keeps build, review, you, commit
export interface RecipeStep { id: string; kind: Kind; name: string; who?: Who; words?: string; command?: string }
export type RunState = 'running' | 'needs' | 'done' | 'stopped' | 'failed';
export interface Who { runtime: string; model: string; mode: string; effort: string }   // the program of a step, as the desk's list of programs names it
export interface File { path: string; plus: number; minus: number; whole: boolean }   // whole: false when its lines could not be read (a picture, a very large file)
// One step of one round. try: how often the owner started it anew; tries: how often its agent was asked since; turns: how often in all; spent: its time at work in ms (not while Paseo was away).
// key, say, begun: the message on its way to the agent, kept word for word until it is answered, so entering again after a crash sends the same one.
export interface Part { step: Step; round: number; state: 'running' | 'needs' | 'done' | 'failed' | 'stopped'; agent?: string; try: number; tries: number; turns: number; spent: number; at: number; end?: number; words: string; out?: string; key?: string; say?: string; told?: string; begun?: boolean }   // told: what the owner answered to this step
// What the owner is asked. id: an answer names it, so an old button never answers a new question. sign: the exact changes an approval is for.
export interface Need { id: string; step: Step; kind: 'approve' | 'failed'; why: string; back: boolean; sign?: string; files?: File[]; secret?: string }
export interface Run {
  id: string; title: string; text: string; project: string; space: string; host: string; root: string; main: string;   // host: '' is this Mac; main: the project's own folder
  who: { build: Who; review: Who }; recipe?: RecipeStep[]; state: RunState; round: number; at: number; end?: number; parts: Part[]; agents: Partial<Record<string, { id: string; n: number }>>;
  cmd?: string;   // the terminal of a command at work, so Stop can end it
  from?: { agent: string; words: string }; by?: Trigger['on']; shown?: string;   // from: the agent whose finished work this run took up; by: what started it, when not the owner; shown: the mark of the changes the owner was last asked about
  need?: Need; away?: string; stopping?: boolean; sign?: string; commit?: string; why?: string; put?: boolean;   // put: it ended, and its chats are in the archive
}
// What starts a run by itself (desk/triggers.ts). A clock has its own words; a ticket brings them; an agent that is done has its chat. seen: up to when a clock was looked at.
export interface Trigger { id: string; on: 'clock' | 'ticket' | 'agent'; off?: boolean; project: string; space: string; text: string; build: string; review: string; days?: string; time?: string; seen: number; was?: Record<string, [asked: number, working: boolean]>; ran?: { at: number; run: string }; not?: { at: number; why: string } }
export interface Answer { do: 'approve' | 'back' | 'again' | 'stop'; words?: string; sign?: string }
export interface Look { status: 'busy' | 'asks' | 'still' | 'error' | 'gone'; seen: boolean; answer: string; error?: string }   // asks: it waits for a permission from the owner; answer: what it said after the message asked for
// What the engine asks the desk to do. Every one works the same for a space on another machine.
export interface Ports {
  begin(o: { key: string; agent: string; run: string; step: Step; kind?: Kind; who: Who; host: string; root: string; main: string; title: string; text: string }): Promise<void>;
  command(o: { host: string; root: string; main: string; command: string; limit: number; run: string }): Promise<{ code: number; out: string; id: string }>;
  stopCmd(o: { host: string; run: string }): Promise<void>;
  tell(o: { key: string; agent: string; text: string }): Promise<void>;
  look(o: { key: string; agent: string }): Promise<Look>;
  halt(o: { agents: string[] }): Promise<string[]>;   // the ones that run on all the same
  changes(o: { host: string; root: string }): Promise<{ sign: string; files: File[]; diff: string; secret: string }>;
  commit(o: { host: string; root: string; message: string }): Promise<string>;   // what git said when it failed, else ''
  last(o: { host: string; root: string }): Promise<{ sha: string; subject: string }>;
}

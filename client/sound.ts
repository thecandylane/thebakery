// The desk's three sounds, drawn on the one AudioContext: needs you, done, failed.
// Quiet by rule: nothing on the first look, one sound at a time, one window plays.
import type { State, Thread } from './types.ts';

export type Cue = 'needs' | 'done' | 'failed';
export const GAP = 3000;
const RANK: Record<Cue, number> = { needs: 3, failed: 2, done: 1 };
const LEAD = 'bakery.sound.lead';

export interface Note { f: number; t: number; ms: number; type?: OscillatorType; vol?: number }
// Peak around 0.22: today's 0.04 square wave is barely heard at a normal Mac volume.
export const CUES: Record<Cue, Note[]> = {
  needs: [
    { f: 880, t: 0, ms: 90, type: 'triangle', vol: 0.22 },
    { f: 1175, t: 110, ms: 140, type: 'triangle', vol: 0.24 },
  ],
  done: [
    { f: 523, t: 0, ms: 80, type: 'sine', vol: 0.2 },
    { f: 784, t: 90, ms: 160, type: 'sine', vol: 0.22 },
  ],
  failed: [
    { f: 196, t: 0, ms: 180, type: 'sawtooth', vol: 0.18 },
    { f: 147, t: 160, ms: 260, type: 'sawtooth', vol: 0.2 },
  ],
};

export function draw(ctx: BaseAudioContext, cue: Cue, t0 = ctx.currentTime): void {
  for (const n of CUES[cue]) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    const start = t0 + n.t / 1000, end = start + n.ms / 1000, peak = n.vol ?? 0.22;
    o.type = n.type ?? 'sine';
    o.frequency.value = n.f;
    g.gain.setValueAtTime(0, start);
    g.gain.linearRampToValueAtTime(peak, start + 0.012);
    g.gain.linearRampToValueAtTime(0, end);
    o.connect(g).connect(ctx.destination);
    o.start(start);
    o.stop(end);
  }
}

let hush: ReturnType<typeof setTimeout> | undefined;
export function rest(ctx: AudioContext | null): void {
  if (ctx && ctx.state === 'running' && typeof ctx.suspend === 'function') void ctx.suspend();
}
export function play(ctx: AudioContext | null, cue: Cue, on: boolean): boolean {
  if (!on || !ctx) return false;
  const go = () => {
    try { draw(ctx, cue); } catch { return false; }
    clearTimeout(hush);
    const ms = Math.max(...CUES[cue].map((n) => n.t + n.ms)) + 80;
    hush = setTimeout(() => { if (ctx.state === 'running' && typeof ctx.suspend === 'function') void ctx.suspend(); }, ms);   // a running context can keep the Mac's sound hardware awake
    return true;
  };
  if (ctx.state === 'suspended') { void ctx.resume().then(() => { if (ctx.state === 'running') go(); }); return true; }
  if (ctx.state !== 'running') return false;
  return go();
}

type Seen = { status: Thread['status']; failed: boolean; lead: string };
const told = (t: Thread) => !t.real || t.told === true;
const snap = (s: State): Map<string, Seen> => new Map(s.threads.filter(told).map((t) => [t.id, { status: t.status, failed: !!t.failed, lead: t.lead ?? '' }]));

export interface WatchOpts {
  play(cue: Cue): void;
  pulse?(ids: string[], cue: Cue): void;   // the chats the cue is for; comes even when the sound is off
  now?: () => number;
  front?: () => string | null;     // the chat open in front, or null
  focused?: () => boolean;
  lead?: () => boolean;            // this window is the one that plays
  state?: () => State;             // so a waiting needs can play when the 3 seconds end
}

// First see() is the baseline: a load, a reload, a machine coming back. Later changes pick one cue.
export function createWatch(opts: WatchOpts): { see(s: State): Cue | null } {
  let prev: Map<string, Seen> | null = null, last = -Infinity, waitNeeds = false, waitIds: string[] = [], retry: ReturnType<typeof setTimeout> | undefined;
  const now = opts.now ?? (() => Date.now());
  const focused = opts.focused ?? (() => true);
  const front = opts.front ?? (() => null);
  const lead = opts.lead ?? (() => true);
  const see = (s: State): Cue | null => {
      const next = snap(s);
      if (!prev) { prev = next; return null; }
      const found: Cue[] = [], ids: string[] = [];
      for (const t of s.threads) {
        if (!told(t)) continue;
        const was = prev.get(t.id);
        if (!was) continue;   // first told state: a load, or a machine that came back
        if (t.status === 'needs' && was.status !== 'needs') { found.push('needs'); ids.push(t.id); }
        else if (t.failed && !was.failed && !t.lead) {   // under a lead, the lead deals with it
          found.push('failed'); ids.push(t.id); }
        else if (was.status === 'working' && (t.status === 'idle' || t.status === 'done') && !t.failed && !t.lead) {
          if (!(focused() && front() === t.id)) { found.push('done'); ids.push(t.id); }
        }
        else if (t.status === 'done' && was.status !== 'done' && !t.lead) { found.push('done'); ids.push(t.id); }
      }
      prev = next;
      if (found.includes('needs')) { waitNeeds = true; waitIds = ids.filter((_, i) => found[i] === 'needs'); }
      if (waitNeeds && !s.threads.some((t) => t.status === 'needs')) { waitNeeds = false; waitIds = []; }
      const cue = waitNeeds ? 'needs' : found.length ? found.reduce((a, b) => (RANK[b] > RANK[a] ? b : a)) : null;
      const forCue = cue === 'needs' ? (ids.filter((_, i) => found[i] === 'needs').length ? ids.filter((_, i) => found[i] === 'needs') : waitIds) : ids.filter((_, i) => found[i] === cue);
      if (cue && forCue.length) opts.pulse?.(forCue, cue);   // the pulse comes even when the sound is off, and in a window that does not play
      if (!lead()) { waitNeeds = false; waitIds = []; return null; }   // the leading window told it: nothing is left over for when this one leads
      if (!cue) return null;
      const t = now();
      if (t - last < GAP) {
        if (waitNeeds && opts.state) { clearTimeout(retry); retry = setTimeout(() => see(opts.state!()), GAP - (t - last)); }
        return null;   // needs stays waiting; a done in this gap is lost
      }
      last = t;
      if (cue === 'needs') { waitNeeds = false; waitIds = []; }
      opts.play(cue);
      return cue;
  };
  return { see };
}

type Store = { getItem(k: string): string | null; setItem(k: string, v: string): void; removeItem(k: string): void };
export function makeLead(store: Store = localStorage, id = Math.random().toString(36).slice(2)) {
  return {
    claim() { try { store.setItem(LEAD, id); } catch { /* plays anyway */ } },
    drop() { try { if (store.getItem(LEAD) === id) store.removeItem(LEAD); } catch { /* gone anyway */ } },
    isLead(focused = typeof document !== 'undefined' && document.hasFocus()) {
      try {
        const who = store.getItem(LEAD);
        if (!who || who === id) return true;
        return focused;
      } catch { return true; }
    },
  };
}
const leadWin = makeLead();
export function claimLead(): void { leadWin.claim(); }
export function isLead(): boolean { return leadWin.isLead(); }
export function holdLead(): void {
  if (typeof document === 'undefined') return;
  if (document.hasFocus()) claimLead();
  addEventListener('focus', claimLead);
  addEventListener('pagehide', () => leadWin.drop());
}

export async function wavOf(cue: Cue, rate = 22050): Promise<Uint8Array> {
  const notes = CUES[cue], ms = Math.max(...notes.map((n) => n.t + n.ms)) + 40;
  const ctx = new OfflineAudioContext(1, Math.ceil(rate * ms / 1000), rate);
  draw(ctx, cue, 0);
  const buf = await ctx.startRendering();
  return encodeWav(buf.getChannelData(0), rate);
}

export function encodeWav(samples: Float32Array, rate: number): Uint8Array {
  const n = samples.length, out = new ArrayBuffer(44 + n * 2), v = new DataView(out);
  const str = (at: number, s: string) => { for (let i = 0; i < s.length; i++) v.setUint8(at + i, s.charCodeAt(i)); };
  str(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); str(8, 'WAVE'); str(12, 'fmt ');
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
  str(36, 'data'); v.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) {
    const x = Math.max(-1, Math.min(1, samples[i]!));
    v.setInt16(44 + i * 2, x < 0 ? x * 0x8000 : x * 0x7fff, true);
  }
  return new Uint8Array(out);
}

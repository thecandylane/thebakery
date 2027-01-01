// A used-up plan, told from every other error, and which program in the owner's order goes on. Pure: desk/never-stop.ts acts on it.
// Words only: Paseo's snapshot of an agent has `lastError` and no code and no reset time (agent-manager.ts: lastError = event.error).
// The shapes, and where each is from:
//   Codex   codex-rs/protocol/src/error.rs: "You’ve hit your usage limit. ... try again at 1:37 AM" or "at Dec 23rd, 2026 1:37 AM" (a curly ’),
//           "... spend cap ...", "Quota exceeded. Check your plan and billing details."
//   Grok    seen 2026-12-22 through Paseo: "Rate limited: Weekly usage limit reached. It resets in 3 days.: Buy credits ..."
//           seen 2026-12-23 through Oh My Pi, no time in it: "402 You have run out of credits or need a Grok subscription. ... (type=personal-team-blocked:spending-limit)"
//   Claude  "You've hit your session limit · resets 3pm (America/New_York)", "Claude AI usage limit reached|1760000000"
//   Gemini  gemini-cli googleQuotaErrors.ts: "You have exhausted your daily quota on this model. Your quota will reset after 19h14m47s."
export const HOUR = 3600000;
export const ORDER = ['claude', 'grok', 'omp', 'codex', 'antigravity'] as const;   // antigravity is Gemini

const SPENT = [
  /(?:hit|reached) your (?:(?:usage|session|weekly|daily|monthly|5-?hour|opus|sonnet|fable|plan)[ -])?(?:usage )?limit/i,
  /(?:usage|session|weekly|daily|monthly|5-hour) limit (?:reached|exceeded)/i,
  /out of (?:extra )?usage\b/i, /usage_?limit_?exceeded/i, /usage_pricing_required/i, /\bspend cap\b/i,
  /quota exceeded\. check your plan/i, /exhausted your (?:daily )?(?:quota|capacity)/i, /individual quota reached/i,
  /run out of credits/i, /blocked:spending-limit\b/i,
];

const MONTH = '(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*';
const UNIT: Record<string, number> = { d: 24 * HOUR, h: HOUR, m: 60000, s: 1000 };

export const hereZone = (): string => Intl.DateTimeFormat().resolvedOptions().timeZone;
const zoneOk = (z: string): boolean => { try { new Intl.DateTimeFormat('en', { timeZone: z }); return true; } catch { return false; } };
// A zone named in the words wins: "resets 3pm (America/New_York)".
export const zoneIn = (words: string): string => { const z = /\(([A-Za-z0-9_+\-]+(?:\/[A-Za-z0-9_+\-]+)+)\)/.exec(words)?.[1] ?? ''; return z && zoneOk(z) ? z : ''; };
const partsOf = (ms: number, zone: string) => {
  const o: Record<string, string> = {};
  for (const p of new Intl.DateTimeFormat('en-US', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(ms))) if (p.type !== 'literal') o[p.type] = p.value;
  return { y: +o.year!, m: +o.month!, d: +o.day!, h: +o.hour! % 24, min: +o.minute!, s: +o.second! };
};
// The instant of a wall clock in that zone. Across a daylight-saving change the offset is taken from the guess, then from the answer.
const zonedMs = (y: number, m: number, d: number, h: number, min: number, zone: string): number => {
  let t = Date.UTC(y, m - 1, d, h, min, 0);
  for (let i = 0; i < 4; i++) {
    const p = partsOf(t, zone), diff = Date.UTC(y, m - 1, d, h, min, 0) - Date.UTC(p.y, p.m - 1, p.d, p.h, p.min, p.s);
    if (!diff) return t;
    t += diff;
  }
  return t;
};
const nextDay = (y: number, m: number, d: number, zone: string) => partsOf(zonedMs(y, m, d, 12, 0, zone) + 24 * HOUR, zone);

// When the words say it comes back. `at` is when they were said: "in 3 days" and "1:37 AM" count from there.
// A clock time without a zone is read in `zone` (the machine the chat runs on); a zone named in the words wins.
export function whenOf(words: string, at = Date.now(), zone = hereZone()): number | null {
  const epoch = /limit reached\|(\d{9,11})\b/i.exec(words); if (epoch) return Number(epoch[1]) * 1000;
  const rel = /(?:resets?(?: in| after)|try again in)\s+((?:\d+\s*(?:days?|hours?|hrs?|minutes?|mins?|seconds?|secs?|[dhms])(?![a-z])[\s,]*(?:and\s+)?)+)/i.exec(words);
  if (rel) return at + [...rel[1]!.matchAll(/(\d+)\s*([dhms])/gi)].reduce((t, m) => t + Number(m[1]) * UNIT[m[2]!.toLowerCase()]!, 0);
  const m = new RegExp(`(?:try again at|resets?(?: at)?)\\s+(?:(${MONTH})\\s+(\\d{1,2})(?:st|nd|rd|th)?,?\\s+(?:(\\d{4}),?\\s+)?(?:at\\s+)?)?(\\d{1,2})(?::(\\d{2}))?\\s*([AP])\\.?M`, 'i').exec(words);
  if (!m) return null;
  const named = zoneIn(words), z = named || (zoneOk(zone) ? zone : hereZone());
  const [, month, day, year, hour, minute, half] = m, p = partsOf(at, z);
  let y = p.y, mo = p.m, d = p.d;
  if (month) { y = Number(year ?? y); mo = 'janfebmaraprmayjunjulaugsepoctnovdec'.indexOf(month.slice(0, 3).toLowerCase()) / 3 + 1; d = Number(day); }
  const h = (Number(hour) % 12) + (half!.toLowerCase() === 'p' ? 12 : 0), min = Number(minute ?? 0);
  let t = zonedMs(y, mo, d, h, min, z);
  if (t < at - 60000) {
    if (!month) { const n = nextDay(y, mo, d, z); t = zonedMs(n.y, n.m, n.d, h, min, z); }
    else if (!year) t = zonedMs(y + 1, mo, d, h, min, z);
  }
  return t;
}

// Out until when, or null: an overload, a short rate limit, a network fault, a sign-in and a refusal are not a used-up plan.
export function outOf(words: string, at = Date.now(), zone = hereZone()): number | null {
  if (!SPENT.some((r) => r.test(words))) return null;
  const until = whenOf(words, at, zone);
  if (until === null) return at + HOUR;
  return until - at < 120000 ? null : until;   // back within two minutes: that is a short wait, not a used-up plan
}

// The line went away under a chat: the Mac slept, or the network did. As Claude, Grok and Codex say it, behind the gate and without it.
const LOST = [/ERR_PROXY_TUNNEL|connect through your proxy|blocked by proxy/i, /\b(?:ENOTFOUND|EAI_AGAIN|ENETUNREACH|ENETDOWN|EHOSTUNREACH|ECONNRESET|ECONNREFUSED|ETIMEDOUT)\b/, /No network, or no such name/, /stream disconnected before completion/i, /\b(?:fetch failed|connection error|network error|socket hang up)\b/i];
// What the owner or the gate refused is no lost line: it would be refused again.
export const lostLine = (words: string): boolean => outOf(words) === null && !/did not allow|not answered yet|No answer from the owner|Too many open network/i.test(words) && LOST.some((r) => r.test(words));

// Only a chat that stopped while this desk ran, or a few minutes before. A test may shorten the few minutes.
const EARLY = (process.env.DESK_TEST && Number(process.env.NEVER_EARLY_MS)) || 300000;
export const wakes = (said: number, started: number): boolean => said >= started - EARLY;

// Entries that spend one plan are out together: Oh My Pi signed in to Grok, ChatGPT or Gemini spends theirs.
const SHARED: Record<string, string> = { 'xai-oauth': 'grok', 'openai-codex': 'codex', 'google-antigravity': 'antigravity' };
export const planOf = (runtime: string, model = ''): string => (runtime === 'omp' && SHARED[model.split('/')[0]!]) || runtime;

// How much a mode may do by itself: 0 plan or read only, 1 asks, 2 edits, 3 judges for itself, 4 everything.
const RIGHTS: Record<string, Record<string, number>> = {
  claude: { plan: 0, default: 1, acceptEdits: 2, auto: 3, bypassPermissions: 4 },
  codex: { auto: 2, 'auto-review': 3, 'full-access': 4 },
  omp: { ask: 1, write: 2, full: 4 },
  antigravity: { plan: 0, default: 1, 'accept-edits': 2, auto: 3, 'full-access': 4 },
  grok: { plan: 0, ask: 0, default: 1 },
};
export const rightsOf = (runtime: string, mode: string): number => RIGHTS[runtime]?.[mode] ?? (mode === 'plan' ? 0 : 1);   // unknown: it asked

// The mode the next program goes on with: the most it may without more rights than before, and plan stays plan. null: none fits.
export function modeFor(rights: number, runtime: string, modes: string[]): string | null {
  if (!modes.length) return rights ? '' : null;   // a program without modes asks through Paseo, and cannot be kept to a plan
  const fit = modes.map((m) => ({ m, r: RIGHTS[runtime]?.[m] ?? (m === 'plan' ? 0 : m === 'default' ? 1 : 9) })).filter((x) => x.r <= rights && (rights || x.m === 'plan')).sort((a, b) => b.r - a.r);
  return fit[0]?.m ?? null;
}

// A helper that works without asking, because its folder was locked when it started: metadata, or a label once it went on fresh. While the mark stands the plugin starts that chat behind the fence, also after
// the folder was opened. The desk takes it away together with the mode (desk/helper-auto.ts).
export const AUTO = 'bakery.auto';
export const inAuto = (a: any): boolean => !!(a?.metadata?.[AUTO] || a?.labels?.[AUTO]);
export const baseOf = (program: unknown): string => String(program ?? '').split('/')[0]!;
// What a chat may do now. bakery.read: a workflow's plan or review chat (flows.ts). It only reads, whatever mode it runs in, so it moves in plan mode or not at all.
// Codex has no mode below "edits by itself", so a helper there that was started to ask counts as one that asks: no other program takes it for more.
export function rightsNow(a: any): number {
  if (a.labels?.['bakery.read'] || (a.features ?? []).some((f: any) => /plan/i.test(String(f.id)) && f.value === true)) return 0;
  const r = rightsOf(baseOf(a.provider), String(a.currentModeId ?? ''));
  return r === 2 && (a.metadata?.['bakery.helper'] || a.labels?.['bakery.helper']) && !inAuto(a) ? 1 : r;
}
// The mode in which a program asks most and still works. null: none is known to ask.
const SKIP = new Set(['auto', 'full', 'full-access', 'bypassPermissions', 'dontask']);
export function askingOf(runtime: string, modes: string[] = Object.keys(RIGHTS[runtime] ?? { default: 1 })): string | null {
  const known = RIGHTS[runtime]; if (modes.includes('default')) return 'default';
  return (known ? modes.filter((m) => known[m] === 1 || known[m] === 2).sort((a, b) => known[a]! - known[b]!)[0] : modes.find((m) => !SKIP.has(m))) ?? null;
}

export interface Step { runtime: string; on: boolean; model?: string; effort?: string }
export interface Kind { runtime: string; model: string; models: string[]; modes: string[]; efforts: Record<string, { list: string[][]; now: string }> }
export interface Turn { runtime: string; model: string; effort: string; mode: string; plan: string }

// Every entry that could take the chat on this machine, in the owner's order, whether it is out or not.
export function fitting(o: { order: Step[]; kinds: Kind[]; rights: number; fence?: (runtime: string) => boolean }): Turn[] {
  return o.order.flatMap((step) => {
    const k = step.on && (!o.fence || o.fence(step.runtime)) ? o.kinds.find((x) => x.runtime === step.runtime) : undefined; if (!k) return [];
    const mode = modeFor(o.rights, k.runtime, k.modes); if (mode === null) return [];
    const model = step.model && k.models.includes(step.model) ? step.model : k.model, e = k.efforts[model];
    return [{ runtime: k.runtime, model, effort: step.effort && e?.list.some(([id]) => id === step.effort) ? step.effort : e?.now ?? '', mode, plan: planOf(k.runtime, model) }];
  });
}

export const isOut = (out: Record<string, number>, plan: string, now = Date.now()): boolean => (out[plan] ?? 0) > now;

// The next one: not out, and not tried for this request.
export const nextOf = (fit: Turn[], out: Record<string, number>, tried: string[] = [], now = Date.now()): Turn | null => fit.find((t) => !tried.includes(t.runtime) && !isOut(out, t.plan, now)) ?? null;

// The first reset among these plans, or null: nothing here comes back by itself.
export function firstReset(plans: string[], out: Record<string, number>, now = Date.now()): number | null {
  const t = plans.map((p) => out[p] ?? 0).filter((x) => x > now);
  return t.length ? Math.min(...t) : null;
}

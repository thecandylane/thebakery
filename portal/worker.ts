// The free model behind the portal: answers POST /try/chat, to the page at ORIGIN and nothing else. It keeps and logs no text; the page sends the short history each time.
// Which provider and which model is a setting (vars in model.jsonc). TURNSTILE_SECRET is a secret of the host, never in a file here.
const TURNS = 10, HOUR = 3600_000, TOKENS = 300, LONG = 1000, PAST = 6, BODY = 32 * 1024;
const RULES = 'You answer in a sample of The Bakery, a desk for coding agents. You have no tools and see no files or projects: never claim to have done something. Answer in a few short sentences of plain text.';

type Said = { role: 'user' | 'assistant' | 'system'; content: string };
type Env = {
  ORIGIN: string; PROVIDER: string; MODEL: string; TURNSTILE_SECRET: string;
  AI: { run(model: string, ask: object): Promise<any> };
  VISITS: { idFromName(name: string): unknown; get(id: unknown): { fetch(url: string, o: RequestInit): Promise<Response> } };
};
const PROVIDERS: Record<string, (env: Env, messages: Said[]) => Promise<string>> = {
  'workers-ai': async (env, messages) => {
    const r = await env.AI.run(env.MODEL, { messages, max_completion_tokens: TOKENS, chat_template_kwargs: { enable_thinking: false } });
    return String(r?.choices?.[0]?.message?.content ?? r?.response ?? '').trim();
  },
};
const no = (status: number, why: string) => Response.json({ why }, { status });
const late = (ms: number) => new Promise<never>((_, bad) => setTimeout(() => bad(new Error('late')), ms));

// The body, or null as soon as it is over the limit: no more of it is read.
async function read(request: Request): Promise<string | null> {
  let text = '', size = 0; const words = new TextDecoder(), from = request.body?.getReader();
  for (;;) {
    const p = await from?.read(); if (!p || p.done) return text + words.decode();
    size += p.value.length; if (size > BODY) { await from!.cancel(); return null; }
    text += words.decode(p.value, { stream: true });
  }
}
// One visitor, as a keyed hash: the address itself is not kept. An IPv6 line has a whole /64, so that counts as one.
export async function visitor(address: string, secret: string): Promise<string> {
  let a = address;
  if (a.includes(':')) { const [l = '', r] = a.split('::'), left = l.split(':').filter(Boolean), right = (r ?? '').split(':').filter(Boolean); a = [...left, ...Array(Math.max(0, 8 - left.length - right.length)).fill('0'), ...right].slice(0, 4).map((x) => parseInt(x, 16).toString(16)).join(':'); }
  const bytes = (s: string) => new TextEncoder().encode(s), key = await crypto.subtle.importKey('raw', bytes(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return [...new Uint8Array(await crypto.subtle.sign('HMAC', key, bytes(`visitor ${a}`)))].map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function chat(request: Request, env: Env): Promise<Response> {
  if (request.method !== 'POST') return new Response(null, { status: 405, headers: { Allow: 'POST, OPTIONS' } });
  const raw = await read(request); if (raw === null) return no(413, 'long');
  let b: any; try { b = JSON.parse(raw); } catch { return no(400, 'down'); }
  const past = b?.past ?? [], fine = (t: unknown) => typeof t === 'string' && !!t.trim();
  if (!fine(b?.said) || !Array.isArray(past) || past.length > PAST || !past.every((p) => fine(p?.text) && ['user', 'assistant'].includes(p.role))) return no(400, 'down');
  if ([b.said, ...past.map((p) => p.text)].some((t) => t.length > LONG)) return no(413, 'long');

  if (typeof b.token !== 'string' || !b.token || b.token.length > 2048) return no(403, 'proof');
  try {
    const r = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', body: new URLSearchParams({ secret: env.TURNSTILE_SECRET, response: b.token }), signal: AbortSignal.timeout(10000) });
    const p = await r.json() as { success?: boolean; action?: string; hostname?: string };
    if (!p.success || p.action !== 'chat' || p.hostname !== new URL(env.ORIGIN).hostname) return no(403, 'proof');
    // Counted before the model is asked: a try that fails there counts too, else it could be asked without end.
    const who = await visitor(request.headers.get('CF-Connecting-IP') ?? '', env.TURNSTILE_SECRET);
    const turn = await env.VISITS.get(env.VISITS.idFromName('all')).fetch('https://visits/', { method: 'POST', body: who });
    if (turn.status === 429) return no(429, 'hour');
    if (!turn.ok) return no(503, 'down');
    const messages: Said[] = [{ role: 'system', content: RULES }, ...past.map((p) => ({ role: p.role, content: p.text })), { role: 'user', content: b.said }];
    const text = await Promise.race([PROVIDERS[env.PROVIDER]!(env, messages), late(25000)]);
    return text ? Response.json({ text }) : no(503, 'down');
  } catch (e) { return /\b3036\b|daily free allocation/.test(String((e as Error)?.message)) ? no(429, 'day') : no(503, 'down'); }
}

export default {
  // Another page is refused before anything is read or asked, and so is a call that names no page. The browser's own question ahead of a call (OPTIONS) is answered here too: it costs no turn.
  async fetch(request: Request, env: Env): Promise<Response> {
    if (new URL(request.url).pathname !== '/try/chat') return new Response(null, { status: 404 });
    if (request.headers.get('Origin') !== env.ORIGIN) return new Response(null, { status: 403 });
    const r = request.method === 'OPTIONS' ? new Response(null, { status: 204, headers: { 'Access-Control-Allow-Methods': 'POST', 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Max-Age': '86400' } }) : await chat(request, env);
    r.headers.set('Access-Control-Allow-Origin', env.ORIGIN); r.headers.set('Vary', 'Origin');
    return r;
  },
};

// Who had a turn in the last hour, for all visitors in one place: the host's own limiter counts 10 or 60 seconds only, and each of its places apart. A turn is forgotten after its hour.
type Rows = { toArray(): Record<string, any>[] };
type State = { storage: { sql: { exec(q: string, ...v: unknown[]): Rows }; getAlarm(): Promise<number | null>; setAlarm(at: number): Promise<void> } };
export class Visits {
  s: State['storage'];
  constructor(state: State) { this.s = state.storage; this.s.sql.exec('CREATE TABLE IF NOT EXISTS turns (who TEXT, at INTEGER)'); }
  async fetch(request: Request): Promise<Response> {
    const who = await request.text(), now = Date.now();
    this.s.sql.exec('DELETE FROM turns WHERE at <= ?', now - HOUR);
    if (this.s.sql.exec('SELECT count(*) AS n FROM turns WHERE who = ?', who).toArray()[0]!.n >= TURNS) return new Response(null, { status: 429 });
    this.s.sql.exec('INSERT INTO turns VALUES (?, ?)', who, now);
    if (await this.s.getAlarm() === null) await this.s.setAlarm(now + HOUR);
    return new Response(null, { status: 204 });
  }
  async alarm(): Promise<void> {
    this.s.sql.exec('DELETE FROM turns WHERE at <= ?', Date.now() - HOUR);
    const next = this.s.sql.exec('SELECT min(at) AS at FROM turns').toArray()[0]!.at;
    if (next !== null) await this.s.setAlarm(next + HOUR);
  }
}

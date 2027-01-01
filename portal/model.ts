// The one place where a model answers a visitor: it asks worker.ts at its own address, and that asks the model. Every sentence about it stands here.
export const HOSTED = 'Message a free hosted model';   // in the empty message box (build.ts)
const LONG = 1000, PAST = 6;   // the same as in worker.ts
const WHY: Record<string, string> = {
  hour: '10 messages an hour. Try again later.',
  day: 'The free model is used up for today.',
  long: `Too long: ${LONG} characters at most.`,
  proof: 'The robot check did not pass.',
  down: 'The model does not answer now.',
};
declare const SITE_KEY: string, MODEL_URL: string;   // build.ts puts them in: Turnstile's public key of our address, and where worker.ts is
type Turnstile = { render(at: HTMLElement, o: Record<string, unknown>): string; remove(id: string): void };
const turnstile = () => (globalThis as { turnstile?: Turnstile }).turnstile;

// A proof is good for one message. Its script comes with the first one, and shows itself only when it wants a press.
async function proof(): Promise<string> {
  if (!turnstile()) await new Promise((r, no) => {
    const s = document.createElement('script'); s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'; s.onload = r; s.onerror = () => { s.remove(); no(new Error()); };
    document.head.append(s);
  });
  const at = document.createElement('div'); at.style.cssText = 'position:fixed;left:50%;top:40%;transform:translateX(-50%);z-index:99999'; document.body.append(at);
  let id = '';
  try {
    return await new Promise<string>((r, no) => {
      const bad = () => no(new Error()); setTimeout(bad, 60000);
      id = turnstile()!.render(at, { sitekey: SITE_KEY, action: 'chat', appearance: 'interaction-only', retry: 'never', callback: r, 'error-callback': () => { bad(); return true; }, 'timeout-callback': bad, 'unsupported-callback': bad });
    });
  } finally { if (id) turnstile()!.remove(id); at.remove(); }
}

const talks: Record<string, { role: 'user' | 'assistant'; text: string }[]> = {};
export async function model(chat: string, said: string): Promise<string> {
  if (said.length > LONG) return WHY.long!;   // the server says so too: this only saves the way there
  const past = talks[chat] ??= [];
  let token = ''; try { token = await proof(); } catch { return WHY.proof!; }
  try {
    const r = await fetch(`${MODEL_URL}/try/chat`, { method: 'POST', credentials: 'omit', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token, said, past: past.slice(-PAST) }), signal: AbortSignal.timeout(40000) });
    const a = await r.json() as { text?: string; why?: string };
    if (!r.ok || !a.text) return WHY[a.why ?? ''] ?? WHY.down!;
    past.push({ role: 'user', text: said }, { role: 'assistant', text: a.text.slice(0, LONG) });
    return a.text;
  } catch { return WHY.down!; }   // also a host that is out of calls for the day: its answer is no JSON
}

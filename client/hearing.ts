// Whether the chat bars have a microphone, and what stands between a press and it: with the Bakery's own engine the speech model is fetched once, after a yes (desk/speech.ts). One answer for all bars of the page; while the model comes it is asked again.
import { post } from './live-bridge.ts';

export interface Hear { mic: boolean; need?: 'ask' | 'off' | 'coming' | 'failed'; of?: number; mb?: number; text?: string }
let now: Hear | null = null, asked: Promise<Hear> | null = null, timer: ReturnType<typeof setTimeout> | undefined;
const ears = new Set<(h: Hear) => void>();
const tell = (h: Hear): Hear => { now = h; clearTimeout(timer); if (h.need === 'coming') timer = setTimeout(() => { if (ears.size) void fresh(); else now = null; }, 2000); for (const f of ears) f(h); return h; };
export const fresh = (): Promise<Hear> => (asked ??= fetch('/live/can').then((r) => r.json()).then((d) => (typeof d.mic === 'boolean' ? { ...d, mic: d.mic && typeof MediaRecorder === 'function' } as Hear : now ?? { mic: false }), () => now ?? { mic: false }).then((h) => { asked = null; return tell(h); }));
export function hearing(f: (h: Hear) => void): () => void { ears.add(f); if (now) f(now); else void fresh(); return () => { ears.delete(f); }; }
// "Get it", or a press after it did not come
export async function getModel(): Promise<Hear> { const r = await post('dictate', { get: true }); return tell(r.ok && r.data ? r.data as Hear : { ...(now ?? { mic: true }), need: now?.need === 'ask' ? 'ask' : 'failed', text: r.error ?? 'The speech model did not come. Try again.' }); }

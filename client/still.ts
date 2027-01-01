// The still state of the page: nothing on the desk moves, and what moved is drawn again only when what it shows changes. It holds under the
// system's Reduce motion and while low power is on. Every part that moves asks here (stillQuery reads like the media query it stands for), and the
// page's CSS reads html.still. Low power also sets html.low-power: no blur on the glass, and the polls of what is not on the screen wait.
//
// Low power is settings.power: 'on', 'off', or 'auto' (the default), which follows this Mac: on while it runs on battery or its own low power mode
// is on. The desk's server reads that from pmset (/live/power). The page asks again at once when the plug goes in or out (the app's 'desk-power',
// or the browser's battery), when it comes back to the front, and every 20 seconds while it is seen, for the Mac's own switch.
export type PowerMode = 'auto' | 'on' | 'off';
export const POWER_MODES: readonly PowerMode[] = ['auto', 'on', 'off'];

const ev = typeof EventTarget === 'function' ? new EventTarget() : null;
let mq: MediaQueryList | null | undefined, mode: PowerMode = 'auto', mac = { battery: false, low: false }, told = '', wired = false;
// A window page of the desk (an iframe of its own origin) has no settings of its own: it reads the desk's page, and hears when that changes.
let host: HTMLElement | null | undefined;
const desk = (): HTMLElement | null => {
  if (host !== undefined) return host;
  try { host = typeof window === 'object' && window.parent !== window ? window.parent.document.documentElement : null; } catch { host = null; }
  if (host) new MutationObserver(changed).observe(host, { attributes: true, attributeFilter: ['class'] });
  return host;
};
const reduce = (): MediaQueryList | null => {   // asked anew each time, heard from the first
  const m = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null;
  if (mq === undefined) { mq = m; mq?.addEventListener?.('change', changed); }
  return m;
};

export const lowPower = (): boolean => (desk() ? desk()!.classList.contains('low-power') : mode === 'on' || (mode === 'auto' && (mac.battery || mac.low)));
export const still = (): boolean => !!reduce()?.matches || lowPower() || !!desk()?.classList.contains('still');
export const stillQuery = {
  get matches(): boolean { return still(); },
  addEventListener(_t: 'change', f: () => void): void { ev?.addEventListener('change', f); },
  removeEventListener(_t: 'change', f: () => void): void { ev?.removeEventListener('change', f); },
};

// Tells every part that reads the state, once for each change, and marks the page for its CSS.
function changed(): void {
  const r = typeof document === 'object' ? document.documentElement : null;
  r?.classList.toggle('still', still());
  r?.classList.toggle('low-power', lowPower());
  const now = `${still()} ${lowPower()}`;
  if (now === told) return;
  told = now;
  ev?.dispatchEvent(new Event('change'));
}

// A look that comes again every `ms`; once a second at most while low power is on.
export function again(ms: number, look: () => void): void {
  const go = (): void => { setTimeout(go, lowPower() ? Math.max(1000, ms) : ms); look(); };
  setTimeout(go, ms);
}

// What this Mac says of its power; only 'auto' needs it.
async function ask(): Promise<void> {
  if (mode !== 'auto' || typeof fetch !== 'function') return;
  try {
    const r = await fetch('/live/power');
    if (!r.ok) return;
    const d = await r.json();
    mac = { battery: d?.battery === true, low: d?.low === true };
  } catch { /* no desk server: as on AC */ }
  changed();
}

// The settings' choice. The first call also starts listening to this Mac.
export function setPowerMode(m: PowerMode): void {
  mode = POWER_MODES.includes(m) ? m : 'auto';
  reduce();
  changed();
  void ask();
  if (wired || typeof document !== 'object') return;
  wired = true;
  document.addEventListener('desk-power', () => { void ask(); });   // the app: the plug went in or out (desk/app.mjs)
  document.addEventListener('visibilitychange', () => { if (!document.hidden) void ask(); });
  (navigator as Navigator & { getBattery?: () => Promise<EventTarget> }).getBattery?.().then((b) => b.addEventListener('chargingchange', () => { void ask(); }), () => {});
  setInterval(() => { if (!document.hidden) void ask(); }, 20000);
}
if (typeof document === 'object') changed();   // any page: html.still under Reduce motion from the start

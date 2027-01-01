// Asked once as the page starts: does this Bakery want the guide of the first run? On one in use the desk says no from its own small file, before it asks the engine anything.
// While the engine is missing or still starting the guide stands on the empty page, and this waits: there is no desk to show yet.
// It answers whether this Bakery is new: one that began with the guide.
export async function firstRun(): Promise<boolean> {
  try {
    const old = Object.keys(localStorage).some((k) => k.startsWith('bakery.')), r = await fetch(`/live/first${old ? '?old=1' : ''}`);
    if (!r.ok) return false;
    const d = await r.json(); if (d.show !== true) return d.fresh === true;
    await (await import('./first-run.ts')).open(d);
    return d.fresh === true || (await (await fetch('/live/first')).json()).fresh === true;   // with the engine away it is known only now
  } catch { /* no desk server, or an older one: the desk starts as ever */ return false; }
}
// A new Bakery starts calm: the sea and the sidebar, and no window open until somebody opens one. A desk that is laid out already keeps its layout: this is only where a window stands before that.
export const calm = (windows: { start: string }[]): void => { for (const w of windows) if (w.start === 'open') w.start = 'closed'; };

// The rest of the kit's makers (kit.ts), with their sheet kit.choice.css: apart for the same reason, a phone's first load.
import { h } from './el.ts';
import { rove } from './kit.ts';

// A choice: one of a few that each need a line of their own. An option is its key, its picture, its name, a note and how it stands (`good`: in green). Used like a toggle bar. pics: tiles, each picture (as wide as its tile) over its name.
export interface Pick { k: string; pic?: Node; name: string; note?: string; state?: string; good?: boolean }
export function picks(label: string, prefix: string, options: readonly Pick[], now: string, pick: (key: string) => void, pics = false): { el: HTMLElement; set(now: string): void } {
  const all = options.map((o) => {
    const b = h('button', { class: 'k-pick', type: 'button', role: 'radio', 'data-k': prefix + o.k }, ...(o.pic ? [o.pic] : []), h('span', { class: 'k-nm' }, o.name),
      ...(o.note ? [h('span', { class: 'k-nt' }, o.note)] : []), ...(o.state ? [h('span', { class: `k-st${o.good ? ' good' : ''}` }, o.state)] : []));
    b.addEventListener('click', () => { set(o.k); pick(o.k); });
    return [o.k, b] as const;
  });
  const box = h('div', { class: pics ? 'k-picks pics' : 'k-picks', role: 'radiogroup', 'aria-label': label }, ...all.map(([, b]) => b));
  const set = (to: string) => { for (const [k, b] of all) b.setAttribute('aria-checked', String(k === to)); rove(box); };
  set(now);
  box.addEventListener('keydown', (e) => {   // they stand under each other: up and down, left and right too
    const rows = all.map(([, b]) => b), i = rows.indexOf(e.target as HTMLButtonElement), n = rows.length, to = { ArrowDown: i + 1, ArrowRight: i + 1, ArrowUp: i - 1 + n, ArrowLeft: i - 1 + n, Home: 0, End: n - 1 }[e.key];
    if (i < 0 || to === undefined || e.metaKey || e.ctrlKey || e.altKey) return;
    e.preventDefault(); const k = all[to % n]![0], b = rows[to % n]!; b.focus({ preventScroll: true }); b.click();
    if (!b.isConnected) document.querySelector<HTMLElement>(`.k-picks [data-k="${prefix}${k}"]`)?.focus({ preventScroll: true });   // choosing drew it again
  });
  return { el: box, set };
}

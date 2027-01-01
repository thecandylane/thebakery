// The "Go on fresh" row, and the same offer when the ring is red. Nowhere else. Not on the phone, not on a workflow run.
import { bake } from './bake-icons.ts';
import { onPhone } from './el.ts';
import { bakerId } from './live.ts';
import { runOf } from './store.ts';
import { compacts } from './compact.ts';
import type { Part } from './menu.ts';

export const goLabel = (busy: boolean): string => (busy ? 'after this turn' : 'Go on fresh');

export function mayGo(id: string, o: { baker?: string; phone?: boolean; run?: string } = {}): boolean {
  return !!id && id !== (o.baker ?? bakerId()) && !(o.phone ?? onPhone()) && !o.run;
}

// Only the page that pressed goes over, and only until the page is reloaded.
const pressed = new Set<string>();
export function markPressed(id: string): void { pressed.add(id); }
export function unmarkPressed(id: string): void { pressed.delete(id); }
export function takeFresh(from: string, id: string | undefined, nav: (id: string) => void): void {
  if (!id || !pressed.has(from)) return;
  pressed.delete(from);
  nav(id);
}

interface Reply { ok: boolean; error?: string; data?: { id?: string; said?: string; wait?: boolean } }
function gofreshOf(): ((id: string) => Promise<Reply>) | undefined {
  const bakery = (globalThis as { bakery?: { agents?: { gofresh?: unknown } } }).bakery;
  const fn = bakery?.agents?.gofresh;
  return typeof fn === 'function' ? fn as (id: string) => Promise<Reply> : undefined;
}

export function goRow(id: string, busy: boolean, open: (id: string) => void, run?: string): Part | null {
  if (!mayGo(id, { run })) return null;
  return {
    id: 'go-fresh', label: goLabel(busy), icon: bake('branch'),
    run(row) {
      if (busy) return false;
      const lb = row.querySelector('.k-lb');
      row.setAttribute('disabled', '');
      markPressed(id);
      void gofreshOf()?.(id).then((r) => {
        row.removeAttribute('disabled');
        if (!r?.ok) { unmarkPressed(id); if (lb) lb.textContent = r?.error ?? 'failed'; return; }
        if (r.data?.id) { takeFresh(id, r.data.id, open); return; }
        if (r.data?.said && lb) lb.textContent = r.data.said;
      });
      return false;
    },
  };
}

// Compact: any chat whose program knows /compact, on the phone too. Not a workflow run, whose next answer the run reads, nor the Baker.
export function mayCompact(id: string, program: string, run?: string): boolean {
  return !!id && id !== bakerId() && !run && (runOf(id)?.compact?.can ?? compacts(program));
}

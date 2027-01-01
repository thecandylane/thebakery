// The panel beside a model or a design: the fields of what is chosen. A field is taken with Enter or when one leaves it; Escape puts back what was.
import { el } from './window.ts';

export const value = (s: string): number | null => { const v = Number(s.trim().replace(',', '.').replace(/\s*(mm|°|%|px)$/, '')); return s.trim() && Number.isFinite(v) ? v : null; };
export function numbers(box: HTMLElement, o: { paint(): void; focus(): void }) {
  let drawn = '', of = '', swapping = false;   // swapping: a field that is taken out of the page while new ones come has not been left by its owner
  return {
    field(k: string, label: string, now: string, take: (s: string) => void, cls = ''): HTMLInputElement {
      const f = el('input', { class: `k-find sm${cls}`, 'data-n': k, 'aria-label': label, value: now, spellcheck: 'false', autocomplete: 'off', maxlength: '200' }) as HTMLInputElement; let was = now; const done = () => { if (f.value !== was) { was = f.value; take(f.value); } };
      f.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); done(); f.defaultValue = f.value; drawn = ''; o.paint(); f.select(); } else if (e.key === 'Escape') { e.preventDefault(); f.value = was; o.focus(); } }); f.addEventListener('blur', () => { if (swapping) return; done(); drawn = ''; o.paint(); }); return f;
    },
    // now: all that is shown, as one word; whose: what is chosen. Nothing chosen: no rows. One who types is left alone.
    draw(now: string, whose: string, rows: (() => HTMLElement[]) | null): void {
      box.hidden = !rows; if (!rows) { drawn = of = ''; return; } if (now === drawn) return;
      const at = document.activeElement as HTMLInputElement | null, k = box.contains(at) ? at!.closest<HTMLElement>('[data-n]')?.dataset.n : undefined, same = of === whose, typed = k && at!.matches('input') ? at! : null; if (typed && same && typed.value !== typed.defaultValue) return; drawn = now; of = whose;
      const held = typed && [typed.selectionStart!, typed.selectionEnd!, typed.value.length] as const; swapping = true; box.replaceChildren(...rows()); swapping = false;
      if (k) { const f = box.querySelector<HTMLInputElement>(`[data-n="${k}"]`); (f?.matches('input, button') ? f : f?.querySelector<HTMLElement>('button[aria-checked="true"], button'))?.focus({ preventScroll: true }); if (f?.matches('input') && held && same) { if (held[1] - held[0] === held[2]) f.select(); else f.setSelectionRange(held[0], held[1]); } }
    },
  };
}

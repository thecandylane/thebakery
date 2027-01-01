// The Rules row of an agent's menu: what the owner said in that chat that still stands (desk/rules.ts). The list itself is rules-list.ts.
// Not on the phone: the list stays with the desk.
import { onPhone } from './el.ts';
import { bake } from './bake-icons.ts';
import { unloaded } from './menu.ts';
import type { Menu, Row } from './menu.ts';
import type { Rules } from './rules-list.ts';

// Always in the menu, also with no rule yet: the first one can be written by hand.
export function rulesRow(id: string, count: number, menu: () => Menu | null): Row | null {
  if (onPhone()) return null;
  return {
    id: 'rules', label: 'Rules', ...(count ? { note: String(count) } : {}), icon: bake('file'), more: true,
    run: (row) => {
      void fetch(`/live/rules?id=${encodeURIComponent(id)}`).then((r) => (r.ok ? r.json() : null), () => null).then((got: Rules | null) => { if (got) return import('./rules-list.ts').then((x) => x.rulesList(menu(), id, got), () => unloaded(row)); });
      return false;
    },
  };
}

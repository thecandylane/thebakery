import { bake } from './bake-icons.ts';
import type { Menu, Row } from './menu.ts';
import type { Project } from './types.ts';

// Keep Undo in the open menu. Its original row may already be inside Other.
export function sidebarOption(p: Project, menu: () => Menu | null, owner: boolean): Row {
  const edit = (make: boolean) => (row: HTMLElement) => {
    const m = menu();
    row.setAttribute('disabled', '');
    void (window as any).bakery.repos.sidebar(p, make).then((r: { ok: boolean; error?: string }) => {
      if (!r.ok) {
        row.removeAttribute('disabled');
        row.querySelector('.k-lb')!.textContent = r.error ?? 'Try again';
      } else if (make) m?.close(true);
      else m?.set([{ head: p.title ?? p.id }, { id: 'undo-sidebar', label: 'Undo', run: edit(true) }]);
    });
    return false;
  };
  return { id: 'sidebar', label: owner ? 'Remove from sidebar' : 'Make project', icon: bake('folder'), run: edit(!owner) };
}

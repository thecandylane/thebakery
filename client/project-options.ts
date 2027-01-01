// The options of a project: one list, wherever it stands (options.ts has those of an agent). By itself, for it brings the desk's actions, and the phone has no use for them.
import { find, run as act, spaceable } from './actions.ts';
import { bake } from './bake-icons.ts';
import { blank } from './live.ts';
import type { Menu, Part, Row } from './menu.ts';
import { bridge, copy, shellNow, wrong } from './options.ts';
import type { Reply } from './options.ts';
import { outsideRow } from './outside-menu.ts';
import { sidebarOption } from './sidebar-option.ts';
import { getState } from './store.ts';
import { far } from './types.ts';

export function projectOptions(id: string, menu: () => Menu | null): Part[] {
  const s = getState(), p = s.projects.find((x) => x.id === id), space = `${id}-main`, sh = shellNow();
  let sure = false;
  if (!p || !sh) return [];
  const room = p.path ? outsideRow(space, p.title ?? id, menu, () => menu()?.set(projectOptions(id, menu))) : null;
  const start = async (row: HTMLElement) => {
    const idle = s.threads.find((t) => t.space === space && blank.has(t.id));   // one nobody wrote to yet is as good as a new one
    row.setAttribute('disabled', '');
    const r: Reply = idle ? { ok: true, data: { id: idle.id } } : await bridge().agents.create({ project: id, space });
    if (!r.ok) { wrong(row, r); return; }
    menu()?.close(); sh.nav('thread', r.data.id);
  };
  const kind = (k: string, label: string): Row => ({ id: k, label, icon: bake(k), run: () => sh.open(id, k) });
  return [
    { id: 'agent', label: 'New agent', icon: bake('agent'), run: (row) => { void start(row); return false; } }, kind('term', 'New terminal'), kind('edit', 'Editor'), kind('diff', 'Diff'), kind('web', 'Browser'), kind('services', 'Services'), kind('lab', 'Lab'), '-',   // of another machine: its shells run there
    ...(sh.popout ? [{ id: 'window', label: 'Open in its own window', icon: bake('window'), run: () => sh.popout!(id) }] : []),
    ...(sh.act && spaceable(id) ? [{ id: 'worktree', label: 'New worktree', icon: bake('branch'), run: () => sh.act!('space.add', { project: id }) }] : []), '-',
    ...(room ? [room, '-'] as Part[] : []),
    ...(p.path && !far(p) ? [{ id: 'finder', label: 'Show in Finder', icon: bake('folder'), run: (row: HTMLElement) => { void bridge().reveal(space).then((r: Reply) => { if (r.ok) menu()?.close(true); else wrong(row, r); }); return false; } }] : []), ...(p.path ? [{ id: 'copy-path', label: 'Copy path', icon: bake('copy'), run: copy(p.path) }] : []),
    ...(p.path && s.sidebar ? ['-', sidebarOption(p, menu, s.sidebar.home[id] === id)] as Part[] : p.path && find('project.remove')?.when?.() ? ['-', { id: 'remove', label: 'Remove', icon: bake('archive'), run: (row: HTMLElement) => {   // asked once more: agents at work in it end
      if (!sure) { sure = true; const n = s.threads.filter((t) => t.project === id && (t.status === 'working' || t.status === 'needs')).length; row.querySelector('.k-lb')!.textContent = n ? `Remove? ${n} working` : 'Remove? Files stay'; return false; }
      row.setAttribute('disabled', '');
      void act('project.remove', { project: id }).then((r) => { if (r.ok) menu()?.close(true); else wrong(row, { ok: false, error: r.text }); });
      return false;
    } }] as Part[] : []),
  ];
}

import { bake, hasBake } from './bake-icons.ts';
import type { Kind } from './chat-bar.ts';
import type { Menu, Part } from './menu.ts';
import { post } from './live-bridge.ts';

export async function smallJobsMenu(menu: Menu | null, kinds: Kind[], back: () => void, error: (text: string) => void) {
  if (!menu) return;
  const book = await fetch('/live/never').then((r) => r.ok ? r.json() : null, () => null);
  if (!book) { error('Could not read Small jobs'); return; }
  const chosen: string = book.small ?? '';
  const save = (small: string) => {
    void post('never', { small }).then((r) => { if (r.ok) menu.close(true); else error(r.error ?? 'Could not save Small jobs'); });
    return false;
  };
  const options: Part[] = [
    { id: 'small-back', label: 'Small jobs', icon: bake('agent'), run: () => { back(); return false; } },
    '-',
    { id: 'small-same', label: 'Same as the chat', on: !chosen, run: () => save('') },
  ];
  if (chosen && !kinds.some((k) => k.models.some((m) => chosen === k.runtime + '/' + m))) {
    options.push({ id: 'small-away', label: chosen, note: 'Not here', on: true, off: true });
  }
  for (const k of kinds) {
    if (!k.models.length) continue;
    options.push({ head: k.label, icon: bake(hasBake(k.runtime) ? k.runtime : 'agent') });
    for (const m of k.models) {
      const value = k.runtime + '/' + m;
      options.push({ id: 'small-' + value, label: k.names[m] ?? m, on: value === chosen, run: () => save(value) });
    }
  }
  menu.set(options, kinds.reduce((n, k) => n + k.models.length, 0) > 10 ? 'Find a model' : undefined);
}

// What the Keys window says and shows, apart from its page (keys.ts), so a check can read it with no DOM.
export interface Told { slot?: string; state?: string; kept?: string; works?: string }
// a slot as the engine names it (engine/server/key-makers.json): its maker, its program, whether those words are only proposed, whether it stands before the search, and the models it runs in place of Claude's
export interface Slot { slot: string; held: boolean; projects: string[]; maker?: string; name?: string; proposed?: boolean; first?: boolean; runs?: string[] }
export interface Listed { slots?: Slot[]; projects?: { id: string; title?: string; path: string }[]; error?: string }

export const SAYS = {
  title: 'Keys', enter: 'Enter key', replace: 'Replace', remove: 'Remove', projects: 'Projects on this key', browser: 'Enter keys in The Bakery app.',
};
// the maker's and program's names put in: the owner's words for Anthropic and Claude Code
export const only = (name: string) => `${name} only, behind the fence. Never on your plan.`;
// how the app says the key is -> the word of the row, and whether that is good or bad. A key the engine has not yet tried has no word.
export function stateOf(k: Told, maker = 'Anthropic'): [string, string] {
  if (k.state === 'again') return ['Enter it again', 'bad'];
  if (k.state !== 'here') return ['Not set', ''];
  if (k.works === 'refused') return [`Refused by ${maker}`, 'bad'];
  if (k.works === 'unreachable') return [`${maker} didn’t answer`, 'bad'];
  if (k.kept === 'session') return ['Until you quit', ''];
  return k.works === 'works' ? ['Works', 'good'] : ['', ''];
}
// the ids of the projects on that slot, by their folders
export const onKey = (l: Listed, slot: string): Set<string> => { const ps = new Set(l.slots?.find((s) => s.slot === slot)?.projects ?? []); return new Set((l.projects ?? []).filter((p) => ps.has(p.path)).map((p) => p.id)); };
// not approved by the owner yet
export const PROPOSED = { find: 'Find a maker', none: 'No such maker' };
export const runs = (models: string[]) => `Runs ${models.join(' and ')}, not Claude.`;
// The page's list: the first makers and each one in use (a key, or a project on it). The rest only as the search finds them, by maker.
export function listOf(slots: Slot[], told: Record<string, Told>, asked: string): { list: Slot[]; more: boolean; found: Slot[] } {
  const all = slots.some((s) => s.first), use = (s: Slot) => !all || s.first || s.held || s.projects.length > 0 || ['here', 'again'].includes(told[s.slot]?.state ?? '');
  const rest = slots.filter((s) => !use(s)), q = asked.trim().toLowerCase();
  return { list: slots.filter(use), more: rest.length > 0, found: q ? rest.filter((s) => (s.maker ?? s.slot).toLowerCase().includes(q)) : [] };
}

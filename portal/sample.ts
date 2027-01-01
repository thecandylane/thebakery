// What a visitor sees: made-up projects of a solo developer. Every new word of the portal stands here and in model.ts.
export const MODEL = 'free model';   // the program of every chat here: no known name, so the desk shows it as it is, with the plain agent mark
export const NEEDS = 'This needs The Bakery on your own machine';

const now = Date.now(), min = 60000;
export const AFTER = { allow: 'Committed.', deny: 'Not committed.' };
// ask-: its answers stand on the card in Needs You itself (store.ts)
export const YES = 'Commit';
const ask = { id: 'ask-commit', kind: 'question', title: '', questions: [{ q: 'Commit the shopping list?', head: YES, many: false, empty: false, text: false, options: [{ label: YES }, { label: 'Not now' }] }] };
const you = (at: number, text: string) => ({ at, item: { type: 'user_message', messageId: `m${at}`, text } });
const said = (at: number, text: string) => ({ at, item: { type: 'assistant_message', messageId: `m${at}`, text } });
const tool = (at: number, detail: object) => ({ at, item: { type: 'tool_call', callId: `c${at}`, name: 'tool', status: 'completed', detail } });

const LIST = `+export interface Item { name: string; amount: number }
+
+export function shoppingList(recipes: Item[][]): Item[] {
+  const sum = new Map<string, number>();
+  for (const { name, amount } of recipes.flat()) sum.set(name, (sum.get(name) ?? 0) + amount);
+  return [...sum].map(([name, amount]) => ({ name, amount }));
+}`;
const PAGE = ` import { recipes } from './recipes.ts';
-import { show } from './show.ts';
+import { show, showList } from './show.ts';
+import { shoppingList } from './list.ts';

 show(recipes);
+showList(shoppingList(recipes.map((r) => r.items)));`;
const TIMER = `-let left = 300;
-setInterval(() => show(--left), 1000);
+const end = Date.now() + 300_000;
+setInterval(() => show(Math.round((end - Date.now()) / 1000)), 1000);`;

export const machines = [{ id: 'laptop', title: 'Laptop', kind: 'laptop', online: true }, { id: 'server', title: 'Server', kind: 'server', online: true }];
export const projects = [
  { id: 'recipe-box', path: '/work/recipe-box', color: 'yellow' },
  { id: 'trail-map', path: '/work/trail-map', color: 'lgreen' },
  { id: 'pixel-garden', path: '/work/pixel-garden', color: 'lmagenta' },
];
export const spaces: Record<string, { id: string; title: string; path: string; branch: string; main: boolean }[]> = {
  'recipe-box': [{ id: 'recipe-box-list', title: 'shopping-list', path: '/work/recipe-box-list', branch: 'shopping-list', main: false }],
};
// The changes that are not in a commit yet, by space.
export const changes: Record<string, Record<string, { status: 'M' | '?'; diff: string }>> = {
  'recipe-box-list': { 'src/list.ts': { status: '?', diff: LIST }, 'src/page.ts': { status: 'M', diff: PAGE } },
};
const agent = (id: string, project: string, title: string, cwd: string, ago: number, more: object = {}) => ({ id, project, title, cwd, runtime: MODEL, model: '', working: false, made: now - ago * min, asks: [] as object[], ...more });
export const agents = [
  agent('list', 'recipe-box', 'Shopping list', '/work/recipe-box-list', 12, { asks: [ask], working: true }),
  agent('timer', 'recipe-box', 'Kitchen timer', '/work/recipe-box', 95, { attention: { reason: 'finished', at: new Date(now - 40 * min).toISOString() } }),
  agent('tiles', 'trail-map', 'Offline maps', '/work/trail-map', 3, { working: true }),
];
export const chats: Record<string, { at: number; item: Record<string, unknown> }[]> = {
  list: [you(1, 'Add a shopping list.'), tool(2, { type: 'edit', filePath: '/work/recipe-box-list/src/list.ts', unifiedDiff: LIST }), tool(3, { type: 'edit', filePath: '/work/recipe-box-list/src/page.ts', unifiedDiff: PAGE }), said(4, 'The list is ready.')],
  timer: [you(1, 'The timer stops when the screen locks.'), tool(2, { type: 'edit', filePath: '/work/recipe-box/src/timer.ts', unifiedDiff: TIMER }), said(3, 'Fixed. It now counts from the clock.')],
  tiles: [you(1, 'Keep maps for offline use.'), tool(2, { type: 'read', filePath: '/work/trail-map/src/tiles.ts', content: '' }), said(3, 'I am saving the tiles now.')],
};

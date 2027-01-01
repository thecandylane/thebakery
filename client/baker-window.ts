// The popped-out Baker: the app's own window (?baker=1, chosen by boot.ts) holding the same pane as the desk's widget. It has no desk and no task bar.
// The log comes from the app's shared one (actions.ts connect); what waits for the owner is the store's approvals, loaded as a project window loads them.
// Moving the widget back to the desk, or going to something, is asked of the home window through the app's bridge.
import { connect } from './actions.ts';
import { createPane } from './baker-pane.ts';
import type { PaneApi } from './baker-pane.ts';
import { mergeSettings, SETTINGS_KEY } from './settings.ts';
import { setPowerMode } from './still.ts';
import { getState, subscribe } from './store.ts';

type Bridge = { send(t: string, v?: unknown): void };
const bridge = (globalThis as { bakery?: { baker?: Bridge } }).bakery?.baker;
let settings = mergeSettings(null);
try { settings = mergeSettings(JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? 'null')); } catch { /* the defaults */ }

const html = document.documentElement;
html.dataset.window = 'baker';
html.dataset.win = settings.win;
html.dataset.marks = settings.marks;
setPowerMode(settings.power);   // still.ts: as on the desk
document.title = 'Baker';
document.getElementById('desk')?.remove();
document.getElementById('bar')?.remove();

connect();
const api: PaneApi = {
  place: () => 'pop',
  setPlace: (p) => bridge?.send('place', p),
  canPop: () => true,
  go: (kind, id) => bridge?.send('go', [kind, id]),
  close: () => bridge?.send('pop', { on: false }),
};
const root = document.createElement('div');
root.className = 'bakerwin';
document.body.append(root);
const pane = createPane(root, api);
subscribe((s) => pane.state(s));
pane.state(getState());

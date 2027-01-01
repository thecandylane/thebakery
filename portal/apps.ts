// The example apps of a visitor, made once by build.ts: apps.json, the list as the desk gives it, and a page for each, which standin.ts fetches when its window opens.
// One that lives by its page, a file the visitor picks or the hosts its manifest names is its own page. One that needs a desk (an address that is typed, a program, the work of a machine) is there too, and its window says so.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { FILE, readManifest, rightsOf, wordsOf } from '../desk/app-manifest.ts';
import type { Manifest } from '../desk/app-manifest.ts';
import { NEEDS } from './sample.ts';

// What is on without a word, as nothing leaves the page by it. can: what the visitor may switch on here too. Any other right stays off, and switching it on says what it needs.
const HERE = /^(storage|widgets|read:agents)$/;
// These do their work without the rights that are missing: the calendar without one from elsewhere, the texts to compare pasted, a drawing and an invoice not saved as a file.
const WITHOUT = ['bakery.calendar', 'bakery.compare', 'bakery.invoices', 'bakery.pixels'];
// The program of Database is SQLite, and that runs in the browser too (sqlite.ts). There it can do more than on a desk, where it reads the owner's own file: it has a copy.
const PROGRAM = 'bakery.database', MORE = ['example', 'save', 'stop'];
const can = (m: Manifest): string[] => rightsOf(m).filter((r) => HERE.test(r) || (m.id === PROGRAM && r === 'server') || r.startsWith('net:') || m.rights.files.some((f) => f.pick === 'file' && r === `files:${f.name}`));
export const works = (m: Manifest): boolean => WITHOUT.includes(m.id) || ((!m.server || m.id === PROGRAM) && rightsOf(m).length === can(m).length);
// It goes in by the card of the Mods window, as on a desk: it asks for more than what is on without a word.
const byCard = (m: Manifest): boolean => works(m) && !WITHOUT.includes(m.id) && !rightsOf(m).every((r) => HERE.test(r));
// The hosts the page may ask: those the apps that work here name. A new one has to let the pages of other sites ask it (CORS), or the browser keeps its answer from us: measure it first. Those of 2026-12-29 all do.
export const hostsOf = (all: Manifest[]): string[] => [...new Set(all.filter(works).flatMap((m) => m.rights.net))].sort();
const why = (m: Manifest): string => (m.server || m.rights.files.length ? 'It opens a file you pick on your computer.' : m.rights.net.length || m.rights.typed.length ? 'It asks other addresses, and this page asks nobody.' : 'It shows the work on your computer.');

// Of its manifest only what covers() and warnOf() ask for: every first load has this list.
const rules = ({ id, widgets, rights, server, actions }: Manifest) => ({ id, widgets, rights, server: server && { calls: [...server.calls, ...MORE] }, actions });
const pageOf = (m: Manifest, page: string): string => {
  if (m.id !== PROGRAM) return page; const from = 'const web = false;'; if (!page.includes(from)) throw new Error(`portal/apps.ts: ${m.id} has no "${from}" any more`);
  return page.replace(from, 'const web = true;');
};

export function exampleApps(from: string, out: string): Manifest[] {
  const all = readdirSync(from, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => ({ dir: join(from, e.name), m: readManifest(readFileSync(join(from, e.name, FILE), 'utf8'), 'darwin') }));
  mkdirSync(join(out, 'apps'), { recursive: true });
  const list = all.map(({ dir, m }) => {
    const ok = works(m), pages = ok ? [...m.windows, ...(m.widgets ?? [])] : m.windows;
    for (const w of pages) writeFileSync(join(out, 'apps', `${m.id}.${w.id}.txt`), ok ? pageOf(m, readFileSync(join(dir, w.page), 'utf8')) : `<style>html { background: #0A1234; color: #D4EEFF; color-scheme: dark } p { margin: 14px 16px 0 }</style><p>${why(m)}</p><p>${NEEDS}.</p>`);
    return { id: m.id, title: m.title, version: m.version, publisher: m.publisher, own: true, on: true, windows: m.windows, widgets: ok ? m.widgets : [], actions: [], rights: ok ? rightsOf(m).map((right) => ({ right, words: wordsOf(m, right), on: !byCard(m) && HERE.test(right) })) : [], ...(ok ? { manifest: rules(m), can: can(m), card: byCard(m) } : {}) };
  });
  writeFileSync(join(out, 'apps.json'), JSON.stringify(list));
  return all.map(({ m }) => m);
}

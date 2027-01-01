// Which file shows which kind of paper on the phone, one of it or the list of all. Loaded with the first paper that is opened, each file with its own kind.
import type { Part } from './phone-papers.ts';
import type { Ui } from './phone-term.ts';

const SHELF = {
  note: () => import('./phone-notes.ts').then((m) => [m.noteScreen, m.notesScreen] as const),
  doc: () => import('./phone-docs.ts').then((m) => [m.docScreen, m.docsScreen] as const),
  sheet: () => import('./phone-sheets.ts').then((m) => [m.sheetScreen, m.sheetsScreen] as const),
  data: () => import('./phone-data.ts').then((m) => [m.dataScreen, m.looksScreen] as const),
  board: () => import('./phone-board.ts').then((m) => [m.boardScreen, m.boardsScreen] as const),
  slide: () => import('./phone-slides.ts').then((m) => [m.deckScreen, m.decksScreen] as const),
  model: () => import('./phone-solids.ts').then((m) => [m.modelScreen, m.modelsScreen] as const),
  design: () => import('./phone-designs.ts').then((m) => [m.designScreen, m.designsScreen] as const),
};
export type Kind = keyof typeof SHELF;
export async function shelf(kind: Kind, ui: Ui, id: string): Promise<() => Part> { const [one, all] = await SHELF[kind](); return () => (id ? one(ui, id) : all(ui)); }

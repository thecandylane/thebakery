// A place in a paper, for all seven kinds: where a chat opens it, and what the owner has picked in it. words: a heading or some words of a document. tab and box: cells of a sheet. col and row: of a look, rows from 1 on. ids: shapes, a slide, parts, frames or layers. ask: a change that waits, laid over the paper.
export type Place = { words: string } | { tab: string; box?: [number, number, number, number] } | { col?: string; row?: number } | { ids: string[] } | { ask: string };

// Look on the card of a change that waits (agent-pane.ts, Needs You): the paper comes up beside the chat, with that change laid over it. The shell hears it (looksFromChats, doc-pane.ts).
export const lookPaper = (chat: string, ask: string, paper: { kind: string; id: string }): void => { dispatchEvent(new CustomEvent('bakery:look', { detail: { chat, kind: paper.kind, id: paper.id, at: { ask: ask.replace(/^paper-/, '') } } })); };

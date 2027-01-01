// Apart from git-view.ts, which a phone loads only when Changes is opened; the edit cards of a chat are there from the start.
import { h } from './el.ts';
import { hunkNumbers } from './panes-core.ts';

// The numbered lines of one hunk.
export function hunkLines(x: { header: string; lines: { k: ' ' | '+' | '-'; t: string }[] }): HTMLElement {
  const nums = hunkNumbers(x.header, x.lines);
  return h('pre', {}, ...x.lines.map((l, i) => h('div', { class: `gl ${l.k === '+' ? 'add' : l.k === '-' ? 'del' : ''}` }, h('i', { class: 'gn' }, String(nums[i])), h('span', {}, `${l.k}${l.t}`))));
}

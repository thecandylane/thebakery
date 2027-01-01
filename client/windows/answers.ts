// The answer buttons of one thing that waits for the owner, as Needs You and the Agents window have them. An answer in words needs the chat, so it opens that.
import { el } from './window.ts';
import type { Approval } from '../types.ts';

export function answerButtons(a: Approval, demo: boolean, decide: (decision: string) => () => void, nav: (kind: string, id: string) => () => void): HTMLElement[] {
  const b = (text: string, press: () => void, go = false, title?: string) => el('button', { class: go ? 'k-btn go' : 'k-btn', title, onclick: press }, text);
  if (a.flow) return [b('Start', decide('action:start'), true), b('No', decide('action:no'))];
  if (a.paper) return [b('Look', nav('look', a.id)), b('Accept', decide('action:accept'), true), b('Refuse', decide('action:refuse'))];
  if (a.bakery) return [...(a.answers ?? []).map((label) => b(label, decide('action:' + label), true)), b(a.words ? 'Own words' : 'Open', nav('thread', a.thread))];
  if (a.gate) return [b('Allow', decide('allow'), true), b('Everywhere', decide('everywhere'), true, 'Allow in every project on this machine'), b('Once', decide('once'), true), b('Refuse', decide('deny'))];
  if (demo) return [b('Allow once', decide('allow'), true), b('Deny', decide('deny'))];
  return [b('Answer', nav('thread', a.thread), true)];
}

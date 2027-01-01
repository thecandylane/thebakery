// What every chat is told when it starts: that it runs in the Bakery, where it is, and the owner's few rules. Measured on 2026-12-23 with ten small tasks, twice each way: 16 of 20 right without it, 20 of 20 with it,
// for about a tenth more; the line on saving is as it is because "save what you learned" filled the brain with what the code says already. Six lines are the limit: longer ones cost and do not help.
// The words must be the same at every start of a chat: when they differ Paseo starts its program anew.
import { hostname } from 'node:os';
import { basename, join } from 'node:path';
import { projectOf } from './fence.ts';
import { setupOf, setupWords } from './setups.ts';

export const note = (project: string, machine: string): string => `You run inside the Bakery, the owner's app. This chat is in the project ${project}, on the machine ${machine}.
Search the brain before you investigate or build. Its note now of this project, or bakery_look, says who works, waits or is done. Where notes and code disagree, follow the code and say so. Safety rules always hold. Before you rely on code, compare this folder with the newest main and say how far behind it is.
Before you finish, save there only what a later chat could not read from the code: a decision, a cause, a trap.
The owner reads only this chat, not files. Keep it short. Put heavy in front of each full test run or build (heavy 1800 npm test): one runs at a time on this machine, and it is ended after that many seconds. What you leave running stops once nobody uses it: a server the owner needs for longer starts with BAKERY_KEEP=1 in front.
Ask the owner before anything risky or hard to undo.
Stay in your own project unless the owner sends you elsewhere. A new space goes inside it, never in a new project unless the owner asks for one. When the cause is in another one, say so and leave it alone. Keep a helper that is on the subject and tell it more, instead of starting a new one; close it when its work is taken over. Answer another chat's question on its card, not with a message.`;

// A work tree is named by the project it belongs to. A name is a folder's, which an agent can make: one line of it, no more.
const nameOf = (root: string): string => basename(projectOf(root)).replace(/[^\p{L}\p{N} ._-]/gu, '').slice(0, 60) || 'this folder';
interface Open { purpose: string; background?: boolean; capabilities?: { appendSystemPrompt?: boolean } }
// After them, what the owner's setup adds (setups.ts). Nothing for a look at old words, for Paseo's own small helpers, for a program that takes no such words (Grok Build, Copilot), and for the Baker, which has orders of its own. Never an error: that would stop the chat.
export function noteFor(r: Open, root: string, desk: string): string[] | undefined {
  try { return r.purpose !== 'interactive' || r.background || r.capabilities?.appendSystemPrompt === false || root === join(desk, 'Baker') ? undefined : [note(nameOf(root), hostname().replace(/\.(local|lan)$/, '')), ...[setupWords(setupOf(desk))].filter((w) => w !== undefined)]; } catch { return undefined; }
}

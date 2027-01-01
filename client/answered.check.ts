// node --test client/answered.check.ts: an answered card is not counted, and the quiet row is not an approval.
import assert from "node:assert/strict";
import { test } from "node:test";
import { waits } from "./types.ts";
import type { State } from "./types.ts";

const s = (more: Partial<State> = {}): State => ({ demo: false, current: "", projects: [], spaces: [], scope: { project: "all", space: "" }, machine: "", threads: [], approvals: [], machines: [], mods: [], ...more });

test("4 and 5: a quiet answered row is not counted, and Needs You can still show it", () => {
  assert.equal(waits(s()), 0);
  assert.equal(waits(s({ answered: [{ id: "q", chat: "c", line: "Answered by orc: Take the updated ship-8", by: "orc", name: "orc", at: 1 }] })), 0);
  assert.equal(waits(s({ approvals: [{ id: "ra:c:q", thread: "c", question: "Q", command: "", where: "laptop" }] })), 1);
});

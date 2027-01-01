# Taking part

- **A fault**: open an issue with what you did, what you expected, what happened, your system, and the version. For one that matters for safety, see [SECURITY.md](SECURITY.md).
- **An idea**: open an issue before you write much code. Many ideas fit into an app or a preset, which need no change here: [apps/README.md](apps/README.md).
- **A change**: a branch from the newest `main`, one thing at a time, and a pull request that says what it changes for the person at the desk.

## How the code is

- TypeScript that Node runs as it is: no build step, so only syntax that can be stripped away. `client/tsconfig.json` has the rules.
- No package is added to the desk. What we ship of other people's is a file in a `vendor` folder, with its address, version, sum and licence in the `SOURCES.txt` there and in [CREDITS.md](CREDITS.md).
- Every button, field and menu comes from the kit: [AGENTS.md](AGENTS.md) has the table.
- Comments are short, and say why.
- Words on the screen are short and plain.

## Before you send it

- A change of behaviour has a check, in the `.check.ts` beside the file. `node --test <file>` runs one, `SHORT=1 sh desk/checks.sh <folder for the logs>` all of them.
- Say which systems you tried it on, and what you did not try.
- No key, no real address, no name of a person, a customer or a private project: not in code, checks, pictures or commit messages.

What you send comes under the licence of this repository, Apache-2.0 (its section 5).

Coding agents that work here read [AGENTS.md](AGENTS.md).

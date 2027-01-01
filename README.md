# The Bakery

The Bakery, your operating system for work. It is a desk in one window: your projects, the coding agents that work in them, what waits for your answer, and documents, sheets, slides, notes and small apps beside them.

It does not bring a model. It starts the agent programs you already have (Claude Code, Codex, Antigravity, Copilot and others), by way of [Paseo](https://paseo.sh), and each signs in with its own maker.

## Install

```sh
curl -fsSL https://bakery.lookit.space/install | sh
```

Run the same line again to update. Or run it from source, as below.

On a Mac it puts the app into Applications, without admin rights. On an Ubuntu server it installs two services and asks for sudo. Paseo comes from npm onto your machine, each file checked by its sum: on a Mac at the first start, on a server with the install.

| System | State |
|---|---|
| Mac with an Apple chip, macOS 13 or newer | installed and tried, not on each version |
| Ubuntu 24.04 | installed and tried |
| Mac with an Intel chip | can be built, **never tried** |
| Windows, by Ubuntu 24.04 in WSL2 | written, **never tried** on a real one |
| Windows itself, other Linux | does not run there |

The Mac app is not signed by Apple yet.

## First steps

1. Open it. On a new machine a guide comes up. It looks which agent programs are there and shows how to sign in to one.
2. Choose a folder with a project, or let it make a small one to practise on.
3. Give the agent a task. What it wants to do and may not do by itself comes up as a card: you allow it or refuse it.
4. Look at what it changed, then keep it or throw it away.

## How an agent is fenced

A new space is fenced: its agents, terminals and scripts run inside a wall of the system itself, Seatbelt on a Mac and bubblewrap on Linux. Without a wall that works, nothing starts there.

- **Writing**: only in the folders of its own space, and its own temporary and cache folders.
- **Reading**: not the folders where sign-ins and keys lie, such as `.ssh`, `.aws`, `.config/gh` and the keychains. The list is `SECRET_DIRS` in `desk/engine/server/fence.ts`.
- **Network**: only through a gate (`desk/engine/server/gate.ts`). A short list of hosts is open from the start, such as those of the models, npm, GitHub and PyPI. For any other, you are asked.

What the fence does not stop:

- An agent can read your other files, those that are not on the list above.
- An agent can read the sign-in of its own program.
- What goes to an open host is not looked at, so an agent can send there what it can read.
- Folders that were there before the fence was set up stay open until you fence them.
- A fault in macOS or Linux itself.

## What leaves your machine

The code of The Bakery has no telemetry and calls no server of ours. The guide at the first start asks about crash reports and usage counts; nothing is sent, only your answer is kept. It does call out for what it is asked to do:

- npm, for Paseo and for the libraries of workflows (`desk/engine-get.ts`, `desk/flows.ts`).
- GitHub and GitLab, by your own `gh` and `glab`, for pull requests (`desk/pulls.ts`), and wherever your git remotes lie.
- A calendar whose address you gave (`desk/calendar.ts`), and the hosts an app was allowed (`desk/app-net.ts`).
- Apple's push service, when you switched on notifications on a phone: "needs" or "done" and a count, sealed for that phone (`desk/phone-push.ts`).
- OpenRouter, when you set up the sealed room for small jobs (`desk/engine/server/room.ts`).

Paseo and the agent programs are not ours. They talk to their own makers, and a chat goes to the maker of its model.

## Make an app

In the desk: **Mods > Make an app**, and say what it should do. A chat makes it, and you switch on each right it asks for.

By hand: an app is a folder with a `bakery-app.json` and its pages. [apps/MAKE.md](apps/MAKE.md) is the guide an agent gets, [apps/README.md](apps/README.md) lists everything an app can use, and `apps/` holds the examples.

## Run it from source

You need Node 26.13 (the version it is tried with; 26.0 was too old), [Bun](https://bun.sh) 1.4.5, git, and Paseo 0.23.2 with its engine running. There is nothing to install for the desk itself: no package is fetched.

```sh
node serve.ts          # the page alone, with a made-up project: http://127.0.0.1:4173
node desk/server.ts    # the desk, on your real projects: http://127.0.0.1:47911
```

The second one works with the Paseo of this machine. Press **Set up** in the Fence pane to put the fence on it; `node desk/engine/setup.ts --remove` takes it off.

The checks need nothing but the above. Some drive a real sandbox, and take time:

```sh
node --test client/kit.check.ts         # one file
SHORT=1 sh desk/checks.sh /tmp/logs     # all of them; a line with a number other than 0 failed
```

The trials with a browser are in `desk/e2e`; each file says in its first lines how to run it.

## Where things are

`client` the page · `desk` its server · `desk/engine` the fence, a plugin of Paseo · `node` git, terminals and chats on one machine · `flows` workflows · `apps` and `presets` the examples · `portal` the version for a website · `desk/mac` and `desk/linux` the installers

## Licence

Apache-2.0, see [LICENSE](LICENSE). What other people made and we ship is listed in [CREDITS.md](CREDITS.md), with its licence.

Claude, Codex, Grok, Antigravity, Copilot, Paseo and the other programs and companies named here belong to their owners, and so do their names and marks. The Bakery is not made, checked or recommended by any of them.

A fault in the fence, or anywhere else that matters for safety: [SECURITY.md](SECURITY.md). To take part: [CONTRIBUTING.md](CONTRIBUTING.md).

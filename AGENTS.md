# Rules for coding agents on this repo

These apply to every agent working in this repository, whatever its runtime.

## Never read secrets

Do not read, open, search, quote, diff or shell-cat:

### Outside the workspace

- `$HOME/.bakery/**`: state, sign-ins, API keys and a history database
- Credential files of other tools, such as `$HOME/.claude/**`, `$HOME/.gemini/oauth_creds.json`, `$HOME/.codex/auth.json`, `$HOME/.cursor/**`
- `$HOME/.ssh/**` and any private key
- The OS keychain (`security find-generic-password` and the like)
- Any path matching `*claude_code_oauth*`, `*credentials*`, `oauth_creds*`, `secrets.json`, and any kubeconfig

### Inside the workspace

- Any `.env`, `*.pem`, `auth.json`, `*-auth.json`
- Build output folders

## Never print secrets

- Never print, log, paste or commit API keys, refresh tokens, access tokens, client secrets or private keys, in source, tests, docs or commit messages.
- Editing the code that handles secrets is fine. Real values never go into the repo.
- If a secret appears in a tool result by accident: **stop**, do not repeat it, and tell the human to rotate it.

## Branches

- `main` is what is released. Start every branch from the newest `main`.
- Work is finished when its branch is joined into `main`. Then delete the branch.

## Controls

Every control comes from the kit (`client/kit.css`, `client/kit.ts`). Take it by its name; never draw one in a page, and never bend one there: a page only says where a part stands and how wide it is. `client/windows/kit.html` shows them all, on glass and on white. A new kind of part goes into the kit and onto that page first. `client/kit.check.ts` watches this.

| Name | Class or maker |
| --- | --- |
| Toggle bar: one of a few | `toggleBar` in `kit.ts` (`k-seg`) |
| Filter bar: marks with counts | `filterBar` in `kit.ts` (`k-fb`) |
| Chip | `k-chip` |
| Button | `k-btn`; `go` green, `warn` yellow, `stop` red, `ghost` blue, the quiet one; `sm`, `big`, `main` the one of a screen |
| Icon button | `cb-i`; `go`, `red`; `sm` |
| Switch | `k-sw` with `role="switch"` |
| Tick: taken along or not | `k-tick`, an `input` of the type checkbox |
| Picker | `k-sel` |
| Menu | `k-menu` with `k-mi` rows; in the page only while it is open |
| Tip | `k-tip`: one line of help by what is typed |
| Field | `k-find`; `sm` |
| Tabs | `k-tabs`, `k-tab`, `k-x` |
| Page: a small picture in a strip | `k-page` |
| Bar: how far something is | `k-bar` with `--of` from 0 to 1, `--bar` its colour |
| Choice: one of a few, each with a line | `picks` in `kit.choice.ts` (`k-picks`, `k-pick`; `pics`: picture tiles); its page brings `kit.choice.css` |

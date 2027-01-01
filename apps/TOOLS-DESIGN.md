# Tools for chats: a design, not built

An app would give chats a tool: "look up a contact", "add an event". `readManifest` still refuses `tools`. This says how it could be done, and what speaks against it.

## How

- In the manifest: `"tools": [{ "name": "find", "title": "Find a contact", "call": "find", "risk": "read" | "write", "input": […] }]`. `call` is one of its server's calls, `input` is written as an action's. No free text for the model: the desk makes the tool's description from the title and the inputs, plain words of 60 letters at most.
- One right for each tool, and a second choice beside it: in which projects. None is on by itself. The words: "Give chats in these projects a tool: Find a contact".
- The tool is one of the engine's own (`desk/engine/server/tools.ts`), like `bakery_ask`: `app_call` with the app, the tool and its inputs. The engine asks the desk; the desk asks `may()` with who calls (this chat, this project) and then the app's server part, as for an action. So the fence of the chat stays as it is, with no new door in it, and a right taken back ends the call.
- The answer goes to the chat as text of 20,000 letters at most, in a frame that says which app it comes from and that it is data.
- `write` always asks the owner, on a card made by the desk with the inputs as they are, each time. "Always" is not offered at first.
- Each call is written down with the chat, the app and the tool; the inputs are not.

## Risks

1. **Words that give orders.** An app with the internet hands a page's text to a chat that may write files and run commands. A frame that says "data" helps and does not stop it. This is the biggest one, and no wall here takes it away.
2. **A way out for a chat.** A fenced chat reaches only the hosts it was given. A tool of an app with `net` or `typed` is another way out: what the chat puts into an input, the app can send. So a chat that calls it has in fact the app's hosts too.
3. **A way in to what the app holds.** A chat that was misled can use the owner's sign-in or files through the app, though it never sees the sign-in.
4. **Names that mislead.** A tool called "Commit" or "Ask the owner" may be taken for the desk's own. Hence the desk's own description, and the app's name in front of each tool.
5. **An update that means something else** under the same name. A changed title, call, risk or input has to be asked anew, as rights are now.
6. **Too many yeses.** Cards all day are pressed without being read.
7. **Cost.** Each tool stands in each chat's context, used or not.

## What should hold before it is built

- An app with a tool has **either** the internet **or** the owner's files and desk facts, not both, at least at first. That takes the worst of 1 to 3 away.
- Reading tools only in the first version.
- Projects without a fence get none.
- Attacks to try: an answer that gives orders, in each agent program; an input that carries a secret of the project out; a tool that calls itself through the chat; an update between the card and the yes; a right taken back in the middle of a call; a call from a project that was not chosen.

On Linux the server part of an app does not start, so there would be no tools there either.

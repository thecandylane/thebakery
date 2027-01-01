# Security

## Tell us

Write privately, not in a public issue: on this repository's page, **Security > Report a vulnerability**. Say what you did, what happened, and on which system and version. A small example helps. Leave out real keys and other people's data.

This is the work of one person. There is no promised time for an answer and no reward. Only the newest version gets fixes.

## What counts

- Something in a fenced space writes outside it, reads one of the shut folders, or gets past the gate to a host that was not allowed.
- An app does something its owner did not switch on.
- A web page, or another person on the network, reaches the desk.
- A phone gets in without a code, or stays in after it was taken out.
- A key, a sign-in or the words of a chat land in a log, a file or a place they should not be in.

## What is known

These are limits we know of, not faults to report:

- A fenced agent can read your files that are not on the list of shut ones, and its own program's sign-in.
- What is sent to an allowed host is not looked at.
- A program that runs as you, outside a fence, can do what you can, with the desk too.
- On Linux the fence is not the same as on a Mac in every point. `desk/engine/server/bwrap.ts` says where.
- WSL2 and Intel Macs were never tried.

What holds today and how it is built is written at the top of `desk/engine/server/fence.ts`, `bwrap.ts`, `gate.ts` and `desk/phone-door.ts`. Each has checks beside it.

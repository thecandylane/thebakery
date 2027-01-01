// Its own module, so the Linux wall (bwrap.ts) has it without loading the knock (doors.ts), which some checks play.
// A script for the program this engine runs on (node -e, bun -e). In Paseo's desktop app that is a helper of Electron, which is Node only with ELECTRON_RUN_AS_NODE set. It stands in the command, before that one
// program: Paseo takes it out of an environment. And it is gone before the script starts anything: an Electron app an agent opens would run as Node too.
export const script = (text: string, ...args: string[]): string[] => (process.versions.electron
  ? ['/usr/bin/env', 'ELECTRON_RUN_AS_NODE=1', process.execPath, '-e', `delete process.env.ELECTRON_RUN_AS_NODE; ${text}`, ...args] : [process.execPath, '-e', text, ...args]);

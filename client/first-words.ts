// Every word of the first run, in one place. Short and plain; the screens (first-view.ts) and the desk's answers (desk/first-run.ts) take them from here.
export const STEPS = ['hello', 'ai', 'work', 'task', 'done'] as const;
export type Step = (typeof STEPS)[number];

export const W = {
  guide: 'First steps', later: 'Later', back: 'Back', again: 'Try again', step: (n: number) => `Step ${n} of ${STEPS.length}`,
  hello: { title: 'Welcome to The Bakery.', line: 'Your own AI works here on your projects, and you decide what stays.', small: 'It runs on this computer. No account.', go: 'Start' },
  starting: 'Starting...', startingNote: 'Starting Paseo, the program that runs your agents.',
  fetching: 'Getting Paseo...', fetchingNote: 'Getting Paseo, the free program that runs your agents. 81 MB from npm, only this once.',
  aside: { title: 'Enter your key.', line: 'In the Keys window. Then come back to me.', go: 'I have it' },
  ai: {
    title: 'What do you use?', line: 'Your plan, or a key of your own. Both work.', looking: 'Looking what is here...',
    states: { in: 'Signed in', out: 'Not signed in', missing: 'Not here yet', here: 'Here', key: 'Key is set' },
    key: 'A key', keyNote: 'From Anthropic, OpenAI, OpenRouter and others',
    use: (x: string) => `Use ${x}`, signIn: (x: string) => `Sign in to ${x}`, get: (x: string) => `Get ${x}`, keys: 'Open Keys',
    own: (x: string) => `You sign in inside ${x}, on this computer. The Bakery never sees your password.`,
    page: (x: string) => `Opens the page of its maker. Install ${x} there, then come back.`,
    here: (x: string) => `${x} is here. It does not say if you are signed in.`,
    wait: (x: string) => `Finish the sign-in in your browser. I wait for ${x}.`, stop: 'Stop',
    keySafe: 'Your key stays on this computer. Never paste it in a chat.',
  },
  work: {
    title: 'What shall we work on?', line: 'You can add more later.',
    practice: 'A practice project', practiceNote: 'A small web page of a bakery, made for you', folder: 'A folder of mine', folderNote: 'On this computer', address: 'From GitHub or GitLab', addressNote: 'By its address',
    field: 'Address', hint: 'https://github.com/name/project', pathHint: '/home/me/project', make: 'Make it', choose: 'Choose folder', fetch: 'Fetch it', busy: { practice: 'Making it...', folder: 'Waiting for your folder...', address: 'Fetching it...' },
  },
  task: {
    title: 'Your first task.', line: 'Pick one, or say it yourself.', own: 'My own words', ownHint: 'What should it do?', go: 'Start it',
    pays: (x: string) => `This uses your own ${x}.`, plan: (x: string) => `${x} plan`, key: 'key', safe: 'It works on a copy. Your project changes only when you keep it.',
  },
  live: {
    start: ['Getting a table ready.', 'Your AI gets a copy of the project.'], works: ['It is working.', 'You see each step in its chat.'], asks: ['It asks you first.', 'Read it, then answer in the chat.'],
    look: ['It is done. Here is the change.', 'Keep it, or throw it away.'], none: ['It is done.', 'Nothing was changed.'], stopped: ['It stopped.', 'Look in its chat for the reason.'],
    marks: ['Works', 'Asks', 'Change', 'Yours'], show: 'Show me', keep: 'Keep it', drop: 'Throw away', next: 'Next', other: 'Another task', files: (n: number) => (n === 1 ? '1 file' : `${n} files`),
  },
  done: {
    title: 'Fresh from the oven.', kept: (who: string, n: number) => `${who} changed ${n === 1 ? '1 file' : `${n} files`}, and you kept it.`, dropped: (who: string) => `${who} did a task, and you threw it away. All is as before.`, looked: (who: string) => `${who} did your first task.`,
    skipped: 'Your desk is ready. Start when you like.', phone: 'Your phone', phoneNote: 'Answer from anywhere', apps: 'Apps', appsNote: 'Add what you need', sea: 'Your sea', seaNote: 'And the name of this machine', presets: 'Presets', presetsNote: 'A whole setup for your work',
    ask: 'Help improve The Bakery?', askNote: 'Crash reports and usage counts. Never your chats, code or file names.', no: 'No', yes: 'Yes', sent: 'Nothing is sent yet. We keep only your answer.', go: 'To my desk',
  },
  phone: { title: 'Hello from your Bakery.', line: 'What your AI does on your computer, you see here. When it asks, you answer here.', go: 'Good' },
} as const;

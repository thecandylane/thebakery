// Keys and tokens by their own shapes. This file imports nothing: the sealed room (room.ts) and a chat's earlier work (past.ts) both read it.
export const KEYS = [/-----BEGIN [A-Z ]*PRIVATE KEY( BLOCK)?-----/, /(?<![A-Z0-9])(AKIA|ASIA)[0-9A-Z]{16}(?![A-Z0-9])/, /gh[pousr]_[A-Za-z0-9]{30,}/, /github_pat_[A-Za-z0-9_]{40,}/,
  /(sk|rk)_(live|test)_[A-Za-z0-9]{16,}/, /whsec_[A-Za-z0-9]{24,}/, /sk-ant-[A-Za-z0-9_-]{20,}/, /(?<![A-Za-z0-9_-])sk-(proj-|svcacct-|admin-|or-v1-)?[A-Za-z0-9_-]{32,}/,
  /xox[abeoprs]-[A-Za-z0-9-]{10,}/, /xapp-\d-[A-Za-z0-9-]{10,}/, /AIza[0-9A-Za-z_-]{35}/, /GOCSPX-[A-Za-z0-9_-]{20,}/, /ya29\.[0-9A-Za-z_-]{30,}/,
  /(?<![A-Za-z0-9_-])eyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\./, /[a-z][a-z0-9+.-]{0,30}:\/\/[^\s:@\/'"`]*:[^\s@\/'"`${}<>*]{3,}@[a-z0-9]/i];   // the last two: a signed pass, an address with a password in it. Its scheme has a length, or a long line without a space takes the square of its length

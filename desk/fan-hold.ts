// Who has the fans: Bakery, macOS, or Macs Fan Control. Pure: lid, power, the other app, and whether a rule is held.
// Called from desk/fans.ts and desk/fans.check.ts. No existing file decides this. Job: /tmp/build/power.md.
export type Lid = 'open' | 'shut' | 'unknown';
export type Holder = 'bakery' | 'macos' | 'other';

export function lidOf(ioreg: string): Lid {
  const m = /"AppleClamshellState"\s*=\s*(Yes|No)/.exec(ioreg);
  if (!m) return 'unknown';
  return m[1] === 'Yes' ? 'shut' : 'open';
}

// Lid shut on battery: macOS. Lid unread on battery: treated as shut. Macs Fan Control: that app, whatever the lid.
// On power, a shut lid does not take the fans. No rule held is still Bakery's pane: the buttons stay.
export function holderOf(o: { lid: Lid; battery: boolean; other: boolean; held: boolean }): Holder {
  if (o.other) return 'other';
  const shut = o.lid === 'shut' || (o.lid === 'unknown' && o.battery);
  if (shut && o.battery) return 'macos';
  return 'bakery';
}

export const holderWord = (h: Holder): string => (h === 'other' ? 'Fan Control' : h === 'macos' ? 'macOS' : '');

/**
 * Deterministic identicon colours.
 *
 * Every developer gets a stable gradient derived from their handle, so profiles
 * are visually distinguishable without uploading anything and without calling a
 * third-party avatar service on every page render.
 */
const PALETTE: [number, number][] = [
  [293, 250], // violet → indigo
  [200, 165], // cyan → teal
  [25, 350], // orange → rose
  [150, 190], // green → cyan
  [320, 280], // pink → violet
  [45, 20], // amber → red
  [220, 265], // blue → indigo
  [170, 130], // teal → lime
];

function hash(value: string): number {
  let h = 2166136261;
  for (let i = 0; i < value.length; i += 1) {
    h ^= value.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

export function avatarGradient(seed: string): string {
  const pair = PALETTE[hash(seed) % PALETTE.length] as [number, number];
  return `linear-gradient(135deg, oklch(0.68 0.17 ${pair[0]}), oklch(0.58 0.19 ${pair[1]}))`;
}

/** "Ada Okonkwo" → "AO"; single-word names fall back to two letters. */
export function initials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return '?';
  if (words.length === 1) return (words[0] as string).slice(0, 2).toUpperCase();
  return `${(words[0] as string)[0]}${(words.at(-1) as string)[0]}`.toUpperCase();
}

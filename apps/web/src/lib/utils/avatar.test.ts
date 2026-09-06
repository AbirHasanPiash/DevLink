import { describe, expect, it } from 'vitest';
import { avatarGradient, initials } from './avatar';

describe('initials', () => {
  it.each([
    ['Ada Okonkwo', 'AO'],
    ['Tomás Herrera', 'TH'],
    ['Grace Mbeki Ndlovu', 'GN'],
    ['cher', 'CH'],
    ['  spaced   out  ', 'SO'],
    ['', '?'],
  ])('%s -> %s', (name, expected) => {
    expect(initials(name)).toBe(expected);
  });
});

describe('avatarGradient', () => {
  it('is deterministic for a given handle', () => {
    expect(avatarGradient('ada')).toBe(avatarGradient('ada'));
  });

  it('distinguishes different handles', () => {
    const distinct = new Set(
      ['ada', 'linh', 'marco', 'priya', 'sam', 'yuki', 'noor', 'tomas'].map(avatarGradient),
    );
    // Not a guarantee of uniqueness, but eight seeds should not all collide.
    expect(distinct.size).toBeGreaterThan(4);
  });

  it('produces a valid CSS gradient', () => {
    expect(avatarGradient('ada')).toMatch(
      /^linear-gradient\(135deg, oklch\([^)]+\), oklch\([^)]+\)\)$/,
    );
  });
});

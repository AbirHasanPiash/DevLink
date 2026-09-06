import { Injectable } from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import { hash, verify } from '@node-rs/argon2';

/**
 * Argon2id password hashing.
 *
 * Argon2id won the Password Hashing Competition and is what OWASP recommends
 * first: unlike bcrypt it is memory-hard, which is what actually slows down
 * GPU/ASIC cracking. Parameters follow the OWASP minimum (19 MiB, t=2, p=1).
 *
 * `@node-rs/argon2` ships prebuilt native binaries, so there is no compiler
 * toolchain requirement at install time.
 */
const ARGON2_OPTIONS = {
  memoryCost: 19_456, // 19 MiB
  timeCost: 2,
  parallelism: 1,
  outputLen: 32,
} as const;

@Injectable()
export class PasswordService {
  /**
   * A genuine Argon2id hash of a random value, computed once and reused to burn
   * the same CPU time when an unknown identifier is submitted. Without it a
   * failed login for a non-existent account returns measurably faster than one
   * for a real account, turning the login endpoint into a user-enumeration
   * oracle.
   */
  private decoyHash?: Promise<string>;

  hash(plain: string): Promise<string> {
    return hash(plain, ARGON2_OPTIONS);
  }

  async verify(hashed: string, plain: string): Promise<boolean> {
    try {
      return await verify(hashed, plain, ARGON2_OPTIONS);
    } catch {
      // A malformed stored hash must fail closed, not crash the request.
      return false;
    }
  }

  /** Spends roughly one verification's worth of CPU without revealing anything. */
  async burnTime(plain: string): Promise<void> {
    this.decoyHash ??= hash(randomBytes(32).toString('hex'), ARGON2_OPTIONS);
    await this.verify(await this.decoyHash, plain);
  }
}

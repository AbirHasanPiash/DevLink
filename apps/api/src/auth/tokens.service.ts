import { Inject, Injectable, Logger } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ApiErrorCode, type AccessTokenPayload, type AuthTokens } from '@devlink/contracts';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { ApiException } from '../common/exceptions/api.exception';
import { APP_CONFIG, type AppConfig } from '../config/app-config';
import { PrismaService } from '../prisma/prisma.service';
import { type User, TokenRevocationReason } from '../generated/prisma/client';

export interface TokenContext {
  userAgent?: string;
  ip?: string;
}

interface IssuedTokens extends AuthTokens {
  familyId: string;
}

/**
 * ─────────────────────────────────────────────────────────────────────────────
 * Refresh-token rotation with reuse detection
 * ─────────────────────────────────────────────────────────────────────────────
 *
 * • A login starts a token *family*. Every refresh issues a new token in that
 *   family and revokes the one presented, so a refresh token is single-use.
 *
 * • Only the SHA-256 of a refresh token is stored. A database dump therefore
 *   yields nothing usable. (SHA-256 rather than Argon2 is the right call here:
 *   the token is 256 bits of CSPRNG output, so there is no low-entropy secret
 *   to brute-force, and refresh runs on every page load.)
 *
 * • If an already-revoked token is presented, the family is assumed stolen and
 *   *every* token in it is revoked at once — the attacker and the victim both
 *   get logged out, which is the behaviour you want.
 *
 * • Real clients race: two browser tabs can refresh at the same moment and the
 *   loser would otherwise trip theft detection and log the user out. Replaying a
 *   token within `refreshReuseGraceMs` of its rotation is therefore treated as a
 *   race rather than a theft, and issues a fresh token in the same family.
 *
 * • The grace window applies **only** to tokens revoked by rotation. Every row
 *   records *why* it was revoked, so a token killed by logout or by an earlier
 *   theft detection is dead the instant it is revoked — otherwise the grace
 *   window would quietly re-open a session we had just decided to close.
 */
@Injectable()
export class TokensService {
  private readonly logger = new Logger(TokensService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  /** SHA-256 hex digest — the only form of a refresh token we persist. */
  static hashToken(token: string): string {
    return createHash('sha256').update(token).digest('hex');
  }

  private signAccessToken(user: Pick<User, 'id' | 'username' | 'email'>, familyId: string): string {
    const payload: Omit<AccessTokenPayload, 'iat' | 'exp'> = {
      sub: user.id,
      username: user.username,
      email: user.email,
      sid: familyId,
    };
    return this.jwt.sign(payload, {
      secret: this.config.auth.accessSecret,
      expiresIn: this.config.auth.accessTtlSeconds,
      issuer: 'devlink',
      audience: 'devlink-api',
    });
  }

  /** Starts a new token family (a new login). */
  async issueSession(
    user: Pick<User, 'id' | 'username' | 'email'>,
    context: TokenContext = {},
  ): Promise<IssuedTokens> {
    const familyId = randomUUID();
    return this.issueTokens(user, familyId, context);
  }

  private async issueTokens(
    user: Pick<User, 'id' | 'username' | 'email'>,
    familyId: string,
    context: TokenContext,
    replacesTokenId?: string,
  ): Promise<IssuedTokens> {
    const refreshToken = randomBytes(48).toString('base64url');
    const expiresAt = new Date(Date.now() + this.config.auth.refreshTtlSeconds * 1000);

    const created = await this.prisma.refreshToken.create({
      data: {
        userId: user.id,
        familyId,
        tokenHash: TokensService.hashToken(refreshToken),
        expiresAt,
        userAgent: context.userAgent ?? null,
        ip: context.ip ?? null,
      },
      select: { id: true },
    });

    if (replacesTokenId) {
      await this.prisma.refreshToken.update({
        where: { id: replacesTokenId },
        data: { replacedById: created.id },
      });
    }

    return {
      accessToken: this.signAccessToken(user, familyId),
      refreshToken,
      tokenType: 'Bearer',
      expiresIn: this.config.auth.accessTtlSeconds,
      familyId,
    };
  }

  /**
   * Validates and rotates a refresh token.
   *
   * @throws ApiException when the token is unknown, expired, or belongs to a
   * family that has been revoked.
   */
  async rotate(
    presentedToken: string,
    context: TokenContext = {},
  ): Promise<{ tokens: IssuedTokens; user: User }> {
    const tokenHash = TokensService.hashToken(presentedToken);

    const stored = await this.prisma.refreshToken.findUnique({
      where: { tokenHash },
      include: { user: true },
    });

    if (!stored) throw this.invalidRefresh();

    if (stored.expiresAt.getTime() <= Date.now()) {
      throw this.invalidRefresh('Your session has expired — please sign in again');
    }

    if (stored.revokedAt) {
      const wasRotated = stored.revokedReason === TokenRevocationReason.ROTATED;
      const sinceRevoked = Date.now() - stored.revokedAt.getTime();
      const withinGrace = sinceRevoked <= this.config.auth.refreshReuseGraceMs;

      if (!wasRotated) {
        // Revoked by logout, by a session revocation, or by an earlier theft
        // detection. There is no legitimate reason to see it again.
        throw this.invalidRefresh('This session has ended. Please sign in again.');
      }
      if (!withinGrace) {
        // Replay of a spent token outside the race window: assume theft.
        await this.revokeFamily(stored.familyId, TokenRevocationReason.REUSE_DETECTED);
        this.logger.warn(
          `Refresh token reuse detected for user ${stored.userId}; revoked family ${stored.familyId}`,
        );
        throw this.invalidRefresh(
          'This session was ended for security reasons. Please sign in again.',
        );
      }
      // Inside the window this is two tabs refreshing at once, not an attack.
      this.logger.debug(`Refresh race tolerated for user ${stored.userId}`);
    }

    // Revoke first, then mint: a crash between the two costs one refresh, not a
    // token that stays valid forever.
    const rotated = await this.prisma.refreshToken.updateMany({
      where: { id: stored.id, revokedAt: null },
      data: { revokedAt: new Date(), revokedReason: TokenRevocationReason.ROTATED },
    });

    if (rotated.count === 0 && !stored.revokedAt) {
      // Another request rotated it between our read and write.
      throw this.invalidRefresh();
    }

    const tokens = await this.issueTokens(stored.user, stored.familyId, context, stored.id);
    return { tokens, user: stored.user };
  }

  /** Ends one session (logout). Unknown tokens are ignored — logout is idempotent. */
  async revokeToken(presentedToken: string): Promise<void> {
    await this.prisma.refreshToken.updateMany({
      where: { tokenHash: TokensService.hashToken(presentedToken), revokedAt: null },
      data: { revokedAt: new Date(), revokedReason: TokenRevocationReason.LOGOUT },
    });
  }

  /** Ends every session started from one login. */
  async revokeFamily(
    familyId: string,
    reason: TokenRevocationReason = TokenRevocationReason.SESSION_REVOKED,
  ): Promise<void> {
    await this.prisma.refreshToken.updateMany({
      where: { familyId, revokedAt: null },
      data: { revokedAt: new Date(), revokedReason: reason },
    });
  }

  /** Ends every session for a user (password change, "sign out everywhere"). */
  async revokeAllForUser(userId: string): Promise<void> {
    await this.prisma.refreshToken.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date(), revokedReason: TokenRevocationReason.SESSION_REVOKED },
    });
  }

  /** Housekeeping: drops rows that can no longer authenticate anything. */
  async purgeExpired(): Promise<number> {
    const cutoff = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
    const { count } = await this.prisma.refreshToken.deleteMany({
      where: { OR: [{ expiresAt: { lt: new Date() } }, { revokedAt: { lt: cutoff } }] },
    });
    return count;
  }

  private invalidRefresh(
    message = 'Refresh token is invalid or has already been used',
  ): ApiException {
    return ApiException.unauthenticated(message, ApiErrorCode.REFRESH_TOKEN_INVALID);
  }
}

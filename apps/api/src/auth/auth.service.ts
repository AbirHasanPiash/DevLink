import { Injectable, Logger } from '@nestjs/common';
import {
  type AuthSession,
  type AuthUser,
  type Availability,
  type LoginInput,
  type RegisterInput,
} from '@devlink/contracts';
import { ApiException } from '../common/exceptions/api.exception';
import { PrismaService } from '../prisma/prisma.service';
import { PasswordService } from './password.service';
import { TokensService, type TokenContext } from './tokens.service';
import type { User } from '../generated/prisma/client';

/** Fields every auth response exposes about the signed-in developer. */
const AUTH_USER_SELECT = {
  id: true,
  name: true,
  username: true,
  email: true,
  headline: true,
  avatarUrl: true,
  createdAt: true,
} as const;

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly passwords: PasswordService,
    private readonly tokens: TokensService,
  ) {}

  static toAuthUser(user: Pick<User, keyof typeof AUTH_USER_SELECT>): AuthUser {
    return {
      id: user.id,
      name: user.name,
      username: user.username,
      email: user.email,
      headline: user.headline,
      avatarUrl: user.avatarUrl,
      createdAt: user.createdAt.toISOString(),
    };
  }

  async register(input: RegisterInput, context: TokenContext): Promise<AuthSession> {
    // Check both fields up front so the client can highlight the right input,
    // instead of surfacing whichever unique index happened to fire first.
    const existing = await this.prisma.user.findFirst({
      where: { OR: [{ email: input.email }, { username: input.username }] },
      select: { email: true, username: true },
    });

    if (existing) {
      const field = existing.email === input.email ? 'email' : 'username';
      throw ApiException.conflict(
        field === 'email'
          ? 'An account with that email already exists'
          : 'That username is already taken',
        [{ field, code: 'already_taken', message: `This ${field} is already registered` }],
      );
    }

    const passwordHash = await this.passwords.hash(input.password);

    const user = await this.prisma.user.create({
      data: {
        name: input.name,
        username: input.username,
        email: input.email,
        passwordHash,
        headline: input.headline ?? null,
      },
    });

    this.logger.log(`Registered developer @${user.username}`);
    const tokens = await this.tokens.issueSession(user, context);
    return { user: AuthService.toAuthUser(user), tokens };
  }

  async login(input: LoginInput, context: TokenContext): Promise<AuthSession> {
    const identifier = input.identifier.trim().toLowerCase();

    const user = await this.prisma.user.findFirst({
      where: { OR: [{ email: identifier }, { username: identifier }] },
    });

    if (!user) {
      // Spend the same time we would on a real verification, then fail with the
      // same message, so the endpoint cannot be used to enumerate accounts.
      await this.passwords.burnTime(input.password);
      throw ApiException.invalidCredentials();
    }

    const valid = await this.passwords.verify(user.passwordHash, input.password);
    if (!valid) throw ApiException.invalidCredentials();

    const tokens = await this.tokens.issueSession(user, context);
    return { user: AuthService.toAuthUser(user), tokens };
  }

  async refresh(refreshToken: string, context: TokenContext): Promise<AuthSession> {
    const { tokens, user } = await this.tokens.rotate(refreshToken, context);
    return { user: AuthService.toAuthUser(user), tokens };
  }

  async logout(refreshToken?: string): Promise<void> {
    if (refreshToken) await this.tokens.revokeToken(refreshToken);
  }

  async me(userId: string): Promise<AuthUser> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: AUTH_USER_SELECT,
    });
    if (!user) throw ApiException.unauthenticated('Your account no longer exists');
    return AuthService.toAuthUser(user);
  }

  /** Powers the live "username is available" hint in the sign-up form. */
  async checkAvailability(field: 'username' | 'email', value: string): Promise<Availability> {
    const count = await this.prisma.user.count({
      where: field === 'username' ? { username: value } : { email: value },
    });
    return { available: count === 0, field };
  }
}

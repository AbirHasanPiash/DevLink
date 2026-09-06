import { Test } from '@nestjs/testing';
import { HttpStatus } from '@nestjs/common';
import { ApiException } from '../common/exceptions/api.exception';
import { createPrismaMock, type PrismaMock } from '../common/testing/prisma-mock';
import { PrismaService } from '../prisma/prisma.service';
import { AuthService } from './auth.service';
import { PasswordService } from './password.service';
import { TokensService } from './tokens.service';

const USER_ROW = {
  id: '01a0688a-0cea-7394-ba04-ea592044f721',
  name: 'Ada Okonkwo',
  username: 'ada',
  email: 'ada@devlink.dev',
  passwordHash: '$argon2id$stored',
  headline: 'Backend engineer',
  avatarUrl: null,
  createdAt: new Date('2026-01-01T00:00:00Z'),
};

const TOKENS = {
  accessToken: 'access',
  refreshToken: 'refresh',
  tokenType: 'Bearer' as const,
  expiresIn: 900,
  familyId: 'family',
};

describe('AuthService', () => {
  let service: AuthService;
  let prisma: PrismaMock;
  let passwords: jest.Mocked<PasswordService>;
  let tokens: jest.Mocked<Pick<TokensService, 'issueSession' | 'rotate' | 'revokeToken'>>;

  beforeEach(async () => {
    prisma = createPrismaMock();
    passwords = {
      hash: jest.fn().mockResolvedValue('$argon2id$new'),
      verify: jest.fn().mockResolvedValue(true),
      burnTime: jest.fn().mockResolvedValue(undefined),
    };
    tokens = {
      issueSession: jest.fn().mockResolvedValue(TOKENS),
      rotate: jest.fn().mockResolvedValue({ tokens: TOKENS, user: USER_ROW }),
      revokeToken: jest.fn().mockResolvedValue(undefined),
    };

    const module = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: PrismaService, useValue: prisma },
        { provide: PasswordService, useValue: passwords },
        { provide: TokensService, useValue: tokens },
      ],
    }).compile();

    service = module.get(AuthService);
  });

  describe('register', () => {
    const input = {
      name: 'Ada Okonkwo',
      username: 'ada',
      email: 'ada@devlink.dev',
      password: 'Correct-Horse-9',
    };

    it('hashes the password and never stores the plaintext', async () => {
      prisma.user.findFirst.mockResolvedValue(null);
      prisma.user.create.mockResolvedValue(USER_ROW as never);

      await service.register(input, {});

      expect(passwords.hash).toHaveBeenCalledWith('Correct-Horse-9');
      const created = prisma.user.create.mock.calls[0]?.[0].data as Record<string, unknown>;
      expect(created.passwordHash).toBe('$argon2id$new');
      expect(JSON.stringify(created)).not.toContain('Correct-Horse-9');
    });

    it('returns the session without ever exposing the password hash', async () => {
      prisma.user.findFirst.mockResolvedValue(null);
      prisma.user.create.mockResolvedValue(USER_ROW as never);

      const session = await service.register(input, {});

      expect(session.user).toEqual({
        id: USER_ROW.id,
        name: USER_ROW.name,
        username: USER_ROW.username,
        email: USER_ROW.email,
        headline: USER_ROW.headline,
        avatarUrl: null,
        createdAt: '2026-01-01T00:00:00.000Z',
      });
      expect(JSON.stringify(session)).not.toContain('argon2');
    });

    it('names the email field when the email is taken', async () => {
      prisma.user.findFirst.mockResolvedValue({
        email: 'ada@devlink.dev',
        username: 'someone-else',
      } as never);

      const error = await service.register(input, {}).catch((e: ApiException) => e);

      expect(error).toBeInstanceOf(ApiException);
      expect((error as ApiException).getStatus()).toBe(HttpStatus.CONFLICT);
      expect((error as ApiException).errors[0]?.field).toBe('email');
    });

    it('names the username field when only the username is taken', async () => {
      prisma.user.findFirst.mockResolvedValue({
        email: 'other@devlink.dev',
        username: 'ada',
      } as never);

      const error = await service.register(input, {}).catch((e: ApiException) => e);
      expect((error as ApiException).errors[0]?.field).toBe('username');
    });
  });

  describe('login', () => {
    it('accepts an email address', async () => {
      prisma.user.findFirst.mockResolvedValue(USER_ROW as never);

      const session = await service.login(
        { identifier: 'Ada@DevLink.dev', password: 'Correct-Horse-9' },
        {},
      );

      expect(prisma.user.findFirst).toHaveBeenCalledWith({
        where: { OR: [{ email: 'ada@devlink.dev' }, { username: 'ada@devlink.dev' }] },
      });
      expect(session.user.username).toBe('ada');
    });

    it('accepts a username', async () => {
      prisma.user.findFirst.mockResolvedValue(USER_ROW as never);
      await expect(
        service.login({ identifier: 'ada', password: 'Correct-Horse-9' }, {}),
      ).resolves.toBeDefined();
    });

    it('spends the same CPU time on an unknown account, to avoid user enumeration', async () => {
      prisma.user.findFirst.mockResolvedValue(null);

      const error = await service
        .login({ identifier: 'nobody@devlink.dev', password: 'whatever' }, {})
        .catch((e: ApiException) => e);

      expect(passwords.burnTime).toHaveBeenCalledWith('whatever');
      expect((error as ApiException).getStatus()).toBe(HttpStatus.UNAUTHORIZED);
    });

    it('returns the identical message for a wrong password as for an unknown account', async () => {
      prisma.user.findFirst.mockResolvedValue(null);
      const unknown = await service
        .login({ identifier: 'nobody', password: 'x' }, {})
        .catch((e: Error) => e.message);

      prisma.user.findFirst.mockResolvedValue(USER_ROW as never);
      passwords.verify.mockResolvedValue(false);
      const wrong = await service
        .login({ identifier: 'ada', password: 'x' }, {})
        .catch((e: Error) => e.message);

      expect(unknown).toBe(wrong);
    });

    it('does not issue tokens when the password is wrong', async () => {
      prisma.user.findFirst.mockResolvedValue(USER_ROW as never);
      passwords.verify.mockResolvedValue(false);

      await expect(service.login({ identifier: 'ada', password: 'nope' }, {})).rejects.toThrow();
      expect(tokens.issueSession).not.toHaveBeenCalled();
    });
  });

  describe('logout', () => {
    it('is a no-op when no refresh token is presented', async () => {
      await service.logout(undefined);
      expect(tokens.revokeToken).not.toHaveBeenCalled();
    });

    it('revokes the presented token', async () => {
      await service.logout('rt');
      expect(tokens.revokeToken).toHaveBeenCalledWith('rt');
    });
  });

  describe('me', () => {
    it('rejects a valid token whose account has since been deleted', async () => {
      prisma.user.findUnique.mockResolvedValue(null);
      await expect(service.me(USER_ROW.id)).rejects.toThrow(/no longer exists/);
    });
  });

  describe('checkAvailability', () => {
    it('reports a free username', async () => {
      prisma.user.count.mockResolvedValue(0);
      await expect(service.checkAvailability('username', 'newbie')).resolves.toEqual({
        available: true,
        field: 'username',
      });
    });

    it('reports a taken email', async () => {
      prisma.user.count.mockResolvedValue(1);
      await expect(service.checkAvailability('email', 'ada@devlink.dev')).resolves.toEqual({
        available: false,
        field: 'email',
      });
    });
  });
});

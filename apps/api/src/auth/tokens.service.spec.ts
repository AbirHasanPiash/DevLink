import { Test } from '@nestjs/testing';
import { JwtService } from '@nestjs/jwt';
import { createHash } from 'node:crypto';
import { ApiException } from '../common/exceptions/api.exception';
import { createPrismaMock, type PrismaMock } from '../common/testing/prisma-mock';
import { APP_CONFIG, type AppConfig } from '../config/app-config';
import { PrismaService } from '../prisma/prisma.service';
import { TokensService } from './tokens.service';

const USER = {
  id: '01a0688a-0cea-7394-ba04-ea592044f721',
  username: 'ada',
  email: 'ada@devlink.dev',
};

const GRACE_MS = 20_000;

const config = {
  auth: {
    accessSecret: 'a'.repeat(40),
    refreshSecret: 'b'.repeat(40),
    accessTtl: '15m',
    refreshTtl: '30d',
    accessTtlSeconds: 900,
    refreshTtlSeconds: 2_592_000,
    refreshReuseGraceMs: GRACE_MS,
  },
} as AppConfig;

describe('TokensService', () => {
  let service: TokensService;
  let prisma: PrismaMock;
  let jwt: { sign: jest.Mock };

  beforeEach(async () => {
    prisma = createPrismaMock();
    jwt = { sign: jest.fn().mockReturnValue('signed.access.token') };

    const module = await Test.createTestingModule({
      providers: [
        TokensService,
        { provide: PrismaService, useValue: prisma },
        { provide: JwtService, useValue: jwt },
        { provide: APP_CONFIG, useValue: config },
      ],
    }).compile();

    service = module.get(TokensService);
    prisma.refreshToken.create.mockResolvedValue({ id: 'new-token-row' } as never);
    prisma.refreshToken.updateMany.mockResolvedValue({ count: 1 });
  });

  describe('hashing', () => {
    it('stores only a SHA-256 digest, never the token itself', () => {
      const raw = 'a-refresh-token';
      expect(TokensService.hashToken(raw)).toBe(createHash('sha256').update(raw).digest('hex'));
      expect(TokensService.hashToken(raw)).toHaveLength(64);
    });
  });

  describe('issueSession', () => {
    it('mints a high-entropy refresh token and persists only its hash', async () => {
      const tokens = await service.issueSession(USER);

      expect(tokens.refreshToken).toMatch(/^[A-Za-z0-9_-]{60,}$/);
      expect(tokens.tokenType).toBe('Bearer');
      expect(tokens.expiresIn).toBe(900);

      const persisted = prisma.refreshToken.create.mock.calls[0]?.[0].data as {
        tokenHash: string;
        familyId: string;
      };
      expect(persisted.tokenHash).toBe(TokensService.hashToken(tokens.refreshToken));
      expect(persisted.tokenHash).not.toBe(tokens.refreshToken);
    });

    it('starts a new family per login', async () => {
      const first = await service.issueSession(USER);
      const second = await service.issueSession(USER);
      expect(first.familyId).not.toBe(second.familyId);
    });

    it('records the client fingerprint for session review', async () => {
      await service.issueSession(USER, { ip: '203.0.113.7', userAgent: 'curl/8' });

      expect(prisma.refreshToken.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ ip: '203.0.113.7', userAgent: 'curl/8' }),
        }),
      );
    });
  });

  describe('rotate', () => {
    const storedToken = (overrides: Record<string, unknown> = {}) => ({
      id: 'token-1',
      userId: USER.id,
      familyId: 'family-1',
      tokenHash: 'hash',
      expiresAt: new Date(Date.now() + 60_000),
      revokedAt: null,
      revokedReason: null,
      replacedById: null,
      user: USER,
      ...overrides,
    });

    it('revokes the presented token and issues a new one in the same family', async () => {
      prisma.refreshToken.findUnique.mockResolvedValue(storedToken() as never);

      const { tokens } = await service.rotate('presented');

      expect(prisma.refreshToken.updateMany).toHaveBeenCalledWith({
        where: { id: 'token-1', revokedAt: null },
        data: { revokedAt: expect.any(Date), revokedReason: 'ROTATED' },
      });
      expect(tokens.familyId).toBe('family-1');
      // The rotation is linked, so the chain is auditable.
      expect(prisma.refreshToken.update).toHaveBeenCalledWith({
        where: { id: 'token-1' },
        data: { replacedById: 'new-token-row' },
      });
    });

    it('rejects a token that is not in the database', async () => {
      prisma.refreshToken.findUnique.mockResolvedValue(null);
      await expect(service.rotate('unknown')).rejects.toThrow(ApiException);
    });

    it('rejects an expired token', async () => {
      prisma.refreshToken.findUnique.mockResolvedValue(
        storedToken({ expiresAt: new Date(Date.now() - 1) }) as never,
      );
      await expect(service.rotate('old')).rejects.toThrow(/session has expired/i);
    });

    it('tolerates a replay inside the grace window — two tabs racing, not a theft', async () => {
      prisma.refreshToken.findUnique.mockResolvedValue(
        storedToken({
          revokedAt: new Date(Date.now() - GRACE_MS / 2),
          revokedReason: 'ROTATED',
        }) as never,
      );

      await expect(service.rotate('raced')).resolves.toBeDefined();
      // Crucially, the family survives.
      expect(prisma.refreshToken.updateMany).not.toHaveBeenCalledWith(
        expect.objectContaining({ where: expect.objectContaining({ familyId: 'family-1' }) }),
      );
    });

    it('revokes the whole family when a spent token reappears later', async () => {
      prisma.refreshToken.findUnique.mockResolvedValue(
        storedToken({
          revokedAt: new Date(Date.now() - GRACE_MS - 1_000),
          revokedReason: 'ROTATED',
        }) as never,
      );

      await expect(service.rotate('stolen')).rejects.toThrow(/security reasons/i);
      expect(prisma.refreshToken.updateMany).toHaveBeenCalledWith({
        where: { familyId: 'family-1', revokedAt: null },
        data: { revokedAt: expect.any(Date), revokedReason: 'REUSE_DETECTED' },
      });
    });

    it('never graces a token revoked by logout', async () => {
      prisma.refreshToken.findUnique.mockResolvedValue(
        storedToken({ revokedAt: new Date(), revokedReason: 'LOGOUT' }) as never,
      );
      await expect(service.rotate('logged-out')).rejects.toThrow(/session has ended/i);
    });

    it('never graces a token killed by an earlier theft detection', async () => {
      // Without this, revoking a family would be pointless: the newest token of
      // the compromised family would still be inside its own grace window.
      prisma.refreshToken.findUnique.mockResolvedValue(
        storedToken({ revokedAt: new Date(), revokedReason: 'REUSE_DETECTED' }) as never,
      );
      await expect(service.rotate('compromised')).rejects.toThrow(/session has ended/i);
    });

    it('loses gracefully when another request rotated the token first', async () => {
      prisma.refreshToken.findUnique.mockResolvedValue(storedToken() as never);
      prisma.refreshToken.updateMany.mockResolvedValue({ count: 0 });

      await expect(service.rotate('raced')).rejects.toThrow(ApiException);
    });
  });

  describe('revocation', () => {
    it('records LOGOUT as the reason so the token can never be graced', async () => {
      await service.revokeToken('some-token');

      expect(prisma.refreshToken.updateMany).toHaveBeenCalledWith({
        where: { tokenHash: TokensService.hashToken('some-token'), revokedAt: null },
        data: { revokedAt: expect.any(Date), revokedReason: 'LOGOUT' },
      });
    });

    it('ends every session for a user', async () => {
      await service.revokeAllForUser(USER.id);

      expect(prisma.refreshToken.updateMany).toHaveBeenCalledWith({
        where: { userId: USER.id, revokedAt: null },
        data: { revokedAt: expect.any(Date), revokedReason: 'SESSION_REVOKED' },
      });
    });
  });

  describe('purgeExpired', () => {
    it('deletes tokens that can no longer authenticate anything', async () => {
      prisma.refreshToken.deleteMany.mockResolvedValue({ count: 7 });
      await expect(service.purgeExpired()).resolves.toBe(7);
    });
  });
});

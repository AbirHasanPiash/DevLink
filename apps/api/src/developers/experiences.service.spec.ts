import { Test } from '@nestjs/testing';
import { createPrismaMock, type PrismaMock } from '../common/testing/prisma-mock';
import { PrismaService } from '../prisma/prisma.service';
import { ExperiencesService } from './experiences.service';

const USER_ID = '01a0688a-0cea-7394-ba04-ea592044f721';
const OTHER_ID = '01a0688a-9999-7394-ba04-ea592044f721';

const stored = (overrides: Record<string, unknown> = {}) => ({
  id: 'exp-1',
  userId: USER_ID,
  title: 'Staff Backend Engineer',
  company: 'Paystack',
  employmentType: 'FULL_TIME',
  location: 'Lagos',
  startDate: new Date('2022-03-01T00:00:00Z'),
  endDate: null,
  isCurrent: true,
  description: null,
  technologies: [],
  createdAt: new Date('2026-01-01T00:00:00Z'),
  updatedAt: new Date('2026-01-01T00:00:00Z'),
  ...overrides,
});

describe('ExperiencesService', () => {
  let service: ExperiencesService;
  let prisma: PrismaMock;

  beforeEach(async () => {
    prisma = createPrismaMock();
    const module = await Test.createTestingModule({
      providers: [ExperiencesService, { provide: PrismaService, useValue: prisma }],
    }).compile();
    service = module.get(ExperiencesService);
    prisma.experience.count.mockResolvedValue(0);
  });

  describe('create', () => {
    it('parses dates at UTC midnight so no timezone can shift the day', async () => {
      prisma.experience.create.mockResolvedValue(stored() as never);

      await service.create(USER_ID, {
        title: 'Staff Backend Engineer',
        company: 'Paystack',
        employmentType: 'FULL_TIME',
        startDate: '2022-03-01',
        isCurrent: true,
        technologies: [],
      });

      const data = prisma.experience.create.mock.calls[0]?.[0]?.data as { startDate: Date };
      expect(data.startDate.toISOString()).toBe('2022-03-01T00:00:00.000Z');
    });

    it('returns dates as plain YYYY-MM-DD, not timestamps', async () => {
      prisma.experience.create.mockResolvedValue(
        stored({ endDate: new Date('2024-05-31T00:00:00Z'), isCurrent: false }) as never,
      );

      const experience = await service.create(USER_ID, {
        title: 'Engineer',
        company: 'Acme',
        employmentType: 'FULL_TIME',
        startDate: '2022-03-01',
        endDate: '2024-05-31',
        isCurrent: false,
        technologies: [],
      });

      expect(experience.startDate).toBe('2022-03-01');
      expect(experience.endDate).toBe('2024-05-31');
    });

    it('caps how many roles one profile can list', async () => {
      prisma.experience.count.mockResolvedValue(30);

      await expect(
        service.create(USER_ID, {
          title: 'Engineer',
          company: 'Acme',
          employmentType: 'FULL_TIME',
          startDate: '2022-03-01',
          isCurrent: true,
          technologies: [],
        }),
      ).rejects.toThrow(/at most 30 roles/);
    });
  });

  describe('update', () => {
    // PATCH merges into the stored row, so the cross-field rules have to be
    // re-checked against the *result* — the payload alone is not enough.
    it('rejects an end date on a role that is still marked current', async () => {
      prisma.experience.findUnique.mockResolvedValue(stored({ isCurrent: true }) as never);

      await expect(service.update(USER_ID, 'exp-1', { endDate: '2025-01-01' })).rejects.toThrow(
        /current role cannot have an end date/,
      );
    });

    it('accepts an end date when the same request also clears isCurrent', async () => {
      prisma.experience.findUnique.mockResolvedValue(stored({ isCurrent: true }) as never);
      prisma.experience.update.mockResolvedValue(
        stored({ isCurrent: false, endDate: new Date('2025-01-01T00:00:00Z') }) as never,
      );

      await expect(
        service.update(USER_ID, 'exp-1', { endDate: '2025-01-01', isCurrent: false }),
      ).resolves.toBeDefined();
    });

    it('rejects clearing isCurrent without supplying an end date', async () => {
      prisma.experience.findUnique.mockResolvedValue(stored({ isCurrent: true }) as never);

      await expect(service.update(USER_ID, 'exp-1', { isCurrent: false })).rejects.toThrow(
        /Add an end date/,
      );
    });

    it('rejects an end date before the stored start date', async () => {
      prisma.experience.findUnique.mockResolvedValue(
        stored({ isCurrent: false, endDate: new Date('2024-01-01T00:00:00Z') }) as never,
      );

      await expect(service.update(USER_ID, 'exp-1', { endDate: '2021-01-01' })).rejects.toThrow(
        /on or after the start date/,
      );
    });

    it("refuses to touch someone else's role", async () => {
      prisma.experience.findUnique.mockResolvedValue(stored({ userId: OTHER_ID }) as never);
      await expect(service.update(USER_ID, 'exp-1', { title: 'Hijacked' })).rejects.toThrow(
        /belongs to someone else/,
      );
    });

    it('404s for an unknown role', async () => {
      prisma.experience.findUnique.mockResolvedValue(null);
      await expect(service.update(USER_ID, 'nope', { title: 'X' })).rejects.toThrow(
        /Experience not found/,
      );
    });
  });

  describe('remove', () => {
    it("refuses to delete someone else's role", async () => {
      prisma.experience.findUnique.mockResolvedValue({ userId: OTHER_ID } as never);
      await expect(service.remove(USER_ID, 'exp-1')).rejects.toThrow(/belongs to someone else/);
    });
  });
});

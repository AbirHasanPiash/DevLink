import { Test } from '@nestjs/testing';
import { createPrismaMock, type PrismaMock } from '../common/testing/prisma-mock';
import { PrismaService } from '../prisma/prisma.service';
import { SkillsService } from './skills.service';

const USER_ID = '01a0688a-0cea-7394-ba04-ea592044f721';

const skill = (overrides: Record<string, unknown> = {}) => ({
  id: 'skill-1',
  userId: USER_ID,
  name: 'TypeScript',
  level: 'EXPERT',
  yearsOfExperience: 8,
  position: 0,
  createdAt: new Date('2026-01-01T00:00:00Z'),
  updatedAt: new Date('2026-01-01T00:00:00Z'),
  ...overrides,
});

describe('SkillsService', () => {
  let service: SkillsService;
  let prisma: PrismaMock;

  beforeEach(async () => {
    prisma = createPrismaMock();
    const module = await Test.createTestingModule({
      providers: [SkillsService, { provide: PrismaService, useValue: prisma }],
    }).compile();
    service = module.get(SkillsService);
  });

  describe('create', () => {
    it('appends the new skill at the end of the list', async () => {
      prisma.$transaction.mockResolvedValueOnce([3, null] as never);
      prisma.skill.create.mockResolvedValue(skill({ position: 3 }) as never);

      const created = await service.create(USER_ID, { name: 'Go', level: 'INTERMEDIATE' });

      expect(prisma.skill.create.mock.calls[0]?.[0]?.data).toMatchObject({ position: 3 });
      expect(created.position).toBe(3);
    });

    it('rejects a duplicate regardless of casing', async () => {
      prisma.$transaction.mockResolvedValueOnce([2, { id: 'skill-1' }] as never);

      await expect(
        service.create(USER_ID, { name: 'typescript', level: 'EXPERT' }),
      ).rejects.toThrow(/already on your profile/);
    });

    it('caps the number of skills on one profile', async () => {
      prisma.$transaction.mockResolvedValueOnce([40, null] as never);

      await expect(service.create(USER_ID, { name: 'Go', level: 'EXPERT' })).rejects.toThrow(
        /at most 40 skills/,
      );
    });
  });

  describe('reorder', () => {
    it('writes the requested order', async () => {
      prisma.skill.findMany
        .mockResolvedValueOnce([{ id: 'a' }, { id: 'b' }, { id: 'c' }] as never)
        .mockResolvedValueOnce([] as never);

      await service.reorder(USER_ID, { skillIds: ['c', 'a', 'b'] });

      const positions = prisma.skill.update.mock.calls.map((call) => [
        (call[0].where as { id: string }).id,
        (call[0].data as { position: number }).position,
      ]);
      expect(positions).toEqual([
        ['c', 0],
        ['a', 1],
        ['b', 2],
      ]);
    });

    it('keeps skills the client did not know about, instead of dropping them', async () => {
      // A stale tab must not silently delete a skill added from another device.
      prisma.skill.findMany
        .mockResolvedValueOnce([{ id: 'a' }, { id: 'b' }, { id: 'unknown-to-client' }] as never)
        .mockResolvedValueOnce([] as never);

      await service.reorder(USER_ID, { skillIds: ['b', 'a'] });

      const ids = prisma.skill.update.mock.calls.map(
        (call) => (call[0].where as { id: string }).id,
      );
      expect(ids).toEqual(['b', 'a', 'unknown-to-client']);
    });

    it('refuses ids the caller does not own', async () => {
      prisma.skill.findMany.mockResolvedValueOnce([{ id: 'a' }] as never);

      await expect(service.reorder(USER_ID, { skillIds: ['a', 'someone-elses'] })).rejects.toThrow(
        /not on your profile/,
      );
    });
  });

  describe('ownership', () => {
    it("refuses to update someone else's skill", async () => {
      prisma.skill.findUnique.mockResolvedValue({ userId: 'another-user' } as never);
      await expect(service.update(USER_ID, 'skill-1', { level: 'EXPERT' })).rejects.toThrow(
        /belongs to someone else/,
      );
    });

    it('404s for an unknown skill', async () => {
      prisma.skill.findUnique.mockResolvedValue(null);
      await expect(service.remove(USER_ID, 'nope')).rejects.toThrow(/Skill not found/);
    });
  });
});

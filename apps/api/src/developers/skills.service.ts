import { Injectable } from '@nestjs/common';
import type {
  CreateSkillInput,
  ReorderSkillsInput,
  Skill,
  UpdateSkillInput,
} from '@devlink/contracts';
import { ApiException } from '../common/exceptions/api.exception';
import { PrismaService } from '../prisma/prisma.service';
import { toSkill } from './developers.mapper';

const MAX_SKILLS_PER_DEVELOPER = 40;

@Injectable()
export class SkillsService {
  constructor(private readonly prisma: PrismaService) {}

  async list(userId: string): Promise<Skill[]> {
    const skills = await this.prisma.skill.findMany({
      where: { userId },
      orderBy: [{ position: 'asc' }, { createdAt: 'asc' }],
    });
    return skills.map(toSkill);
  }

  async create(userId: string, input: CreateSkillInput): Promise<Skill> {
    const [count, duplicate] = await this.prisma.$transaction([
      this.prisma.skill.count({ where: { userId } }),
      this.prisma.skill.findFirst({
        where: { userId, name: { equals: input.name, mode: 'insensitive' } },
        select: { id: true },
      }),
    ]);

    if (count >= MAX_SKILLS_PER_DEVELOPER) {
      throw ApiException.validation(
        `A profile can list at most ${MAX_SKILLS_PER_DEVELOPER} skills`,
      );
    }
    if (duplicate) {
      throw ApiException.conflict(`${input.name} is already on your profile`, [
        { field: 'name', code: 'duplicate_skill', message: 'This skill is already listed' },
      ]);
    }

    const skill = await this.prisma.skill.create({
      data: {
        userId,
        name: input.name,
        level: input.level,
        yearsOfExperience: input.yearsOfExperience ?? null,
        // New skills go to the end of the list.
        position: count,
      },
    });
    return toSkill(skill);
  }

  async update(userId: string, skillId: string, input: UpdateSkillInput): Promise<Skill> {
    await this.assertOwned(userId, skillId);

    const skill = await this.prisma.skill.update({
      where: { id: skillId },
      data: {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.level !== undefined ? { level: input.level } : {}),
        ...(input.yearsOfExperience !== undefined
          ? { yearsOfExperience: input.yearsOfExperience ?? null }
          : {}),
      },
    });
    return toSkill(skill);
  }

  async remove(userId: string, skillId: string): Promise<void> {
    await this.assertOwned(userId, skillId);
    await this.prisma.skill.delete({ where: { id: skillId } });
  }

  /**
   * Persists a drag-and-drop reorder. Any skill the caller owns that is missing
   * from `skillIds` keeps its relative order after the listed ones, so a stale
   * client cannot silently drop a skill it did not know about.
   */
  async reorder(userId: string, input: ReorderSkillsInput): Promise<Skill[]> {
    const owned = await this.prisma.skill.findMany({
      where: { userId },
      select: { id: true },
      orderBy: [{ position: 'asc' }, { createdAt: 'asc' }],
    });
    const ownedIds = new Set(owned.map((skill) => skill.id));

    const unknown = input.skillIds.find((id) => !ownedIds.has(id));
    if (unknown) throw ApiException.notFound('Skill', 'One of those skills is not on your profile');

    const ordered = [
      ...input.skillIds,
      ...owned.map((skill) => skill.id).filter((id) => !input.skillIds.includes(id)),
    ];

    await this.prisma.$transaction(
      ordered.map((id, position) =>
        this.prisma.skill.update({ where: { id }, data: { position } }),
      ),
    );

    return this.list(userId);
  }

  private async assertOwned(userId: string, skillId: string): Promise<void> {
    const skill = await this.prisma.skill.findUnique({
      where: { id: skillId },
      select: { userId: true },
    });
    if (!skill) throw ApiException.notFound('Skill');
    if (skill.userId !== userId) throw ApiException.forbidden('That skill belongs to someone else');
  }
}

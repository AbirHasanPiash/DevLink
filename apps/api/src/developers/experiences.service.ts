import { Injectable } from '@nestjs/common';
import type { CreateExperienceInput, Experience, UpdateExperienceInput } from '@devlink/contracts';
import { ApiException } from '../common/exceptions/api.exception';
import { PrismaService } from '../prisma/prisma.service';
import { toExperience } from './developers.mapper';

const MAX_EXPERIENCES_PER_DEVELOPER = 30;

/** `YYYY-MM-DD` → a UTC midnight Date, so no timezone can shift the day. */
const toDate = (value: string): Date => new Date(`${value}T00:00:00.000Z`);

@Injectable()
export class ExperiencesService {
  constructor(private readonly prisma: PrismaService) {}

  async list(userId: string): Promise<Experience[]> {
    const experiences = await this.prisma.experience.findMany({
      where: { userId },
      orderBy: [{ isCurrent: 'desc' }, { startDate: 'desc' }],
    });
    return experiences.map(toExperience);
  }

  async create(userId: string, input: CreateExperienceInput): Promise<Experience> {
    const count = await this.prisma.experience.count({ where: { userId } });
    if (count >= MAX_EXPERIENCES_PER_DEVELOPER) {
      throw ApiException.validation(
        `A profile can list at most ${MAX_EXPERIENCES_PER_DEVELOPER} roles`,
      );
    }

    const experience = await this.prisma.experience.create({
      data: {
        userId,
        title: input.title,
        company: input.company,
        employmentType: input.employmentType,
        location: input.location ?? null,
        startDate: toDate(input.startDate),
        endDate: input.endDate ? toDate(input.endDate) : null,
        isCurrent: input.isCurrent,
        description: input.description ?? null,
        technologies: input.technologies,
      },
    });
    return toExperience(experience);
  }

  /**
   * PATCH merges into the stored row, so the cross-field date rules have to be
   * re-checked against the *result* — the request alone cannot be trusted to
   * contain every field involved.
   */
  async update(
    userId: string,
    experienceId: string,
    input: UpdateExperienceInput,
  ): Promise<Experience> {
    const existing = await this.prisma.experience.findUnique({ where: { id: experienceId } });
    if (!existing) throw ApiException.notFound('Experience');
    if (existing.userId !== userId) {
      throw ApiException.forbidden('That role belongs to someone else');
    }

    const startDate = input.startDate ? toDate(input.startDate) : existing.startDate;
    const isCurrent = input.isCurrent ?? existing.isCurrent;
    const endDate =
      input.endDate === undefined
        ? existing.endDate
        : input.endDate === null
          ? null
          : toDate(input.endDate);

    if (isCurrent && endDate) {
      throw ApiException.validation('A current role cannot have an end date', [
        { field: 'endDate', code: 'current_with_end_date', message: 'Remove the end date' },
      ]);
    }
    if (!isCurrent && !endDate) {
      throw ApiException.validation('Add an end date, or mark this role as current', [
        { field: 'endDate', code: 'end_date_required', message: 'End date is required' },
      ]);
    }
    if (endDate && endDate < startDate) {
      throw ApiException.validation('End date must be on or after the start date', [
        { field: 'endDate', code: 'end_before_start', message: 'End date precedes start date' },
      ]);
    }

    const experience = await this.prisma.experience.update({
      where: { id: experienceId },
      data: {
        ...(input.title !== undefined ? { title: input.title } : {}),
        ...(input.company !== undefined ? { company: input.company } : {}),
        ...(input.employmentType !== undefined ? { employmentType: input.employmentType } : {}),
        ...(input.location !== undefined ? { location: input.location ?? null } : {}),
        ...(input.description !== undefined ? { description: input.description ?? null } : {}),
        ...(input.technologies !== undefined ? { technologies: input.technologies } : {}),
        startDate,
        endDate,
        isCurrent,
      },
    });
    return toExperience(experience);
  }

  async remove(userId: string, experienceId: string): Promise<void> {
    const existing = await this.prisma.experience.findUnique({
      where: { id: experienceId },
      select: { userId: true },
    });
    if (!existing) throw ApiException.notFound('Experience');
    if (existing.userId !== userId) {
      throw ApiException.forbidden('That role belongs to someone else');
    }
    await this.prisma.experience.delete({ where: { id: experienceId } });
  }
}

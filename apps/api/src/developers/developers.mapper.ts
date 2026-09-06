import type {
  DeveloperListItem,
  DeveloperProfile,
  DeveloperSummary,
  Experience as ExperienceContract,
  Skill as SkillContract,
} from '@devlink/contracts';
import type { Experience, Skill, User } from '../generated/prisma/client';

export const DEVELOPER_SUMMARY_SELECT = {
  id: true,
  username: true,
  name: true,
  headline: true,
  avatarUrl: true,
} as const;

export type DeveloperSummaryRow = Pick<User, keyof typeof DEVELOPER_SUMMARY_SELECT>;

export function toDeveloperSummary(row: DeveloperSummaryRow): DeveloperSummary {
  return {
    id: row.id,
    username: row.username,
    name: row.name,
    headline: row.headline,
    avatarUrl: row.avatarUrl,
  };
}

export function toSkill(skill: Skill): SkillContract {
  return {
    id: skill.id,
    name: skill.name,
    level: skill.level,
    yearsOfExperience: skill.yearsOfExperience,
    position: skill.position,
    createdAt: skill.createdAt.toISOString(),
    updatedAt: skill.updatedAt.toISOString(),
  };
}

/** Dates are stored as `date` (no time) and returned as plain `YYYY-MM-DD`. */
const toIsoDate = (value: Date | null): string | null =>
  value ? value.toISOString().slice(0, 10) : null;

export function toExperience(experience: Experience): ExperienceContract {
  return {
    id: experience.id,
    title: experience.title,
    company: experience.company,
    employmentType: experience.employmentType,
    location: experience.location,
    startDate: toIsoDate(experience.startDate) as string,
    endDate: toIsoDate(experience.endDate),
    isCurrent: experience.isCurrent,
    description: experience.description,
    technologies: experience.technologies,
    createdAt: experience.createdAt.toISOString(),
    updatedAt: experience.updatedAt.toISOString(),
  };
}

export type DeveloperProfileRow = User & { skills: Skill[]; experiences: Experience[] };

export function toDeveloperProfile(row: DeveloperProfileRow, viewerId?: string): DeveloperProfile {
  const isSelf = viewerId === row.id;

  return {
    ...toDeveloperSummary(row),
    bio: row.bio,
    location: row.location,
    websiteUrl: row.websiteUrl,
    githubUrl: row.githubUrl,
    linkedinUrl: row.linkedinUrl,
    twitterUrl: row.twitterUrl,
    availableForWork: row.availableForWork,
    // An email address is personal data: it is only ever returned to its owner.
    email: isSelf ? row.email : null,
    isSelf,
    skills: row.skills.map(toSkill),
    experiences: row.experiences.map(toExperience),
    stats: {
      postCount: row.postCount,
      commentCount: row.commentCount,
      reputation: row.reputation,
    },
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export type DeveloperListRow = User & { skills: Pick<Skill, 'id' | 'name' | 'level'>[] };

export function toDeveloperListItem(row: DeveloperListRow): DeveloperListItem {
  return {
    ...toDeveloperSummary(row),
    location: row.location,
    availableForWork: row.availableForWork,
    topSkills: row.skills.map((skill) => ({
      id: skill.id,
      name: skill.name,
      level: skill.level,
    })),
    stats: {
      postCount: row.postCount,
      commentCount: row.commentCount,
      reputation: row.reputation,
    },
    createdAt: row.createdAt.toISOString(),
  };
}

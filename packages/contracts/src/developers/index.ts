import { z } from 'zod';
import {
  IdSchema,
  IsoDateSchema,
  NameSchema,
  OptionalText,
  UrlSchema,
  UsernameSchema,
} from '../common/primitives';
import { OffsetQuerySchema } from '../common/pagination';

/* ── Skills ────────────────────────────────────────────────────────────────── */

export const SKILL_LEVELS = ['BEGINNER', 'INTERMEDIATE', 'ADVANCED', 'EXPERT'] as const;
export const SkillLevelSchema = z
  .enum(SKILL_LEVELS)
  .meta({ description: 'Self-assessed proficiency' });
export type SkillLevel = z.infer<typeof SkillLevelSchema>;

export const SKILL_LEVEL_LABELS: Record<SkillLevel, string> = {
  BEGINNER: 'Beginner',
  INTERMEDIATE: 'Intermediate',
  ADVANCED: 'Advanced',
  EXPERT: 'Expert',
};

export const SkillNameSchema = z
  .string()
  .trim()
  .min(1, 'Skill name is required')
  .max(40, 'Skill name must be at most 40 characters')
  .meta({ description: 'Technology or discipline', example: 'TypeScript' });

export const CreateSkillSchema = z.object({
  name: SkillNameSchema,
  level: SkillLevelSchema.default('INTERMEDIATE'),
  yearsOfExperience: z.coerce
    .number()
    .int()
    .min(0)
    .max(60)
    .optional()
    .meta({ description: 'Whole years of hands-on experience', example: 5 }),
});
export type CreateSkillInput = z.infer<typeof CreateSkillSchema>;

export const UpdateSkillSchema = CreateSkillSchema.partial();
export type UpdateSkillInput = z.infer<typeof UpdateSkillSchema>;

/** Bulk reorder — the profile editor drags skills around and saves the order once. */
export const ReorderSkillsSchema = z.object({ skillIds: z.array(IdSchema).min(1).max(100) });
export type ReorderSkillsInput = z.infer<typeof ReorderSkillsSchema>;

export const SkillSchema = z.object({
  id: IdSchema,
  name: z.string(),
  level: SkillLevelSchema,
  yearsOfExperience: z.number().int().nullable(),
  position: z.number().int(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type Skill = z.infer<typeof SkillSchema>;

/* ── Experiences ───────────────────────────────────────────────────────────── */

export const EMPLOYMENT_TYPES = [
  'FULL_TIME',
  'PART_TIME',
  'CONTRACT',
  'FREELANCE',
  'INTERNSHIP',
  'OPEN_SOURCE',
] as const;
export const EmploymentTypeSchema = z.enum(EMPLOYMENT_TYPES);
export type EmploymentType = z.infer<typeof EmploymentTypeSchema>;

export const EMPLOYMENT_TYPE_LABELS: Record<EmploymentType, string> = {
  FULL_TIME: 'Full-time',
  PART_TIME: 'Part-time',
  CONTRACT: 'Contract',
  FREELANCE: 'Freelance',
  INTERNSHIP: 'Internship',
  OPEN_SOURCE: 'Open source',
};

const ExperienceBase = z.object({
  title: z.string().trim().min(2).max(100).meta({ example: 'Senior Backend Engineer' }),
  company: z.string().trim().min(1).max(100).meta({ example: 'Vercel' }),
  employmentType: EmploymentTypeSchema.default('FULL_TIME'),
  location: OptionalText(100).meta({ example: 'Remote — EU' }),
  startDate: IsoDateSchema,
  endDate: IsoDateSchema.nullish(),
  isCurrent: z.boolean().default(false),
  description: OptionalText(2000).meta({
    description: 'What you worked on. Plain text; newlines preserved.',
  }),
  technologies: z
    .array(z.string().trim().min(1).max(40))
    .max(20)
    .default([])
    .meta({ description: 'Stack used in this role', example: ['NestJS', 'PostgreSQL'] }),
});

/**
 * Cross-field rules that a plain field-by-field schema cannot express:
 * a current role has no end date, and a finished role cannot end before it began.
 */
export const CreateExperienceSchema = ExperienceBase.refine(
  (value) => !(value.isCurrent && value.endDate),
  { message: 'A current role cannot have an end date', path: ['endDate'] },
)
  .refine((value) => value.isCurrent || Boolean(value.endDate), {
    message: 'Add an end date, or mark this role as current',
    path: ['endDate'],
  })
  .refine((value) => !value.endDate || value.endDate >= value.startDate, {
    message: 'End date must be on or after the start date',
    path: ['endDate'],
  });
export type CreateExperienceInput = z.infer<typeof CreateExperienceSchema>;

/**
 * PATCH semantics: every field optional, but if the payload touches any date
 * field we still validate the resulting combination on the server against the
 * merged record (see ExperiencesService).
 */
export const UpdateExperienceSchema = ExperienceBase.partial();
export type UpdateExperienceInput = z.infer<typeof UpdateExperienceSchema>;

export const ExperienceSchema = z.object({
  id: IdSchema,
  title: z.string(),
  company: z.string(),
  employmentType: EmploymentTypeSchema,
  location: z.string().nullable(),
  startDate: z.string(),
  endDate: z.string().nullable(),
  isCurrent: z.boolean(),
  description: z.string().nullable(),
  technologies: z.array(z.string()),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type Experience = z.infer<typeof ExperienceSchema>;

/* ── Developer profile ─────────────────────────────────────────────────────── */

export const UpdateProfileSchema = z.object({
  name: NameSchema.optional(),
  headline: OptionalText(120).meta({ example: 'Distributed systems, mostly Rust' }),
  bio: OptionalText(600).meta({ description: 'Short markdown-free biography' }),
  location: OptionalText(100).meta({ example: 'Lisbon, Portugal' }),
  websiteUrl: UrlSchema.nullish(),
  githubUrl: UrlSchema.nullish(),
  linkedinUrl: UrlSchema.nullish(),
  twitterUrl: UrlSchema.nullish(),
  availableForWork: z.boolean().optional(),
});
export type UpdateProfileInput = z.infer<typeof UpdateProfileSchema>;

/** Compact author reference embedded in posts, comments and lists. */
export const DeveloperSummarySchema = z
  .object({
    id: IdSchema,
    username: z.string(),
    name: z.string(),
    headline: z.string().nullable(),
    avatarUrl: z.string().nullable(),
  })
  .meta({ id: 'DeveloperSummary' });
export type DeveloperSummary = z.infer<typeof DeveloperSummarySchema>;

export const DeveloperStatsSchema = z
  .object({
    postCount: z.number().int(),
    commentCount: z.number().int(),
    /** Sum of `score` across the developer's posts — DevLink's reputation proxy. */
    reputation: z.number().int(),
  })
  .meta({ id: 'DeveloperStats' });
export type DeveloperStats = z.infer<typeof DeveloperStatsSchema>;

export const DeveloperListItemSchema = DeveloperSummarySchema.extend({
  location: z.string().nullable(),
  availableForWork: z.boolean(),
  topSkills: z.array(SkillSchema.pick({ id: true, name: true, level: true })),
  stats: DeveloperStatsSchema,
  createdAt: z.string(),
});
export type DeveloperListItem = z.infer<typeof DeveloperListItemSchema>;

export const DeveloperProfileSchema = DeveloperSummarySchema.extend({
  bio: z.string().nullable(),
  location: z.string().nullable(),
  websiteUrl: z.string().nullable(),
  githubUrl: z.string().nullable(),
  linkedinUrl: z.string().nullable(),
  twitterUrl: z.string().nullable(),
  availableForWork: z.boolean(),
  /** Only present when the profile belongs to the authenticated caller. */
  email: z.string().nullable(),
  isSelf: z.boolean(),
  skills: z.array(SkillSchema),
  experiences: z.array(ExperienceSchema),
  stats: DeveloperStatsSchema,
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type DeveloperProfile = z.infer<typeof DeveloperProfileSchema>;

export const DEVELOPER_SORTS = ['reputation', 'recent', 'active'] as const;
export const DeveloperSortSchema = z.enum(DEVELOPER_SORTS);
export type DeveloperSort = z.infer<typeof DeveloperSortSchema>;

export const DeveloperQuerySchema = OffsetQuerySchema.extend({
  q: OptionalText(80).meta({ description: 'Match on name, username or headline' }),
  skill: OptionalText(40).meta({ description: 'Filter by skill name (case-insensitive)' }),
  availableForWork: z
    .enum(['true', 'false'])
    .optional()
    .transform((value) => (value === undefined ? undefined : value === 'true'))
    .meta({ description: 'Only developers open to work' }),
  sort: DeveloperSortSchema.default('reputation'),
});
export type DeveloperQuery = z.infer<typeof DeveloperQuerySchema>;

/** Username in a route param (`/developers/:username`). */
export const UsernameParamSchema = z.object({ username: UsernameSchema });

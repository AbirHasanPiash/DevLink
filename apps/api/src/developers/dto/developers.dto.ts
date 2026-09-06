import {
  CreateExperienceSchema,
  CreateSkillSchema,
  DeveloperListItemSchema,
  DeveloperProfileSchema,
  DeveloperQuerySchema,
  ExperienceSchema,
  PostQuerySchema,
  ReorderSkillsSchema,
  SkillSchema,
  UpdateExperienceSchema,
  UpdateProfileSchema,
  UpdateSkillSchema,
} from '@devlink/contracts';
import { createZodDto } from 'nestjs-zod';

export class DeveloperQueryDto extends createZodDto(DeveloperQuerySchema) {}
export class UpdateProfileDto extends createZodDto(UpdateProfileSchema) {}
export class CreateSkillDto extends createZodDto(CreateSkillSchema) {}
export class UpdateSkillDto extends createZodDto(UpdateSkillSchema) {}
export class ReorderSkillsDto extends createZodDto(ReorderSkillsSchema) {}
export class CreateExperienceDto extends createZodDto(CreateExperienceSchema) {}
export class UpdateExperienceDto extends createZodDto(UpdateExperienceSchema) {}
export class DeveloperPostsQueryDto extends createZodDto(
  PostQuerySchema.omit({ author: true, liked: true }),
) {}

export class DeveloperListItemResponseDto extends createZodDto(DeveloperListItemSchema) {}
export class DeveloperProfileResponseDto extends createZodDto(DeveloperProfileSchema) {}
export class SkillResponseDto extends createZodDto(SkillSchema) {}
export class ExperienceResponseDto extends createZodDto(ExperienceSchema) {}

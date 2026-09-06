import { TagQuerySchema, TagSchema } from '@devlink/contracts';
import { createZodDto } from 'nestjs-zod';

export class TagQueryDto extends createZodDto(TagQuerySchema) {}
export class TagResponseDto extends createZodDto(TagSchema) {}

import {
  CreatePostSchema,
  PostDetailSchema,
  PostQuerySchema,
  PostSummarySchema,
  UpdatePostSchema,
} from '@devlink/contracts';
import { createZodDto } from 'nestjs-zod';

export class CreatePostDto extends createZodDto(CreatePostSchema) {}
export class UpdatePostDto extends createZodDto(UpdatePostSchema) {}
export class PostQueryDto extends createZodDto(PostQuerySchema) {}
export class PostSummaryResponseDto extends createZodDto(PostSummarySchema) {}
export class PostDetailResponseDto extends createZodDto(PostDetailSchema) {}

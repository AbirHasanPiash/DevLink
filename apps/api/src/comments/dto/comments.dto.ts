import {
  CommentQuerySchema,
  CommentSchema,
  CreateCommentSchema,
  ReplyQuerySchema,
  UpdateCommentSchema,
} from '@devlink/contracts';
import { createZodDto } from 'nestjs-zod';

export class CreateCommentDto extends createZodDto(CreateCommentSchema) {}
export class UpdateCommentDto extends createZodDto(UpdateCommentSchema) {}
export class CommentQueryDto extends createZodDto(CommentQuerySchema) {}
export class ReplyQueryDto extends createZodDto(ReplyQuerySchema) {}
export class CommentResponseDto extends createZodDto(CommentSchema) {}

import { ReactionStateSchema, SetReactionSchema } from '@devlink/contracts';
import { createZodDto } from 'nestjs-zod';

export class SetReactionDto extends createZodDto(SetReactionSchema) {}
export class ReactionStateResponseDto extends createZodDto(ReactionStateSchema) {}

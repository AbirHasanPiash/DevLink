import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ApiErrorCode } from '@devlink/contracts';

/**
 * Swagger models for the envelope itself.
 *
 * The payload schemas come from zod (via `createZodDto`); these outer shapes are
 * plain decorated classes so the generated document describes exactly what goes
 * over the wire, wrapper included.
 */

export class ResponseMetaModel {
  @ApiProperty({ example: '01JMV5R4H0Z4W3Q7C2S6N8K1TQ', description: 'Also sent as x-request-id' })
  requestId!: string;

  @ApiProperty({ example: '2026-02-11T09:30:00.000Z' })
  timestamp!: string;
}

export class CursorPaginationModel {
  @ApiProperty({ example: 20 }) limit!: number;
  @ApiProperty({ example: 20 }) count!: number;
  @ApiProperty({ example: true }) hasMore!: boolean;
  @ApiProperty({
    type: String,
    nullable: true,
    example: 'eyJoIjoxLjcyLCJpIjoiMDE4Zi0uLi4ifQ',
    description: 'Pass back as `cursor` to fetch the next page',
  })
  nextCursor!: string | null;
}

export class OffsetPaginationModel {
  @ApiProperty({ example: 1 }) page!: number;
  @ApiProperty({ example: 20 }) limit!: number;
  @ApiProperty({ example: 137 }) total!: number;
  @ApiProperty({ example: 7 }) totalPages!: number;
  @ApiProperty({ example: true }) hasMore!: boolean;
}

export class CursorResponseMetaModel extends ResponseMetaModel {
  @ApiProperty({ type: CursorPaginationModel }) pagination!: CursorPaginationModel;
}

export class OffsetResponseMetaModel extends ResponseMetaModel {
  @ApiProperty({ type: OffsetPaginationModel }) pagination!: OffsetPaginationModel;
}

export class SuccessEnvelopeModel {
  @ApiProperty({ example: true }) success!: boolean;
  @ApiPropertyOptional({ example: 'Post created' }) message?: string;
  @ApiProperty({ type: ResponseMetaModel }) meta!: ResponseMetaModel;
}

export class CursorEnvelopeModel {
  @ApiProperty({ example: true }) success!: boolean;
  @ApiProperty({ type: CursorResponseMetaModel }) meta!: CursorResponseMetaModel;
}

export class OffsetEnvelopeModel {
  @ApiProperty({ example: true }) success!: boolean;
  @ApiProperty({ type: OffsetResponseMetaModel }) meta!: OffsetResponseMetaModel;
}

export class ApiErrorItemModel {
  @ApiProperty({ type: String, nullable: true, example: 'title' }) field!: string | null;
  @ApiProperty({ example: 'too_small' }) code!: string;
  @ApiProperty({ example: 'Title must be at least 8 characters' }) message!: string;
}

export class ErrorResponseMetaModel extends ResponseMetaModel {
  @ApiProperty({ example: '/api/v1/posts' }) path!: string;
}

export class ApiErrorModel {
  @ApiProperty({ example: false }) success!: boolean;
  @ApiProperty({ example: 400 }) statusCode!: number;
  @ApiProperty({ enum: Object.values(ApiErrorCode), example: ApiErrorCode.VALIDATION_FAILED })
  code!: string;
  @ApiProperty({ example: 'Validation failed for 2 fields' }) message!: string;
  @ApiProperty({ type: [ApiErrorItemModel] }) errors!: ApiErrorItemModel[];
  @ApiProperty({ type: ErrorResponseMetaModel }) meta!: ErrorResponseMetaModel;
}

/** Payload-less success responses (logout, delete, …). */
export class EmptySuccessModel extends SuccessEnvelopeModel {
  @ApiProperty({ type: Object, nullable: true, example: null }) data!: null;
}

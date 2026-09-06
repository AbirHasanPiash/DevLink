import { HttpStatus, type Type, applyDecorators } from '@nestjs/common';
import { ApiExtraModels, ApiResponse, getSchemaPath } from '@nestjs/swagger';
import {
  ApiErrorModel,
  CursorEnvelopeModel,
  EmptySuccessModel,
  OffsetEnvelopeModel,
  SuccessEnvelopeModel,
} from './envelope.models';

interface EnvelopeOptions {
  status?: number;
  description?: string;
}

/** Documents `{ success, data: <Model>, meta }`. */
export const ApiEnvelopeResponse = <TModel extends Type<unknown>>(
  model: TModel,
  { status = HttpStatus.OK, description }: EnvelopeOptions = {},
) =>
  applyDecorators(
    ApiExtraModels(SuccessEnvelopeModel, model),
    ApiResponse({
      status,
      description,
      schema: {
        allOf: [
          { $ref: getSchemaPath(SuccessEnvelopeModel) },
          { required: ['data'], properties: { data: { $ref: getSchemaPath(model) } } },
        ],
      },
    }),
  );

/** Documents `{ success, data: <Model>[], meta: { …, pagination: cursor } }`. */
export const ApiCursorPageResponse = <TModel extends Type<unknown>>(
  model: TModel,
  { status = HttpStatus.OK, description }: EnvelopeOptions = {},
) =>
  applyDecorators(
    ApiExtraModels(CursorEnvelopeModel, model),
    ApiResponse({
      status,
      description,
      schema: {
        allOf: [
          { $ref: getSchemaPath(CursorEnvelopeModel) },
          {
            required: ['data'],
            properties: { data: { type: 'array', items: { $ref: getSchemaPath(model) } } },
          },
        ],
      },
    }),
  );

/** Documents `{ success, data: <Model>[], meta: { …, pagination: page/total } }`. */
export const ApiOffsetPageResponse = <TModel extends Type<unknown>>(
  model: TModel,
  { status = HttpStatus.OK, description }: EnvelopeOptions = {},
) =>
  applyDecorators(
    ApiExtraModels(OffsetEnvelopeModel, model),
    ApiResponse({
      status,
      description,
      schema: {
        allOf: [
          { $ref: getSchemaPath(OffsetEnvelopeModel) },
          {
            required: ['data'],
            properties: { data: { type: 'array', items: { $ref: getSchemaPath(model) } } },
          },
        ],
      },
    }),
  );

export const ApiEmptyResponse = ({ status = HttpStatus.OK, description }: EnvelopeOptions = {}) =>
  applyDecorators(
    ApiExtraModels(EmptySuccessModel),
    ApiResponse({ status, description, type: EmptySuccessModel }),
  );

const ERROR_DESCRIPTIONS: Record<number, string> = {
  [HttpStatus.BAD_REQUEST]: 'Request failed validation (`code: VALIDATION_FAILED`)',
  [HttpStatus.UNAUTHORIZED]: 'Missing, invalid or expired access token',
  [HttpStatus.FORBIDDEN]: 'Authenticated, but not allowed to touch this resource',
  [HttpStatus.NOT_FOUND]: 'Resource does not exist',
  [HttpStatus.CONFLICT]: 'Conflicts with existing data (e.g. a duplicate)',
  [HttpStatus.UNPROCESSABLE_ENTITY]: 'Semantically invalid for the current state',
  [HttpStatus.TOO_MANY_REQUESTS]: 'Rate limit exceeded',
};

/** Attaches the shared error envelope to the listed status codes. */
export const ApiErrorResponses = (...statuses: number[]) =>
  applyDecorators(
    ApiExtraModels(ApiErrorModel),
    ...statuses.map((status) =>
      ApiResponse({
        status,
        description: ERROR_DESCRIPTIONS[status] ?? 'Error',
        type: ApiErrorModel,
      }),
    ),
  );

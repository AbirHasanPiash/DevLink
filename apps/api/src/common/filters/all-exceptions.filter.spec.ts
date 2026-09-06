import { ForbiddenException, HttpStatus, NotFoundException } from '@nestjs/common';
import { ThrottlerException } from '@nestjs/throttler';
import { ApiErrorCode } from '@devlink/contracts';
import { ZodValidationException } from 'nestjs-zod';
import { z } from 'zod';
import { Prisma } from '../../generated/prisma/client';
import { ApiException } from '../exceptions/api.exception';
import { AllExceptionsFilter } from './all-exceptions.filter';

interface Captured {
  status: number;
  body: Record<string, unknown>;
}

function runFilter(exception: unknown): Captured {
  const captured = { status: 0, body: {} };
  const response = {
    status(code: number) {
      captured.status = code;
      return this;
    },
    json(body: Record<string, unknown>) {
      captured.body = body;
      return this;
    },
  };
  const request = { requestId: 'req-1', originalUrl: '/api/v1/posts', method: 'POST' };

  new AllExceptionsFilter().catch(exception, {
    switchToHttp: () => ({ getRequest: () => request, getResponse: () => response }),
  } as never);

  return captured;
}

describe('AllExceptionsFilter', () => {
  it('wraps a domain exception in the documented error envelope', () => {
    const { status, body } = runFilter(ApiException.notFound('Post'));

    expect(status).toBe(HttpStatus.NOT_FOUND);
    expect(body).toEqual({
      success: false,
      statusCode: 404,
      code: ApiErrorCode.NOT_FOUND,
      message: 'Post not found',
      errors: [],
      meta: {
        requestId: 'req-1',
        timestamp: expect.any(String),
        path: '/api/v1/posts',
      },
    });
  });

  it('turns zod issues into field-level errors a form can consume', () => {
    const schema = z.object({ title: z.string().min(8), tags: z.array(z.string()).max(2) });
    const result = schema.safeParse({ title: 'short', tags: ['a', 'b', 'c'] });

    const { status, body } = runFilter(new ZodValidationException(result.error));

    expect(status).toBe(HttpStatus.BAD_REQUEST);
    expect(body.code).toBe(ApiErrorCode.VALIDATION_FAILED);
    expect(body.errors).toEqual([
      { field: 'title', code: expect.any(String), message: expect.any(String) },
      { field: 'tags', code: expect.any(String), message: expect.any(String) },
    ]);
  });

  it('uses the single message verbatim when only one field failed', () => {
    const result = z
      .object({ title: z.string().min(8, 'Title is too short') })
      .safeParse({ title: 'x' });
    const { body } = runFilter(new ZodValidationException(result.error));
    expect(body.message).toBe('Title is too short');
  });

  it('maps a unique-constraint violation to 409 with the offending field', () => {
    const error = new Prisma.PrismaClientKnownRequestError('unique', {
      code: 'P2002',
      clientVersion: '7.10.0',
      meta: { target: ['users_username_key', 'username'] },
    });

    const { status, body } = runFilter(error);

    expect(status).toBe(HttpStatus.CONFLICT);
    expect(body.code).toBe(ApiErrorCode.CONFLICT);
    expect(body.errors).toEqual([
      { field: 'username', code: 'unique_violation', message: 'username must be unique' },
    ]);
  });

  it('maps a missing-record error to 404', () => {
    const error = new Prisma.PrismaClientKnownRequestError('missing', {
      code: 'P2025',
      clientVersion: '7.10.0',
    });
    expect(runFilter(error).status).toBe(HttpStatus.NOT_FOUND);
  });

  it('maps rate limiting to 429 with a stable code', () => {
    const { status, body } = runFilter(new ThrottlerException());
    expect(status).toBe(HttpStatus.TOO_MANY_REQUESTS);
    expect(body.code).toBe(ApiErrorCode.RATE_LIMITED);
  });

  it('translates plain Nest exceptions into codes', () => {
    expect(runFilter(new ForbiddenException()).body.code).toBe(ApiErrorCode.FORBIDDEN);
    expect(runFilter(new NotFoundException()).body.code).toBe(ApiErrorCode.NOT_FOUND);
  });

  it('never leaks an internal error message or stack to the client', () => {
    const { status, body } = runFilter(new Error('connect ECONNREFUSED 10.0.0.5:5432'));

    expect(status).toBe(HttpStatus.INTERNAL_SERVER_ERROR);
    expect(body.code).toBe(ApiErrorCode.INTERNAL);
    expect(JSON.stringify(body)).not.toContain('ECONNREFUSED');
    // …but the caller still gets the id that ties their report to our logs.
    expect((body.meta as { requestId: string }).requestId).toBe('req-1');
  });

  it('handles a thrown non-Error without crashing the filter', () => {
    expect(runFilter('something odd').status).toBe(HttpStatus.INTERNAL_SERVER_ERROR);
  });
});

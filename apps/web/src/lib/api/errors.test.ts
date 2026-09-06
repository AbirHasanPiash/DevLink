import type { ApiError } from '@devlink/contracts';
import { describe, expect, it } from 'vitest';
import { ApiRequestError, NetworkError, errorMessage, isApiError } from './errors';

const envelope = (overrides: Partial<ApiError> = {}): ApiError => ({
  success: false,
  statusCode: 400,
  code: 'VALIDATION_FAILED',
  message: 'Validation failed for 2 fields',
  errors: [
    { field: 'title', code: 'too_small', message: 'Title must be at least 8 characters' },
    { field: 'body', code: 'too_small', message: 'Body must be at least 20 characters' },
  ],
  meta: { requestId: '01JMV5R4H0', timestamp: '2026-02-11T09:30:00.000Z', path: '/api/v1/posts' },
  ...overrides,
});

describe('ApiRequestError', () => {
  it('lifts the envelope into a throwable with the request id attached', () => {
    const error = new ApiRequestError(envelope());

    expect(error.message).toBe('Validation failed for 2 fields');
    expect(error.statusCode).toBe(400);
    expect(error.code).toBe('VALIDATION_FAILED');
    expect(error.requestId).toBe('01JMV5R4H0');
    expect(isApiError(error)).toBe(true);
  });

  it('maps field errors onto form field names', () => {
    expect(new ApiRequestError(envelope()).fieldErrors()).toEqual({
      title: 'Title must be at least 8 characters',
      body: 'Body must be at least 20 characters',
    });
  });

  it('keeps the first message when a field fails more than one rule', () => {
    const error = new ApiRequestError(
      envelope({
        errors: [
          { field: 'password', code: 'too_small', message: 'Too short' },
          { field: 'password', code: 'custom', message: 'Needs a number' },
        ],
      }),
    );
    expect(error.fieldErrors()).toEqual({ password: 'Too short' });
  });

  it('ignores errors that are not attached to a field', () => {
    const error = new ApiRequestError(
      envelope({ errors: [{ field: null, code: 'custom', message: 'Nope' }] }),
    );
    expect(error.fieldErrors()).toEqual({});
  });

  it.each([
    [401, 'UNAUTHENTICATED', true],
    [401, 'TOKEN_EXPIRED', true],
    [403, 'FORBIDDEN', false],
    [404, 'NOT_FOUND', false],
  ])('status %d/%s is an auth error: %s', (statusCode, code, expected) => {
    expect(new ApiRequestError(envelope({ statusCode, code })).isAuthError).toBe(expected);
  });

  it('flags a 404 so pages can render notFound()', () => {
    expect(new ApiRequestError(envelope({ statusCode: 404, code: 'NOT_FOUND' })).isNotFound).toBe(
      true,
    );
  });
});

describe('errorMessage', () => {
  it('prefers the API message', () => {
    expect(errorMessage(new ApiRequestError(envelope()))).toBe('Validation failed for 2 fields');
  });

  it('explains a connection failure in human terms', () => {
    expect(errorMessage(new NetworkError())).toMatch(/Could not reach the DevLink API/);
  });

  it('falls back for a thrown non-Error', () => {
    expect(errorMessage({ weird: true }, 'Fallback')).toBe('Fallback');
  });
});

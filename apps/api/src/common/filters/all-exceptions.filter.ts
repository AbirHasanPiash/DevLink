import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { ThrottlerException } from '@nestjs/throttler';
import { ApiErrorCode, type ApiError, type ApiErrorItem } from '@devlink/contracts';
import type { Request, Response } from 'express';
import { ZodValidationException } from 'nestjs-zod';
import { ZodError } from 'zod';
import { ApiException } from '../exceptions/api.exception';
import { Prisma } from '../../generated/prisma/client';

interface NormalisedError {
  status: HttpStatus;
  code: ApiErrorCode;
  message: string;
  errors: ApiErrorItem[];
  /** Logged, never returned to the client. */
  internal?: unknown;
}

/**
 * The only place an error response is produced.
 *
 * Everything thrown anywhere in the app — validation failures, domain
 * exceptions, Prisma constraint violations, unexpected crashes — is normalised
 * into the documented error envelope with a stable `code`. Nothing leaks a
 * stack trace or a database message to the client.
 */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger('ExceptionFilter');

  catch(exception: unknown, host: ArgumentsHost): void {
    const http = host.switchToHttp();
    const request = http.getRequest<Request>();
    const response = http.getResponse<Response>();

    const normalised = this.normalise(exception);

    const body: ApiError = {
      success: false,
      statusCode: normalised.status,
      code: normalised.code,
      message: normalised.message,
      errors: normalised.errors,
      meta: {
        requestId: request.requestId ?? 'unknown',
        timestamp: new Date().toISOString(),
        path: request.originalUrl ?? request.url,
      },
    };

    if (normalised.status >= HttpStatus.INTERNAL_SERVER_ERROR) {
      this.logger.error(
        `${request.method} ${body.meta.path} → ${normalised.status} [${body.meta.requestId}]`,
        exception instanceof Error ? exception.stack : String(exception),
      );
    } else if (normalised.status === HttpStatus.TOO_MANY_REQUESTS) {
      this.logger.warn(`Rate limited: ${request.method} ${body.meta.path}`);
    }

    response.status(normalised.status).json(body);
  }

  private normalise(exception: unknown): NormalisedError {
    if (exception instanceof ApiException) {
      return {
        status: exception.getStatus(),
        code: exception.code,
        message: exception.message,
        errors: exception.errors,
      };
    }

    if (exception instanceof ZodValidationException) {
      return this.fromZod(exception.getZodError());
    }

    if (exception instanceof ThrottlerException) {
      return {
        status: HttpStatus.TOO_MANY_REQUESTS,
        code: ApiErrorCode.RATE_LIMITED,
        message: 'Too many requests — slow down and try again shortly',
        errors: [],
      };
    }

    if (exception instanceof Prisma.PrismaClientKnownRequestError) {
      return this.fromPrisma(exception);
    }

    if (exception instanceof HttpException) {
      return this.fromHttpException(exception);
    }

    return {
      status: HttpStatus.INTERNAL_SERVER_ERROR,
      code: ApiErrorCode.INTERNAL,
      message: 'Something went wrong on our side. The request id above helps us trace it.',
      errors: [],
      internal: exception,
    };
  }

  private fromZod(error: unknown): NormalisedError {
    const issues = error instanceof ZodError ? error.issues : [];
    const errors: ApiErrorItem[] = issues.map((issue) => ({
      // Drop the leading source segment ("body"/"query"/"param") that the pipe
      // does not add, and join the rest into a dot-path the client can map to a
      // form field.
      field: issue.path.length > 0 ? issue.path.join('.') : null,
      code: issue.code,
      message: issue.message,
    }));

    return {
      status: HttpStatus.BAD_REQUEST,
      code: ApiErrorCode.VALIDATION_FAILED,
      message:
        errors.length === 1 && errors[0]
          ? errors[0].message
          : `Validation failed for ${errors.length} field${errors.length === 1 ? '' : 's'}`,
      errors,
    };
  }

  private fromPrisma(error: Prisma.PrismaClientKnownRequestError): NormalisedError {
    switch (error.code) {
      case 'P2002': {
        // `meta.target` is the index or the column list, depending on the driver.
        const target = error.meta?.target;
        const fields = Array.isArray(target)
          ? target.map((entry) => (typeof entry === 'string' ? entry : 'value'))
          : [typeof target === 'string' ? target : 'value'];
        // Composite unique indexes read better as their last, meaningful column.
        const field = fields.at(-1) ?? 'value';
        return {
          status: HttpStatus.CONFLICT,
          code: ApiErrorCode.CONFLICT,
          message: `That ${field} is already taken`,
          errors: [{ field, code: 'unique_violation', message: `${field} must be unique` }],
        };
      }
      case 'P2025':
        return {
          status: HttpStatus.NOT_FOUND,
          code: ApiErrorCode.NOT_FOUND,
          message: 'The requested resource no longer exists',
          errors: [],
        };
      case 'P2003':
        return {
          status: HttpStatus.BAD_REQUEST,
          code: ApiErrorCode.VALIDATION_FAILED,
          message: 'Referenced resource does not exist',
          errors: [],
        };
      default:
        return {
          status: HttpStatus.INTERNAL_SERVER_ERROR,
          code: ApiErrorCode.INTERNAL,
          message: 'A database error prevented this request from completing',
          errors: [],
          internal: error,
        };
    }
  }

  private fromHttpException(exception: HttpException): NormalisedError {
    const status = exception.getStatus();
    const payload = exception.getResponse();

    let message = exception.message;
    let errors: ApiErrorItem[] = [];
    let code = this.codeForStatus(status);

    if (typeof payload === 'object' && payload !== null) {
      const record = payload as Record<string, unknown>;
      if (typeof record.message === 'string') message = record.message;
      else if (Array.isArray(record.message)) {
        errors = record.message.map((entry) => ({
          field: null,
          code: 'invalid',
          message: String(entry),
        }));
        message = 'Validation failed';
      }
      if (typeof record.code === 'string') code = record.code as ApiErrorCode;
      if (Array.isArray(record.errors)) errors = record.errors as ApiErrorItem[];
    } else if (typeof payload === 'string') {
      message = payload;
    }

    return { status, code, message, errors };
  }

  private codeForStatus(status: HttpStatus): ApiErrorCode {
    switch (status) {
      case HttpStatus.BAD_REQUEST:
        return ApiErrorCode.VALIDATION_FAILED;
      case HttpStatus.UNAUTHORIZED:
        return ApiErrorCode.UNAUTHENTICATED;
      case HttpStatus.FORBIDDEN:
        return ApiErrorCode.FORBIDDEN;
      case HttpStatus.NOT_FOUND:
        return ApiErrorCode.NOT_FOUND;
      case HttpStatus.CONFLICT:
        return ApiErrorCode.CONFLICT;
      case HttpStatus.PAYLOAD_TOO_LARGE:
        return ApiErrorCode.PAYLOAD_TOO_LARGE;
      case HttpStatus.TOO_MANY_REQUESTS:
        return ApiErrorCode.RATE_LIMITED;
      default:
        return status >= HttpStatus.INTERNAL_SERVER_ERROR
          ? ApiErrorCode.INTERNAL
          : ApiErrorCode.VALIDATION_FAILED;
    }
  }
}

import { HttpException, HttpStatus } from '@nestjs/common';
import { ApiErrorCode, type ApiErrorItem } from '@devlink/contracts';

/**
 * The single exception type the domain layer throws.
 *
 * It carries a stable, machine-readable {@link ApiErrorCode} alongside the HTTP
 * status, so clients can branch on `code` instead of parsing messages. The
 * named constructors below keep call sites short and consistent.
 */
export class ApiException extends HttpException {
  constructor(
    readonly code: ApiErrorCode,
    status: HttpStatus,
    message: string,
    readonly errors: ApiErrorItem[] = [],
  ) {
    super({ code, message, errors }, status);
  }

  static notFound(resource: string, message = `${resource} not found`): ApiException {
    return new ApiException(ApiErrorCode.NOT_FOUND, HttpStatus.NOT_FOUND, message);
  }

  static conflict(message: string, errors: ApiErrorItem[] = []): ApiException {
    return new ApiException(ApiErrorCode.CONFLICT, HttpStatus.CONFLICT, message, errors);
  }

  static forbidden(message = 'You are not allowed to perform this action'): ApiException {
    return new ApiException(ApiErrorCode.FORBIDDEN, HttpStatus.FORBIDDEN, message);
  }

  static unauthenticated(
    message = 'Authentication required',
    code: ApiErrorCode = ApiErrorCode.UNAUTHENTICATED,
  ): ApiException {
    return new ApiException(code, HttpStatus.UNAUTHORIZED, message);
  }

  static invalidCredentials(message = 'Incorrect email/username or password'): ApiException {
    return new ApiException(ApiErrorCode.INVALID_CREDENTIALS, HttpStatus.UNAUTHORIZED, message);
  }

  static validation(message: string, errors: ApiErrorItem[] = []): ApiException {
    return new ApiException(
      ApiErrorCode.VALIDATION_FAILED,
      HttpStatus.UNPROCESSABLE_ENTITY,
      message,
      errors,
    );
  }

  static badRequest(message: string, errors: ApiErrorItem[] = []): ApiException {
    return new ApiException(
      ApiErrorCode.VALIDATION_FAILED,
      HttpStatus.BAD_REQUEST,
      message,
      errors,
    );
  }
}

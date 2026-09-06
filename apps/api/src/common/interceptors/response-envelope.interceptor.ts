import {
  type CallHandler,
  type ExecutionContext,
  Injectable,
  type NestInterceptor,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { map, type Observable } from 'rxjs';
import { CursorPaginated, OffsetPaginated } from '../pagination/pagination';
import { RESPONSE_MESSAGE_KEY } from '../decorators/response-message.decorator';

/**
 * Wraps every successful controller result in the DevLink success envelope:
 *
 *     { success: true, data, message?, meta: { requestId, timestamp, pagination? } }
 *
 * Doing it here — rather than in each controller — is what makes the envelope
 * genuinely consistent: there is exactly one place it can be produced.
 */
@Injectable()
export class ResponseEnvelopeInterceptor implements NestInterceptor {
  constructor(private readonly reflector: Reflector) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const request = context.switchToHttp().getRequest<Request>();
    const message = this.reflector.getAllAndOverride<string | undefined>(RESPONSE_MESSAGE_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    return next.handle().pipe(
      map((payload: unknown) => {
        const meta: Record<string, unknown> = {
          requestId: request.requestId,
          timestamp: new Date().toISOString(),
        };

        let data: unknown = payload;
        if (payload instanceof CursorPaginated || payload instanceof OffsetPaginated) {
          data = payload.items;
          meta.pagination = payload.pagination;
        }

        return {
          success: true as const,
          data: data ?? null,
          ...(message ? { message } : {}),
          meta,
        };
      }),
    );
  }
}

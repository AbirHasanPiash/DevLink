import { Injectable, type NestMiddleware } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';

/**
 * Express leaves `req.body` as `undefined` when a request carries no body at
 * all, which makes an *optional* body indistinguishable from a malformed one:
 * the validation pipe sees `undefined` and reports "expected object".
 *
 * That breaks the most common real request in the whole API — the browser's
 * `POST /auth/refresh`, which carries its credential in an httpOnly cookie and
 * has nothing to put in a body. Normalising to `{}` here fixes every such
 * endpoint at once, and lives in the module (rather than in `main.ts`) so the
 * e2e suite exercises exactly the same behaviour the server ships.
 */
@Injectable()
export class NormalizeBodyMiddleware implements NestMiddleware {
  use(request: Request, _response: Response, next: NextFunction): void {
    if (request.body === undefined) request.body = {};
    next();
  }
}

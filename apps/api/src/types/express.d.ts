import type { AuthenticatedUser } from '../common/decorators/auth.decorators';

/**
 * Express request augmentations used across the app.
 *
 * `Express.User` is what Passport writes to `req.user`; typing it as our own
 * `AuthenticatedUser` means controllers get the real shape instead of `any`.
 */
declare global {
  namespace Express {
    // Deliberately empty: this only re-points Passport's `Express.User` at our
    // own shape, so `req.user` is typed everywhere.
    // eslint-disable-next-line @typescript-eslint/no-empty-object-type
    interface User extends AuthenticatedUser {}

    interface Request {
      /** Correlation id, echoed as the `x-request-id` header. */
      requestId: string;
    }
  }
}

export {};

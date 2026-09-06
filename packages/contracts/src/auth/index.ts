import { z } from 'zod';
import {
  EmailSchema,
  IdSchema,
  NameSchema,
  PasswordSchema,
  UsernameSchema,
} from '../common/primitives';

export const RegisterSchema = z.object({
  name: NameSchema,
  username: UsernameSchema,
  email: EmailSchema,
  password: PasswordSchema,
  headline: z
    .string()
    .trim()
    .max(120)
    .optional()
    .meta({ description: 'Short professional headline', example: 'Backend engineer, Go & Node' }),
});
export type RegisterInput = z.infer<typeof RegisterSchema>;

export const LoginSchema = z.object({
  /** Accepts either the email or the handle so people can log in with what they remember. */
  identifier: z
    .string()
    .trim()
    .min(3)
    .max(254)
    .meta({ description: 'Email address or username', example: 'ada@devlink.dev' }),
  password: z.string().min(1, 'Password is required').max(128),
});
export type LoginInput = z.infer<typeof LoginSchema>;

export const RefreshSchema = z.object({
  /**
   * Optional: browsers send the refresh token in an httpOnly cookie. Non-browser
   * clients (Swagger, mobile, CI) may pass it in the body instead.
   */
  refreshToken: z.string().min(20).max(4096).optional(),
});
export type RefreshInput = z.infer<typeof RefreshSchema>;

export const AuthUserSchema = z.object({
  id: IdSchema,
  name: z.string(),
  username: z.string(),
  email: z.string(),
  headline: z.string().nullable(),
  avatarUrl: z.string().nullable(),
  createdAt: z.string(),
});
export type AuthUser = z.infer<typeof AuthUserSchema>;

export const AuthTokensSchema = z
  .object({
    accessToken: z.string().meta({ description: 'JWT bearer token' }),
    refreshToken: z.string().meta({ description: 'Opaque rotating refresh token' }),
    tokenType: z.literal('Bearer'),
    expiresIn: z
      .number()
      .int()
      .meta({ description: 'Access token lifetime in seconds', example: 900 }),
  })
  .meta({ id: 'AuthTokens' });
export type AuthTokens = z.infer<typeof AuthTokensSchema>;

export const AuthSessionSchema = z.object({
  user: AuthUserSchema,
  tokens: AuthTokensSchema,
});
export type AuthSession = z.infer<typeof AuthSessionSchema>;

/** Shape of a verified access-token payload (also the `req.user` shape server-side). */
export const AccessTokenPayloadSchema = z.object({
  sub: z.string(),
  username: z.string(),
  email: z.string(),
  /** Token family — lets us revoke every session issued from one login. */
  sid: z.string(),
  iat: z.number().optional(),
  exp: z.number().optional(),
});
export type AccessTokenPayload = z.infer<typeof AccessTokenPayloadSchema>;

export const AvailabilityQuerySchema = z.object({
  username: UsernameSchema.optional(),
  email: EmailSchema.optional(),
});
export const AvailabilitySchema = z.object({
  available: z.boolean(),
  field: z.enum(['username', 'email']),
});
export type Availability = z.infer<typeof AvailabilitySchema>;

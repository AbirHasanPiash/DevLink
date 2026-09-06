import {
  AuthSessionSchema,
  AuthUserSchema,
  AvailabilityQuerySchema,
  AvailabilitySchema,
  LoginSchema,
  RefreshSchema,
  RegisterSchema,
} from '@devlink/contracts';
import { createZodDto } from 'nestjs-zod';

/**
 * DTOs are the shared zod contracts lifted into Nest.
 *
 * `createZodDto` gives us three things from one definition: runtime validation
 * (via the global `ZodValidationPipe`), the OpenAPI schema, and the TypeScript
 * type the controller sees.
 */
export class RegisterDto extends createZodDto(RegisterSchema) {}
export class LoginDto extends createZodDto(LoginSchema) {}
export class RefreshDto extends createZodDto(RefreshSchema) {}
export class AvailabilityQueryDto extends createZodDto(AvailabilityQuerySchema) {}

export class AuthUserResponseDto extends createZodDto(AuthUserSchema) {}
export class AuthSessionResponseDto extends createZodDto(AuthSessionSchema) {}
export class AvailabilityResponseDto extends createZodDto(AvailabilitySchema) {}

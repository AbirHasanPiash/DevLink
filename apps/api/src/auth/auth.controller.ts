import { Body, Controller, Get, HttpCode, HttpStatus, Post, Query, Req, Res } from '@nestjs/common';
import { ApiBody, ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { REFRESH_TOKEN_COOKIE } from '../common/constants';
import { CurrentUser, Public, type AuthenticatedUser } from '../common/decorators/auth.decorators';
import { ResponseMessage } from '../common/decorators/response-message.decorator';
import { ApiException } from '../common/exceptions/api.exception';
import {
  ApiEmptyResponse,
  ApiEnvelopeResponse,
  ApiErrorResponses,
} from '../common/swagger/api-envelope.decorator';
import { clientIp, userAgent } from '../common/utils/request';
import { AuthService } from './auth.service';
import { CookiesService } from './cookies.service';
import {
  AuthSessionResponseDto,
  AuthUserResponseDto,
  AvailabilityQueryDto,
  AvailabilityResponseDto,
  LoginDto,
  RefreshDto,
  RegisterDto,
} from './dto/auth.dto';
import type { TokenContext } from './tokens.service';

/**
 * Every endpoint here returns the full session (user + tokens) *and* sets the
 * httpOnly cookies. Browser clients ignore the token fields and let the cookies
 * do the work; scripted clients ignore the cookies and use the bearer token.
 * One API, two credible clients.
 */
@ApiTags('Auth')
@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly cookies: CookiesService,
  ) {}

  private context(request: Request): TokenContext {
    return { ip: clientIp(request), userAgent: userAgent(request) };
  }

  @Post('register')
  @Public()
  // Auth routes are governed by the stricter, separately configured `auth`
  // bucket (AUTH_THROTTLE_*) rather than the general per-minute allowance.
  @SkipThrottle({ default: true })
  @HttpCode(HttpStatus.CREATED)
  @ResponseMessage('Welcome to DevLink')
  @ApiOperation({
    summary: 'Create an account',
    description:
      'Registers a developer, starts a session and sets the `devlink_at` / `devlink_rt` cookies.',
  })
  @ApiEnvelopeResponse(AuthSessionResponseDto, { status: 201, description: 'Account created' })
  @ApiErrorResponses(HttpStatus.BAD_REQUEST, HttpStatus.CONFLICT, HttpStatus.TOO_MANY_REQUESTS)
  async register(
    @Body() body: RegisterDto,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    const session = await this.auth.register(body, this.context(request));
    this.cookies.setSession(response, session.tokens);
    return session;
  }

  @Post('login')
  @Public()
  @SkipThrottle({ default: true })
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Sign in',
    description: 'Accepts either an email address or a username as `identifier`.',
  })
  @ApiEnvelopeResponse(AuthSessionResponseDto, { description: 'Signed in' })
  @ApiErrorResponses(HttpStatus.BAD_REQUEST, HttpStatus.UNAUTHORIZED, HttpStatus.TOO_MANY_REQUESTS)
  async login(
    @Body() body: LoginDto,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    const session = await this.auth.login(body, this.context(request));
    this.cookies.setSession(response, session.tokens);
    return session;
  }

  @Post('refresh')
  @Public()
  @SkipThrottle({ default: true })
  @HttpCode(HttpStatus.OK)
  @ApiCookieAuth(REFRESH_TOKEN_COOKIE)
  @ApiOperation({
    summary: 'Rotate the session',
    description:
      'Exchanges a refresh token for a new pair. The presented token is revoked, so each one works exactly once. ' +
      'Browsers send it automatically in the `devlink_rt` cookie; other clients pass it in the body.',
  })
  @ApiBody({ type: RefreshDto, required: false })
  @ApiEnvelopeResponse(AuthSessionResponseDto, { description: 'New token pair issued' })
  @ApiErrorResponses(HttpStatus.UNAUTHORIZED, HttpStatus.TOO_MANY_REQUESTS)
  async refresh(
    @Body() body: RefreshDto,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    const cookies = (request as Request & { cookies?: Record<string, string> }).cookies;
    const token = body?.refreshToken ?? cookies?.[REFRESH_TOKEN_COOKIE];

    if (!token) {
      this.cookies.clearSession(response);
      throw ApiException.unauthenticated('No refresh token was provided');
    }

    try {
      const session = await this.auth.refresh(token, this.context(request));
      this.cookies.setSession(response, session.tokens);
      return session;
    } catch (error) {
      // A dead refresh token should not leave a stale cookie behind to retry with.
      this.cookies.clearSession(response);
      throw error;
    }
  }

  @Post('logout')
  @Public()
  @HttpCode(HttpStatus.OK)
  @ResponseMessage('Signed out')
  @ApiOperation({
    summary: 'Sign out',
    description: 'Revokes the presented refresh token and clears both cookies. Idempotent.',
  })
  @ApiEmptyResponse({ description: 'Session ended' })
  async logout(@Req() request: Request, @Res({ passthrough: true }) response: Response) {
    const cookies = (request as Request & { cookies?: Record<string, string> }).cookies;
    await this.auth.logout(cookies?.[REFRESH_TOKEN_COOKIE]);
    this.cookies.clearSession(response);
    return null;
  }

  @Get('me')
  @ApiOperation({ summary: 'The signed-in developer' })
  @ApiEnvelopeResponse(AuthUserResponseDto, { description: 'Current session owner' })
  @ApiErrorResponses(HttpStatus.UNAUTHORIZED)
  me(@CurrentUser() user: AuthenticatedUser) {
    return this.auth.me(user.id);
  }

  @Get('availability')
  @Public()
  @ApiOperation({
    summary: 'Check whether a username or email is free',
    description: 'Powers the inline hint in the sign-up form. Exactly one parameter is required.',
  })
  @ApiEnvelopeResponse(AvailabilityResponseDto, { description: 'Availability of the value' })
  @ApiErrorResponses(HttpStatus.BAD_REQUEST)
  availability(@Query() query: AvailabilityQueryDto) {
    if (query.username) return this.auth.checkAvailability('username', query.username);
    if (query.email) return this.auth.checkAvailability('email', query.email);
    throw ApiException.badRequest('Provide either `username` or `email`');
  }
}

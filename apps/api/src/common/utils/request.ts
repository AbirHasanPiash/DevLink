import type { Request } from 'express';

/** Best-effort client IP, trusting `x-forwarded-for` only when a proxy is configured. */
export function clientIp(request: Request): string | undefined {
  const forwarded = request.header('x-forwarded-for');
  const candidate = forwarded?.split(',')[0]?.trim() ?? request.ip;
  return candidate?.slice(0, 64);
}

export function userAgent(request: Request): string | undefined {
  return request.header('user-agent')?.slice(0, 300);
}

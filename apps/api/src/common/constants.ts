/** Cookie the browser client uses to carry the access token. */
export const ACCESS_TOKEN_COOKIE = 'devlink_at';
/** Cookie carrying the rotating refresh token. Scoped to the auth routes only. */
export const REFRESH_TOKEN_COOKIE = 'devlink_rt';
/** Correlation id echoed on every response and included in every log line. */
export const REQUEST_ID_HEADER = 'x-request-id';

/** HMAC secret for signing public onboarding embed credentials (ConfigService). */
export const PUBLIC_ONBOARDING_EMBED_HMAC_SECRET_KEY =
  'PUBLIC_ONBOARDING_EMBED_HMAC_SECRET';

/**
 * When true, `start_public_onboarding` requires a valid `embedKey`.
 * UAT may leave false if secret is unset.
 */
export const PUBLIC_ONBOARDING_EMBED_KEY_REQUIRED_KEY =
  'PUBLIC_ONBOARDING_EMBED_KEY_REQUIRED';

/** Soft start quota window (seconds). */
export const PUBLIC_ONBOARDING_START_RATE_LIMIT_WINDOW_SECONDS_KEY =
  'PUBLIC_ONBOARDING_START_RATE_LIMIT_WINDOW_SECONDS';

/** Max starts per tenantKey per window. */
export const PUBLIC_ONBOARDING_START_RATE_LIMIT_MAX_PER_TENANT_KEY =
  'PUBLIC_ONBOARDING_START_RATE_LIMIT_MAX_PER_TENANT';

/** Max starts per clientKey (e.g. gateway IP hash) per window. */
export const PUBLIC_ONBOARDING_START_RATE_LIMIT_MAX_PER_CLIENT_KEY =
  'PUBLIC_ONBOARDING_START_RATE_LIMIT_MAX_PER_CLIENT';

export const DEFAULT_PUBLIC_ONBOARDING_START_WINDOW_SECONDS = 900;
export const DEFAULT_PUBLIC_ONBOARDING_START_MAX_PER_TENANT = 60;
export const DEFAULT_PUBLIC_ONBOARDING_START_MAX_PER_CLIENT = 30;

/** Default embed credential TTL (days); 0 / omit = no expiry. */
export const DEFAULT_PUBLIC_ONBOARDING_EMBED_TTL_DAYS = 365;

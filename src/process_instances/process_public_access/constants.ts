export const MICROSERVICE_ISSUE_PROCESS_PUBLIC_ACCESS_TOKEN_PATTERN =
  'v0.1_issue_process_public_access_token';
export const MICROSERVICE_REVOKE_PROCESS_PUBLIC_ACCESS_TOKEN_PATTERN =
  'v0.1_revoke_process_public_access_token';
export const MICROSERVICE_VALIDATE_PROCESS_PUBLIC_ACCESS_TOKEN_PATTERN =
  'v0.1_validate_process_public_access_token';
export const MICROSERVICE_GET_PROCESS_RUNNER_BY_PUBLIC_TOKEN_PATTERN =
  'v0.1_get_process_runner_by_public_token';
export const MICROSERVICE_COMPLETE_PROCESS_STEP_BY_PUBLIC_TOKEN_PATTERN =
  'v0.1_complete_process_step_by_public_token';
export const MICROSERVICE_SAVE_PROCESS_STEP_DRAFT_BY_PUBLIC_TOKEN_PATTERN =
  'v0.1_save_process_step_draft_by_public_token';
/** Public embed/website entry — tenantKey (+ embedKey) → start DP-A + mint Step 1 token. */
export const MICROSERVICE_START_PUBLIC_ONBOARDING_PATTERN =
  'v0.1_start_public_onboarding';
/** Auth — issue signed long-lived embed credential for website HTML. */
export const MICROSERVICE_ISSUE_PUBLIC_ONBOARDING_EMBED_KEY_PATTERN =
  'v0.1_issue_public_onboarding_embed_key';

export const MESSAGE_BROKER_PROCESS_PUBLIC_ACCESS_SERVICE_CLIENT_TOKEN =
  'process_public_access_service_token';

/** Fallback published DP-A name when no step is marked `ui.publicEntry`. */
export const PROCESS_PUBLIC_ACCESS_CUSTOMER_ONBOARDING_TEMPLATE_NAME =
  'Customer onboarding';

/** Generic confirmation when step ui.confirmationMessage is absent. */
export const PROCESS_PUBLIC_ACCESS_GENERIC_CONFIRMATION =
  'Thank you — your request has been received. You will be contacted after verification.';

/** Default public Step 1 token TTL (hours). */
export const PROCESS_PUBLIC_ACCESS_DEFAULT_TTL_HOURS = 72;

/** Max TTL hours allowed when issuing. */
export const PROCESS_PUBLIC_ACCESS_MAX_TTL_HOURS = 168;

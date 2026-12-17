import {
  signPublicOnboardingEmbedKey,
  verifyPublicOnboardingEmbedKey,
} from './public-onboarding-embed-credential.util';

describe('public-onboarding-embed-credential.util', () => {
  const secret = 'test-hmac-secret-value';

  it('signs and verifies a valid embed key', () => {
    const key = signPublicOnboardingEmbedKey(
      {
        v: 1,
        tenantKey: 'deboer-bouw',
        iat: Date.now(),
        exp: Date.now() + 60_000,
      },
      secret,
    );
    const result = verifyPublicOnboardingEmbedKey(key, secret, 'deboer-bouw');
    expect(result.ok).toBe(true);
  });

  it('rejects tenant mismatch', () => {
    const key = signPublicOnboardingEmbedKey(
      {
        v: 1,
        tenantKey: 'deboer-bouw',
        iat: Date.now(),
        exp: null,
      },
      secret,
    );
    const result = verifyPublicOnboardingEmbedKey(key, secret, 'other-tenant');
    expect(result.ok).toBe(false);
  });

  it('rejects expired keys', () => {
    const key = signPublicOnboardingEmbedKey(
      {
        v: 1,
        tenantKey: 'deboer-bouw',
        iat: Date.now() - 120_000,
        exp: Date.now() - 60_000,
      },
      secret,
    );
    const result = verifyPublicOnboardingEmbedKey(key, secret, 'deboer-bouw');
    expect(result.ok).toBe(false);
  });

  it('rejects tampered signatures', () => {
    const key = signPublicOnboardingEmbedKey(
      {
        v: 1,
        tenantKey: 'deboer-bouw',
        iat: Date.now(),
        exp: null,
      },
      secret,
    );
    const tampered = `${key.slice(0, -4)}abcd`;
    const result = verifyPublicOnboardingEmbedKey(
      tampered,
      secret,
      'deboer-bouw',
    );
    expect(result.ok).toBe(false);
  });
});

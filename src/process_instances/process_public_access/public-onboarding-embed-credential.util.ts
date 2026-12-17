import { createHmac, timingSafeEqual } from 'crypto';

export interface PublicOnboardingEmbedPayload {
  v: 1;
  tenantKey: string;
  iat: number;
  /** Unix ms; omit or null = no expiry. */
  exp: number | null;
}

/**
 * Signed embed credential: base64url(json).base64url(hmac-sha256).
 * Not a process token — safe to put in website embed; still scrapeable (use CAPTCHA).
 */
export function signPublicOnboardingEmbedKey(
  payload: PublicOnboardingEmbedPayload,
  secret: string,
): string {
  const body = Buffer.from(JSON.stringify(payload), 'utf8').toString(
    'base64url',
  );
  const sig = createHmac('sha256', secret).update(body).digest('base64url');
  return `${body}.${sig}`;
}

export function verifyPublicOnboardingEmbedKey(
  embedKey: string,
  secret: string,
  expectedTenantKey: string,
  nowMs: number = Date.now(),
): { ok: true; payload: PublicOnboardingEmbedPayload } | { ok: false; reason: string } {
  const trimmed = String(embedKey ?? '').trim();
  const parts = trimmed.split('.');
  if (parts.length !== 2 || !parts[0] || !parts[1]) {
    return { ok: false, reason: 'Invalid embed key format.' };
  }

  const [body, sig] = parts;
  const expectedSig = createHmac('sha256', secret).update(body).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (
    sigBuf.length !== expectedBuf.length ||
    !timingSafeEqual(sigBuf, expectedBuf)
  ) {
    return { ok: false, reason: 'Invalid embed key signature.' };
  }

  let payload: PublicOnboardingEmbedPayload;
  try {
    const parsed = JSON.parse(
      Buffer.from(body, 'base64url').toString('utf8'),
    ) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { ok: false, reason: 'Invalid embed key payload.' };
    }
    const record = parsed as Record<string, unknown>;
    if (record.v !== 1 || typeof record.tenantKey !== 'string') {
      return { ok: false, reason: 'Unsupported embed key payload.' };
    }
    payload = {
      v: 1,
      tenantKey: record.tenantKey.trim(),
      iat: typeof record.iat === 'number' ? record.iat : 0,
      exp:
        record.exp == null
          ? null
          : typeof record.exp === 'number'
            ? record.exp
            : null,
    };
  } catch {
    return { ok: false, reason: 'Invalid embed key payload.' };
  }

  if (payload.tenantKey !== expectedTenantKey.trim()) {
    return { ok: false, reason: 'Embed key tenant mismatch.' };
  }
  if (payload.exp != null && payload.exp <= nowMs) {
    return { ok: false, reason: 'Embed key has expired.' };
  }

  return { ok: true, payload };
}

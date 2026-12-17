import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  DEFAULT_PUBLIC_ONBOARDING_START_MAX_PER_CLIENT,
  DEFAULT_PUBLIC_ONBOARDING_START_MAX_PER_TENANT,
  DEFAULT_PUBLIC_ONBOARDING_START_WINDOW_SECONDS,
  PUBLIC_ONBOARDING_START_RATE_LIMIT_MAX_PER_CLIENT_KEY,
  PUBLIC_ONBOARDING_START_RATE_LIMIT_MAX_PER_TENANT_KEY,
  PUBLIC_ONBOARDING_START_RATE_LIMIT_WINDOW_SECONDS_KEY,
} from './public-onboarding-embed.constants';

export interface PublicOnboardingStartRateLimitResult {
  allowed: boolean;
  retryAfterSeconds: number;
}

interface Bucket {
  timestamps: number[];
}

/**
 * Soft in-process start quota (defense in depth).
 * Gateway must still rate-limit at the edge + CAPTCHA.
 */
@Injectable()
export class PublicOnboardingStartRateLimitService {
  private readonly buckets = new Map<string, Bucket>();

  constructor(private readonly configService: ConfigService) {}

  checkAndRecord(params: {
    tenantKey: string;
    clientKey?: string | null;
  }): PublicOnboardingStartRateLimitResult {
    const windowMs = this.windowSeconds() * 1000;
    const tenantResult = this.consume(
      `tenant:${params.tenantKey.trim()}`,
      this.maxPerTenant(),
      windowMs,
    );
    if (!tenantResult.allowed) {
      return tenantResult;
    }

    const client = params.clientKey?.trim();
    if (!client) {
      return { allowed: true, retryAfterSeconds: 0 };
    }

    return this.consume(
      `client:${client}`,
      this.maxPerClient(),
      windowMs,
    );
  }

  private consume(
    key: string,
    maxAttempts: number,
    windowMs: number,
  ): PublicOnboardingStartRateLimitResult {
    const now = Date.now();
    const bucket = this.buckets.get(key) ?? { timestamps: [] };
    bucket.timestamps = bucket.timestamps.filter((ts) => now - ts < windowMs);

    if (bucket.timestamps.length >= maxAttempts) {
      const oldest = bucket.timestamps[0] ?? now;
      this.buckets.set(key, bucket);
      return {
        allowed: false,
        retryAfterSeconds: Math.max(
          1,
          Math.ceil((windowMs - (now - oldest)) / 1000),
        ),
      };
    }

    bucket.timestamps.push(now);
    this.buckets.set(key, bucket);
    return { allowed: true, retryAfterSeconds: 0 };
  }

  private windowSeconds(): number {
    return (
      Number(
        this.configService.get(
          PUBLIC_ONBOARDING_START_RATE_LIMIT_WINDOW_SECONDS_KEY,
        ),
      ) || DEFAULT_PUBLIC_ONBOARDING_START_WINDOW_SECONDS
    );
  }

  private maxPerTenant(): number {
    return (
      Number(
        this.configService.get(
          PUBLIC_ONBOARDING_START_RATE_LIMIT_MAX_PER_TENANT_KEY,
        ),
      ) || DEFAULT_PUBLIC_ONBOARDING_START_MAX_PER_TENANT
    );
  }

  private maxPerClient(): number {
    return (
      Number(
        this.configService.get(
          PUBLIC_ONBOARDING_START_RATE_LIMIT_MAX_PER_CLIENT_KEY,
        ),
      ) || DEFAULT_PUBLIC_ONBOARDING_START_MAX_PER_CLIENT
    );
  }
}

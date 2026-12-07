import { createHash } from "crypto";
import {
  EmailProvider,
  EmailProviderError,
  SendEmailInput,
  SendEmailResult,
} from "../provider";

/**
 * Sends through `primary` (Resend) and transparently falls back to `fallback`
 * (AWS SES) when the primary can't deliver — most importantly when Resend's
 * daily/monthly quota is used up ("when done").
 *
 * A small in-memory circuit breaker remembers *why* the primary failed so we
 * don't pay a failed round-trip to Resend for every remaining recipient:
 *
 *   daily_quota_exceeded    → skip Resend until the next UTC midnight
 *   monthly_quota_exceeded  → skip Resend for a few hours, then probe again
 *   rate_limit_exceeded/429 → skip Resend for ~1.5s (Resend allows ~2 req/s)
 *   invalid / missing key   → skip Resend for 5 minutes
 *
 * Other errors (unverified domain, bad payload…) fall back for that one email
 * without tripping the breaker, because they're usually specific to the message.
 * State lives per server instance, which is fine: the worst case on a cold
 * instance is a single extra failed Resend call.
 */
const cooldowns = new Map<string, number>();

function nextUtcMidnight(now = Date.now()): number {
  const d = new Date(now);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1);
}

/** Returns a timestamp until which the primary should be skipped, or null for "don't trip the breaker". */
function cooldownUntil(error: EmailProviderError, now = Date.now()): number | null {
  const code = error.code ?? "";
  if (code === "daily_quota_exceeded") return nextUtcMidnight(now);
  if (code === "monthly_quota_exceeded") return now + 6 * 60 * 60 * 1000;
  if (code === "rate_limit_exceeded" || error.statusCode === 429) return now + 1_500;
  if (code === "invalid_api_key" || code === "missing_api_key" || code === "restricted_api_key") {
    return now + 5 * 60 * 1000;
  }
  if (/RESEND_API_KEY is not set/i.test(error.message)) return now + 5 * 60 * 1000;
  return null;
}

export class FailoverEmailProvider implements EmailProvider {
  private readonly breakerKey: string;

  constructor(
    private readonly primary: EmailProvider | null,
    private readonly fallback: EmailProvider | null,
    /** Identifies the primary credentials so one workspace's exhausted key doesn't block another's. */
    primaryIdentity: string
  ) {
    this.breakerKey = createHash("sha1").update(primaryIdentity).digest("hex");
  }

  async send(input: SendEmailInput): Promise<SendEmailResult> {
    let primaryError: EmailProviderError | null = null;

    const until = cooldowns.get(this.breakerKey) ?? 0;
    const primaryAvailable = this.primary !== null && Date.now() >= until;

    if (this.primary && primaryAvailable) {
      try {
        return await this.primary.send(input);
      } catch (cause) {
        primaryError = toProviderError(cause);
        const coolUntil = cooldownUntil(primaryError);
        if (coolUntil) cooldowns.set(this.breakerKey, coolUntil);

        if (!this.fallback) throw primaryError;
        console.warn(
          `[email] Resend failed (${primaryError.code ?? primaryError.statusCode ?? "error"}): ` +
            `${primaryError.message} — falling back to AWS SES`
        );
      }
    }

    if (!this.fallback) {
      throw (
        primaryError ??
        new EmailProviderError(
          "No email provider is configured. Set RESEND_API_KEY (or a workspace Resend key) and/or the SES_* variables.",
          false
        )
      );
    }

    try {
      return await this.fallback.send(input);
    } catch (cause) {
      const fallbackError = toProviderError(cause);
      if (!primaryError) throw fallbackError;
      // Both providers failed — surface both reasons so the user can act on either.
      throw new EmailProviderError(
        `Resend: ${primaryError.message} | AWS SES: ${fallbackError.message}`,
        primaryError.retryable || fallbackError.retryable,
        { code: fallbackError.code, statusCode: fallbackError.statusCode }
      );
    }
  }
}

function toProviderError(cause: unknown): EmailProviderError {
  if (cause instanceof EmailProviderError) return cause;
  return new EmailProviderError(cause instanceof Error ? cause.message : "Send failed.", true);
}

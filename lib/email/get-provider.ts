import { EmailProvider } from "./provider";
import { ResendEmailProvider } from "./providers/resend";
import { SesEmailProvider } from "./providers/ses";
import { FailoverEmailProvider } from "./providers/failover";
import { isSesConfigured } from "./ses-client";

/**
 * EMAIL_PROVIDER controls how mail is sent:
 *
 *   (unset) | "auto"  → Resend first; if Resend can't send (quota used up, rate
 *                       limited, key missing/invalid, API error) fall back to AWS SES.
 *                       This is the default. Without SES_* credentials it behaves
 *                       like Resend-only.
 *   "resend"          → Resend only, never fall back.
 *   "ses"             → AWS SES only.
 */
export type EmailProviderMode = "auto" | "resend" | "ses";

export function getProviderMode(): EmailProviderMode {
  const value = process.env.EMAIL_PROVIDER?.trim().toLowerCase();
  if (value === "ses") return "ses";
  if (value === "resend") return "resend";
  return "auto";
}

/**
 * True only when SES is the sole provider (EMAIL_PROVIDER=ses). Domain
 * registration/verification follows the primary provider, so in the default
 * "auto" mode domains are managed through Resend.
 */
export function isSesProvider(): boolean {
  return getProviderMode() === "ses";
}

export function isResendConfigured(apiKey?: string): boolean {
  return Boolean(apiKey || process.env.RESEND_API_KEY);
}

let sesProvider: SesEmailProvider | null = null;
const resendProviders = new Map<string, ResendEmailProvider>();

function getSes(): SesEmailProvider {
  sesProvider ??= new SesEmailProvider();
  return sesProvider;
}

function getResend(apiKey?: string): ResendEmailProvider {
  const cacheKey = apiKey ?? "";
  let instance = resendProviders.get(cacheKey);
  if (!instance) {
    instance = new ResendEmailProvider(apiKey);
    resendProviders.set(cacheKey, instance);
  }
  return instance;
}

/**
 * Single place to choose providers — everything else depends on EmailProvider.
 * `apiKey` is the per-workspace Resend key; it falls back to RESEND_API_KEY and
 * is ignored when SES is the only provider.
 */
export function getEmailProvider(apiKey?: string): EmailProvider {
  const mode = getProviderMode();

  if (mode === "ses") return getSes();
  if (mode === "resend") return getResend(apiKey);

  const resendReady = isResendConfigured(apiKey);
  const sesReady = isSesConfigured();

  // Nothing configured at all: hand back the Resend provider so the user gets
  // the familiar "RESEND_API_KEY is not set" message instead of a vague one.
  if (!resendReady && !sesReady) return getResend(apiKey);

  return new FailoverEmailProvider(
    resendReady ? getResend(apiKey) : null,
    sesReady ? getSes() : null,
    apiKey || process.env.RESEND_API_KEY || "no-resend-key"
  );
}

export type ProviderStatus = {
  mode: EmailProviderMode;
  resend: { configured: boolean; source: "workspace" | "environment" | null };
  ses: { configured: boolean };
  /** Human-readable order mail will be attempted in. */
  order: ("resend" | "ses")[];
};

/** Safe-to-expose summary of how sending is configured (never includes keys). */
export function getProviderStatus(workspaceResendKey?: string | null): ProviderStatus {
  const mode = getProviderMode();
  const resendSource = workspaceResendKey ? "workspace" : process.env.RESEND_API_KEY ? "environment" : null;
  const resendConfigured = resendSource !== null;
  const sesConfigured = isSesConfigured();

  const order: ("resend" | "ses")[] =
    mode === "ses"
      ? ["ses"]
      : mode === "resend"
        ? ["resend"]
        : [...(resendConfigured ? (["resend"] as const) : []), ...(sesConfigured ? (["ses"] as const) : [])];

  return {
    mode,
    resend: { configured: resendConfigured, source: resendSource },
    ses: { configured: sesConfigured },
    order,
  };
}

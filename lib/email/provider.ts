export type EmailProviderName = "resend" | "ses";

export type SendEmailInput = {
  to: string;
  from: string; // "Name <email@domain.com>"
  replyTo?: string;
  subject: string;
  html: string;
  text?: string;
  /** Passed through to the provider where supported, to dedupe retried sends. */
  idempotencyKey?: string;
  headers?: Record<string, string>;
};

export type SendEmailResult = {
  providerMessageId: string;
  /** Which provider actually accepted the message (useful when a fallback kicked in). */
  provider?: EmailProviderName;
};

export interface EmailProvider {
  send(input: SendEmailInput): Promise<SendEmailResult>;
}

export type EmailProviderErrorMeta = {
  /** Provider-specific error identifier, e.g. Resend's `daily_quota_exceeded`. */
  code?: string;
  /** HTTP status returned by the provider, when there was one. */
  statusCode?: number | null;
  provider?: EmailProviderName;
};

export class EmailProviderError extends Error {
  /** True if retrying later might succeed (rate limit, timeout, 5xx). */
  retryable: boolean;
  code?: string;
  statusCode?: number | null;
  provider?: EmailProviderName;

  constructor(message: string, retryable: boolean, meta: EmailProviderErrorMeta = {}) {
    super(message);
    this.retryable = retryable;
    this.code = meta.code;
    this.statusCode = meta.statusCode;
    this.provider = meta.provider;
  }
}

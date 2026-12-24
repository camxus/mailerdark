import { EmailProvider, EmailProviderError, SendEmailInput, SendEmailResult } from "../provider";
import { createResendClient } from "../resend-client";

type ResendErrorLike = { name?: string; message?: string; statusCode?: number | null };

export class ResendEmailProvider implements EmailProvider {
  constructor(private readonly apiKey?: string) {}

  async send(input: SendEmailInput): Promise<SendEmailResult> {
    const resend = createResendClient(this.apiKey);

    let response: Awaited<ReturnType<typeof resend.emails.send>>;
    try {
      response = await resend.emails.send(
        {
          from: input.from,
          to: input.to,
          replyTo: input.replyTo,
          subject: input.subject,
          html: input.html,
          text: input.text,
          headers: input.headers,
        },
        input.idempotencyKey ? { idempotencyKey: input.idempotencyKey } : undefined
      );
    } catch (cause) {
      // Network-level failure before Resend answered at all.
      throw new EmailProviderError(
        cause instanceof Error ? cause.message : "Resend request failed",
        true,
        { provider: "resend" }
      );
    }

    const { data, error } = response;

    if (error) {
      const err = error as ResendErrorLike;
      const status = err.statusCode ?? null;
      const retryable =
        status === 429 ||
        (status !== null && status >= 500) ||
        /rate.?limit|timeout|temporar/i.test(`${err.name ?? ""} ${err.message ?? ""}`);
      throw new EmailProviderError(err.message ?? "Resend send failed", retryable, {
        code: err.name,
        statusCode: status,
        provider: "resend",
      });
    }

    if (!data) {
      throw new EmailProviderError("Resend returned no message id", true, { provider: "resend" });
    }

    return { providerMessageId: data.id, provider: "resend" };
  }
}

import { z } from "zod";

const apiKey = z.string().trim().startsWith("re_", "Resend API keys start with re_").max(200);

export const createResendAccountSchema = z.object({
  name: z.string().trim().min(1, "Give the account a name").max(80),
  apiKey,
});

export const updateResendAccountSchema = z.object({
  apiKey: apiKey.optional(),
  webhookSecret: z.string().trim().startsWith("whsec_", "Signing secrets start with whsec_").max(200).optional(),
});

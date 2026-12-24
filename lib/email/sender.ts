import type { PrismaClient } from "@prisma/client";
import { getEmailProvider } from "@/lib/email/get-provider";

/**
 * The Resend key for an account choice: the given alternative account, or the
 * workspace default when null. undefined means "fall back to RESEND_API_KEY".
 */
export async function getResendApiKey(
  db: PrismaClient,
  workspaceId: string,
  resendAccountId: string | null
): Promise<string | undefined> {
  if (resendAccountId) {
    // Scoped by workspace, and never silently falls back to another account.
    const account = await db.resendAccount.findFirstOrThrow({ where: { id: resendAccountId, workspaceId } });
    return account.apiKey;
  }
  const settings = await db.workspaceSettings.findUnique({ where: { workspaceId } });
  return settings?.resendApiKey || undefined;
}

/** The provider to send with, chosen by the domain of the From address. */
export async function getProviderForSender(db: PrismaClient, workspaceId: string, fromEmail: string) {
  const domain = fromEmail.split("@").pop()?.trim() ?? "";
  const sendingDomain = await db.sendingDomain.findFirst({
    where: { workspaceId, domain: { equals: domain, mode: "insensitive" } },
  });
  return getEmailProvider(await getResendApiKey(db, workspaceId, sendingDomain?.resendAccountId ?? null));
}

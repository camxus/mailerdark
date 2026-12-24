import type { PrismaClient, ResendAccount } from "@prisma/client";
import { createResendClient } from "@/lib/email/resend-client";

/** What the browser may see: never the key or the signing secret. */
export function toPublicAccount(account: ResendAccount & { _count?: { domains: number } }) {
  return {
    id: account.id,
    name: account.name,
    apiKeyMasked: `••••${account.apiKey.slice(-4)}`,
    webhookSecretSet: Boolean(account.webhookSecret),
    domainCount: account._count?.domains ?? 0,
  };
}

/**
 * Returns an error message if the key can't manage domains, or can't see one of
 * `requiredDomainIds` (i.e. it belongs to a different Resend account).
 */
export async function checkResendKey(apiKey: string, requiredDomainIds: string[] = []): Promise<string | null> {
  const resend = createResendClient(apiKey);
  const { error } = await resend.domains.list();
  if (error) {
    return error.name === "restricted_api_key"
      ? "This key can only send email. Create a key with Full access in Resend."
      : `Resend rejected this key: ${error.message}`;
  }
  for (const id of requiredDomainIds) {
    if ((await resend.domains.get(id)).error) {
      return "This key can't see the domains attached to this account. Use a key from the same Resend account.";
    }
  }
  return null;
}

/** The workspace's account for this key, creating one (named after the domain) if it's new. */
export async function findOrCreateAccount(db: PrismaClient, workspaceId: string, apiKey: string, domain: string) {
  const existing = await db.resendAccount.findFirst({ where: { workspaceId, apiKey } });
  if (existing) return { id: existing.id, created: false };

  const taken = await db.resendAccount.findUnique({ where: { workspaceId_name: { workspaceId, name: domain } } });
  const name = taken ? `${domain} (${apiKey.slice(-4)}, ${Date.now().toString(36)})` : domain;
  const account = await db.resendAccount.create({ data: { workspaceId, name, apiKey } });
  return { id: account.id, created: true };
}

import { db } from "@/lib/db";
import { ok, fail, withErrorHandling } from "@/lib/api/response";
import { requireWorkspaceAccess } from "@/lib/auth/require-workspace-access";
import { createDomainSchema } from "@/lib/validation/domain.schema";
import { registerDomain } from "@/lib/dns/verify-domain";
import { getResendApiKey } from "@/lib/email/sender";
import { checkResendKey, findOrCreateAccount } from "@/lib/email/resend-accounts";
import { isSesProvider } from "@/lib/email/get-provider";

export const maxDuration = 30;

type RouteParams = { params: Promise<{ workspaceId: string }> };

export const GET = withErrorHandling(async (req: Request, { params }: RouteParams) => {
  const { workspaceId } = await params;
  const auth = await requireWorkspaceAccess(req, workspaceId, "settings:write");
  if (!auth.ok) return auth.response;

  const domains = await db.sendingDomain.findMany({
    where: { workspaceId },
    orderBy: { createdAt: "desc" },
  });

  return ok(domains);
});

export const POST = withErrorHandling(async (req: Request, { params }: RouteParams) => {
  const { workspaceId } = await params;
  const auth = await requireWorkspaceAccess(req, workspaceId, "settings:write");
  if (!auth.ok) return auth.response;

  const body = createDomainSchema.parse(await req.json());

  let resendAccountId = isSesProvider() ? null : (body.resendAccountId ?? null);
  const existing = await db.sendingDomain.findUnique({
    where: { workspaceId_domain: { workspaceId, domain: body.domain } },
  });
  if (existing) return fail(409, "DOMAIN_EXISTS", "This domain is already added.");

  let createdAccountId: string | null = null;
  if (body.resendApiKey && !isSesProvider()) {
    const keyError = await checkResendKey(body.resendApiKey);
    if (keyError) return fail(422, "INVALID_API_KEY", keyError);
    const account = await findOrCreateAccount(db, workspaceId, body.resendApiKey, body.domain);
    resendAccountId = account.id;
    if (account.created) createdAccountId = account.id;
  }

  let registration;
  try {
    const apiKey = await getResendApiKey(db, workspaceId, resendAccountId);
    registration = await registerDomain(body.domain, apiKey, { adoptExisting: resendAccountId !== null });
  } catch (error) {
    // Don't leave behind an account that was only made for this attempt.
    if (createdAccountId) await db.resendAccount.delete({ where: { id: createdAccountId } });
    const message = error instanceof Error ? error.message : "Failed to register domain.";
    return fail(502, "PROVIDER_ERROR", message);
  }

  const domain = await db.sendingDomain.create({
    data: {
      workspaceId,
      domain: body.domain,
      resendAccountId,
      resendDomainId: registration.resendDomainId,
      dnsRecords: registration.dnsRecords as object,
      spfStatus: registration.spfStatus,
      dkimStatus: registration.dkimStatus,
    },
  });

  return ok(domain, 201);
});

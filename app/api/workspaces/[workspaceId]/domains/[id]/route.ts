import { db } from "@/lib/db";
import { ok, fail, withErrorHandling } from "@/lib/api/response";
import { requireWorkspaceAccess } from "@/lib/auth/require-workspace-access";
import { removeDomain, registerDomain, DomainTakenError, type DomainRegistration } from "@/lib/dns/verify-domain";
import { getResendApiKey } from "@/lib/email/sender";
import { isSesProvider } from "@/lib/email/get-provider";
import { moveDomainSchema } from "@/lib/validation/domain.schema";

export const maxDuration = 30;

type RouteParams = { params: Promise<{ workspaceId: string; id: string }> };

const message = (error: unknown) => (error instanceof Error ? error.message : "Unknown provider error.");

function registrationData(registration: DomainRegistration) {
  return {
    resendDomainId: registration.resendDomainId,
    dnsRecords: registration.dnsRecords as object,
    spfStatus: registration.spfStatus,
    dkimStatus: registration.dkimStatus,
    verifiedAt: null,
  };
}

/** Moves a domain to another Resend account (null = the workspace default). */
export const PATCH = withErrorHandling(async (req: Request, { params }: RouteParams) => {
  const { workspaceId, id } = await params;
  const auth = await requireWorkspaceAccess(req, workspaceId, "settings:write");
  if (!auth.ok) return auth.response;
  if (isSesProvider()) return fail(409, "NOT_SUPPORTED", "This deployment sends through Amazon SES.");

  const { resendAccountId } = moveDomainSchema.parse(await req.json());
  const domain = await db.sendingDomain.findFirst({ where: { id, workspaceId } });
  if (!domain) return fail(404, "NOT_FOUND", "Domain not found.");
  if (domain.resendAccountId === resendAccountId) return ok(domain);

  const oldId = domain.resendDomainId;
  let oldKey: string | undefined;
  let newKey: string | undefined;
  let registration: DomainRegistration;

  const registerOnNew = () =>
    registerDomain(domain.domain, newKey, { adoptExisting: resendAccountId !== null });

  try {
    oldKey = await getResendApiKey(db, workspaceId, domain.resendAccountId);
    newKey = await getResendApiKey(db, workspaceId, resendAccountId);
    // Try the new account first, so a bad key or plan limit leaves the old setup intact.
    registration = await registerOnNew();
  } catch (error) {
    if (!(error instanceof DomainTakenError) || !oldId) return fail(502, "PROVIDER_ERROR", message(error));

    // Resend allows a domain on one account only, so release it first.
    try {
      await removeDomain(oldId, oldKey);
    } catch (removeError) {
      return fail(502, "PROVIDER_ERROR", `Couldn't remove the domain from its current account: ${message(removeError)}`);
    }

    try {
      registration = await registerOnNew();
    } catch (registerError) {
      // Put it back where it was. Resend may issue new DNS records.
      try {
        const restored = await registerDomain(domain.domain, oldKey, { adoptExisting: domain.resendAccountId !== null });
        await db.sendingDomain.update({ where: { id }, data: registrationData(restored) });
      } catch (restoreError) {
        console.error("Failed to restore domain after a failed move:", restoreError);
        await db.sendingDomain.update({
          where: { id },
          data: { resendDomainId: null, spfStatus: "PENDING", dkimStatus: "PENDING", verifiedAt: null },
        });
        return fail(502, "PROVIDER_ERROR", `Move failed and the domain is no longer registered. Remove it and add it again. ${message(registerError)}`);
      }
      return fail(502, "PROVIDER_ERROR", `Move failed, so the domain was added back to its previous account. Check its DNS records. ${message(registerError)}`);
    }
  }

  const updated = await db.sendingDomain.update({
    where: { id },
    data: { resendAccountId, ...registrationData(registration) },
  });

  // Same id means both keys point at one Resend account: removing would delete it.
  if (oldId && oldId !== registration.resendDomainId) {
    await removeDomain(oldId, oldKey).catch((error) => {
      console.error("Failed to remove domain from its previous Resend account:", error);
    });
  }

  return ok(updated);
});

export const DELETE = withErrorHandling(async (req: Request, { params }: RouteParams) => {
  const { workspaceId, id } = await params;
  const auth = await requireWorkspaceAccess(req, workspaceId, "settings:write");
  if (!auth.ok) return auth.response;

  const domain = await db.sendingDomain.findFirst({ where: { id, workspaceId } });
  if (!domain) return fail(404, "NOT_FOUND", "Domain not found.");

  if (domain.resendDomainId) {
    const apiKey = await getResendApiKey(db, workspaceId, domain.resendAccountId);
    await removeDomain(domain.resendDomainId, apiKey).catch((error) => {
      console.error("Failed to remove domain from Resend:", error);
    });
  }

  await db.sendingDomain.delete({ where: { id } });

  return ok({ id });
});

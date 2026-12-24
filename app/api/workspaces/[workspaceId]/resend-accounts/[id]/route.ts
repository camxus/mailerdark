import { db } from "@/lib/db";
import { ok, fail, withErrorHandling } from "@/lib/api/response";
import { requireWorkspaceAccess } from "@/lib/auth/require-workspace-access";
import { updateResendAccountSchema } from "@/lib/validation/resend-account.schema";
import { checkResendKey, toPublicAccount } from "@/lib/email/resend-accounts";

export const maxDuration = 30;

type RouteParams = { params: Promise<{ workspaceId: string; id: string }> };

const include = {
  domains: { select: { resendDomainId: true } },
  _count: { select: { domains: true } },
};

export const PATCH = withErrorHandling(async (req: Request, { params }: RouteParams) => {
  const { workspaceId, id } = await params;
  const auth = await requireWorkspaceAccess(req, workspaceId, "settings:write");
  if (!auth.ok) return auth.response;

  const body = updateResendAccountSchema.parse(await req.json());
  const account = await db.resendAccount.findFirst({ where: { id, workspaceId }, include });
  if (!account) return fail(404, "NOT_FOUND", "Resend account not found.");

  if (body.apiKey) {
    const domainIds = account.domains.flatMap((d) => d.resendDomainId ?? []);
    const keyError = await checkResendKey(body.apiKey, domainIds);
    if (keyError) return fail(422, "INVALID_API_KEY", keyError);
  }

  const updated = await db.resendAccount.update({ where: { id }, data: body, include });
  return ok(toPublicAccount(updated));
});

export const DELETE = withErrorHandling(async (req: Request, { params }: RouteParams) => {
  const { workspaceId, id } = await params;
  const auth = await requireWorkspaceAccess(req, workspaceId, "settings:write");
  if (!auth.ok) return auth.response;

  const account = await db.resendAccount.findFirst({ where: { id, workspaceId }, include });
  if (!account) return fail(404, "NOT_FOUND", "Resend account not found.");
  if (account._count.domains > 0) {
    return fail(409, "ACCOUNT_IN_USE", "Move or remove this account's domains first.");
  }

  await db.resendAccount.delete({ where: { id } });
  return ok({ id });
});

import { db } from "@/lib/db";
import { ok, fail, withErrorHandling } from "@/lib/api/response";
import { requireWorkspaceAccess } from "@/lib/auth/require-workspace-access";
import { createResendAccountSchema } from "@/lib/validation/resend-account.schema";
import { checkResendKey, toPublicAccount } from "@/lib/email/resend-accounts";
import { isSesProvider } from "@/lib/email/get-provider";

export const maxDuration = 30;

type RouteParams = { params: Promise<{ workspaceId: string }> };

export const GET = withErrorHandling(async (req: Request, { params }: RouteParams) => {
  const { workspaceId } = await params;
  const auth = await requireWorkspaceAccess(req, workspaceId, "settings:write");
  if (!auth.ok) return auth.response;

  const accounts = await db.resendAccount.findMany({
    where: { workspaceId },
    include: { _count: { select: { domains: true } } },
    orderBy: { createdAt: "asc" },
  });

  return ok({ enabled: !isSesProvider(), accounts: accounts.map(toPublicAccount) });
});

export const POST = withErrorHandling(async (req: Request, { params }: RouteParams) => {
  const { workspaceId } = await params;
  const auth = await requireWorkspaceAccess(req, workspaceId, "settings:write");
  if (!auth.ok) return auth.response;
  if (isSesProvider()) return fail(409, "NOT_SUPPORTED", "This deployment sends through Amazon SES.");

  const body = createResendAccountSchema.parse(await req.json());

  const existing = await db.resendAccount.findUnique({
    where: { workspaceId_name: { workspaceId, name: body.name } },
  });
  if (existing) return fail(409, "ACCOUNT_EXISTS", "An account with this name already exists.");

  const keyError = await checkResendKey(body.apiKey);
  if (keyError) return fail(422, "INVALID_API_KEY", keyError);

  const account = await db.resendAccount.create({ data: { workspaceId, ...body } });
  return ok(toPublicAccount(account), 201);
});

import { z } from "zod";
import { db } from "@/lib/db";
import { ok, fail, withErrorHandling } from "@/lib/api/response";
import { requireWorkspaceAccess } from "@/lib/auth/require-workspace-access";
import { audienceSchema } from "@/lib/validation/campaign.schema";
import { previewAudience } from "@/lib/audience/resolve";

type RouteParams = { params: Promise<{ workspaceId: string; id: string }> };

const bodySchema = z.object({
  // Preview an unsaved audience while the user is still editing it. When
  // omitted, the campaign's saved audience is used.
  audience: audienceSchema.optional(),
  limit: z.number().int().min(1).max(500).optional(),
  // Leave out anyone this campaign has already been sent to — what "Continue
  // sending" is actually going to deliver to.
  excludeSent: z.boolean().optional(),
});

async function buildPreview(workspaceId: string, id: string, body: z.infer<typeof bodySchema>) {
  const campaign = await db.campaign.findFirst({ where: { id, workspaceId } });
  if (!campaign) return null;

  let excludeSubscriberIds: string[] | undefined;
  if (body.excludeSent) {
    const sent = await db.emailJob.findMany({
      where: { campaignId: id, status: "SENT" },
      select: { subscriberId: true },
    });
    excludeSubscriberIds = sent.map((j) => j.subscriberId);
  }

  const preview = await previewAudience(
    workspaceId,
    body.audience ?? campaign.audience,
    body.limit ?? 10,
    excludeSubscriberIds
  );

  // Surface the daily cap so "Send now" never silently stops at 100.
  const today = new Date();
  today.setUTCHours(0, 0, 0, 0);
  const [settings, sentToday] = await Promise.all([
    db.workspaceSettings.findUnique({ where: { workspaceId } }),
    db.emailJob.count({ where: { workspaceId, status: "SENT", sentAt: { gte: today } } }),
  ]);
  const dailySendLimit = settings?.dailySendLimit ?? 100;

  return {
    ...preview,
    dailySendLimit,
    sentToday,
    remainingToday: dailySendLimit > 0 ? Math.max(0, dailySendLimit - sentToday) : null,
  };
}

/** Audience summary for the campaign's saved audience. */
export const GET = withErrorHandling(async (req: Request, { params }: RouteParams) => {
  const { workspaceId, id } = await params;
  const auth = await requireWorkspaceAccess(req, workspaceId, "campaigns:read");
  if (!auth.ok) return auth.response;

  const result = await buildPreview(workspaceId, id, {});
  if (!result) return fail(404, "NOT_FOUND", "Campaign not found.");
  return ok(result);
});

/** Audience summary for an audience that hasn't been saved yet. */
export const POST = withErrorHandling(async (req: Request, { params }: RouteParams) => {
  const { workspaceId, id } = await params;
  const auth = await requireWorkspaceAccess(req, workspaceId, "campaigns:read");
  if (!auth.ok) return auth.response;

  const body = bodySchema.parse(await req.json().catch(() => ({})));
  const result = await buildPreview(workspaceId, id, body);
  if (!result) return fail(404, "NOT_FOUND", "Campaign not found.");
  return ok(result);
});

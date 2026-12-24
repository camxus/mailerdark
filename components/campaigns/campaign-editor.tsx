"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowLeft, Send, Calendar, Pause, Trash2, Check,
  MailX, UserPlus, Copy, BarChart3, RefreshCw, AlertCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input, Label, FieldError } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { DropdownMenu } from "@/components/ui/dropdown-menu";
import { Spinner } from "@/components/ui/spinner";
import { Skeleton, FormSkeleton } from "@/components/ui/skeleton";
import { FadeIn } from "@/components/ui/motion";
import { AudienceFilter, type AudienceValue } from "@/components/audience/audience-filter";
import { AudiencePreviewCard, RecipientsPill } from "@/components/audience/audience-preview";
import { TestSendDialog } from "./test-send-dialog";
import { ScheduleDialog } from "./schedule-dialog";
import { CampaignStatsModal } from "@/components/campaigns/campaign-stats-modal";
import { SendCampaignDialog } from "@/components/campaigns/send-campaign-dialog";
import { useDebounced } from "@/lib/use-debounced";
import {
  useCampaign, useUpdateCampaign, useDeleteCampaign,
  usePauseCampaign, useCampaignStats, useResendCampaign, useAudiencePreview,
  type CampaignStatus, type ResendMode,
} from "@/lib/queries/campaigns";

type Tab = "compose" | "audience";
type SaveState = "idle" | "saving" | "saved" | "error";

const statusTone: Record<CampaignStatus, "neutral" | "teal" | "amber" | "green" | "red"> = {
  DRAFT: "neutral",
  SCHEDULED: "amber",
  SENDING: "teal",
  SENT: "green",
  FAILED: "red",
  PAUSED: "amber",
};

export function CampaignEditor({ workspaceId, campaignId }: { workspaceId: string; campaignId: string }) {
  const { data: campaign, isLoading } = useCampaign(workspaceId, campaignId);
  if (isLoading || !campaign) return <FormSkeleton fields={4} />;
  return <CampaignEditorForm key={campaignId} workspaceId={workspaceId} campaign={campaign} />;
}

function CampaignEditorForm({
  workspaceId,
  campaign,
}: {
  workspaceId: string;
  campaign: NonNullable<ReturnType<typeof useCampaign>["data"]>;
}) {
  const router = useRouter();
  const campaignId = campaign.id;

  const updateCampaign = useUpdateCampaign(workspaceId, campaignId);
  const deleteCampaign = useDeleteCampaign(workspaceId);
  const pauseCampaign = usePauseCampaign(workspaceId, campaignId);
  const resendCampaign = useResendCampaign(workspaceId, campaignId);

  const isLive = campaign.status !== "DRAFT";

  const { data: stats } = useCampaignStats(workspaceId, campaignId, {
    pollMs: campaign.status === "SENDING" ? 4000 : undefined,
  });

  const [tab, setTab] = useState<Tab>("compose");
  const [subject, setSubject] = useState(campaign.subject);
  const [fromName, setFromName] = useState(campaign.fromName);
  const [fromEmail, setFromEmail] = useState(campaign.fromEmail);
  const [replyTo, setReplyTo] = useState(campaign.replyTo ?? "");
  // An empty audience means "all subscribers" — the default.
  const [audience, setAudience] = useState<AudienceValue>(campaign.audience ?? {});
  const [showTestSend, setShowTestSend] = useState(false);
  const [showSchedule, setShowSchedule] = useState(false);
  const [showStats, setShowStats] = useState(false);
  const [sendDialog, setSendDialog] = useState<{ mode: "send" | "continue" | "failed" } | null>(null);
  const [opening, setOpening] = useState(false);

  // ── Live audience preview ──────────────────────────────────────────────
  const debouncedAudience = useDebounced(audience, 350);
  const audiencePreview = useAudiencePreview(workspaceId, campaignId, debouncedAudience);

  // ── Auto-save ──────────────────────────────────────────────────────────
  // Saves only when the details actually differ from what the server has. The
  // email body is edited on the compose page, so it's deliberately not part of
  // this payload (a stale copy here could overwrite those edits).
  // (It used to depend on the mutation's isPending flag, which re-armed the
  // timer after every save and PATCHed the draft in an endless loop.)
  const payload = useMemo(() => {
    const p: Record<string, unknown> = { subject, audience };
    if (fromName) p.fromName = fromName;
    if (fromEmail) p.fromEmail = fromEmail;
    if (replyTo) p.replyTo = replyTo;
    return p;
  }, [subject, audience, fromName, fromEmail, replyTo]);
  const payloadKey = useMemo(() => JSON.stringify(payload), [payload]);

  const [saveState, setSaveState] = useState<SaveState>("idle");
  const lastSavedKey = useRef(payloadKey);
  const latest = useRef({ key: payloadKey, payload });
  const inflight = useRef<Promise<boolean> | null>(null);
  const { mutateAsync: persist } = updateCampaign;

  useEffect(() => {
    latest.current = { key: payloadKey, payload };
  });

  /** Saves until the server matches the editor. Resolves false if a save failed. */
  const saveNow = useCallback((): Promise<boolean> => {
    if (inflight.current) return inflight.current;
    const run = (async () => {
      try {
        while (latest.current.key !== lastSavedKey.current) {
          const { key, payload: body } = latest.current;
          setSaveState("saving");
          await persist(body);
          lastSavedKey.current = key;
        }
        setSaveState("saved");
        return true;
      } catch {
        setSaveState("error");
        return false;
      } finally {
        inflight.current = null;
      }
    })();
    inflight.current = run;
    return run;
  }, [persist]);

  useEffect(() => {
    if (isLive || payloadKey === lastSavedKey.current) return;
    const t = setTimeout(() => void saveNow(), 1200);
    return () => clearTimeout(t);
  }, [payloadKey, isLive, saveNow]);

  async function openSendDialog(mode: "send" | "continue" | "failed") {
    // Never send with a stale audience: flush any pending edits first.
    setOpening(true);
    const saved = isLive ? true : await saveNow();
    setOpening(false);
    if (saved) setSendDialog({ mode });
  }

  async function handleDelete() {
    if (!confirm("Delete this draft campaign?")) return;
    await deleteCampaign.mutateAsync(campaignId);
    router.push(`/w/${workspaceId}/campaigns`);
  }

  async function handleResend(mode: ResendMode) {
    const result = await resendCampaign.mutateAsync(mode);
    router.push(`/w/${workspaceId}/campaigns/${result.id}/edit`);
  }

  const anyError =
    updateCampaign.error?.message ||
    pauseCampaign.error?.message ||
    resendCampaign.error?.message ||
    deleteCampaign.error?.message;

  return (
    <div className="space-y-5">
      {/* ── Back + title ── */}
      <div className="flex items-center justify-between">
        <button
          onClick={() => router.push(`/w/${workspaceId}/campaigns`)}
          className="flex items-center gap-1.5 text-sm text-ink-soft transition-colors hover:text-ink"
        >
          <ArrowLeft size={15} /> Back to campaigns
        </button>
        <Button
          variant="secondary"
          onClick={() => router.push(`/w/${workspaceId}/campaigns/${campaignId}/compose`)}
        >
          Edit content
        </Button>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-2">
          <div className="flex items-center gap-3">
            <h1 className="text-xl font-semibold text-ink">{subject || "Untitled campaign"}</h1>
            <Badge tone={statusTone[campaign.status]}>{campaign.status.toLowerCase()}</Badge>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <RecipientsPill
              data={audiencePreview.data}
              isLoading={audiencePreview.isLoading}
              onClick={() => setTab("audience")}
            />
            {!isLive && <SaveStatus state={saveState} />}
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          {campaign.status === "DRAFT" && (
            <button
              onClick={handleDelete}
              disabled={deleteCampaign.isPending}
              className="rounded-md p-2 text-ink-soft transition-colors hover:bg-red-soft hover:text-red disabled:opacity-50"
              title="Delete draft"
            >
              {deleteCampaign.isPending ? <Spinner /> : <Trash2 size={16} />}
            </button>
          )}
          {!isLive && (
            <Button
              variant="secondary"
              onClick={() => void saveNow()}
              loading={saveState === "saving"}
            >
              {saveState === "saving" ? "Saving…" : "Save draft"}
            </Button>
          )}
          {!isLive && (
            <Button variant="secondary" onClick={() => setShowTestSend(true)}>
              Send test
            </Button>
          )}
          {!isLive && (
            <Button variant="secondary" onClick={() => setShowSchedule(true)}>
              <Calendar size={15} /> Schedule
            </Button>
          )}
          {!isLive && (
            <Button onClick={() => openSendDialog("send")} loading={opening}>
              {!opening && <Send size={15} />}
              {opening ? "Preparing…" : "Send now"}
            </Button>
          )}
          {(campaign.status === "SENDING" || campaign.status === "SCHEDULED") && (
            <Button
              variant="secondary"
              onClick={() => pauseCampaign.mutate()}
              loading={pauseCampaign.isPending}
            >
              {!pauseCampaign.isPending && <Pause size={15} />} Pause
            </Button>
          )}
          {(campaign.status === "SENT" || campaign.status === "FAILED" || campaign.status === "PAUSED") && (
            <DropdownMenu
              trigger={
                <Button variant="secondary" loading={resendCampaign.isPending}>
                  {!resendCampaign.isPending && <Send size={15} />}
                  {campaign.status === "PAUSED" ? "Continue Sending" : "Send again"}
                </Button>
              }
              items={[
                ...(campaign.status === "PAUSED"
                  ? [
                      {
                        label: "Continue Sending",
                        description: "Resume sending remaining recipients directly",
                        icon: <RefreshCw size={15} />,
                        onClick: () => void openSendDialog("continue"),
                      },
                    ]
                  : []),
                ...((stats?.failed ?? 0) > 0
                  ? [
                      {
                        label: "Send to all failed",
                        description: "Resend directly to every recipient whose previous send failed",
                        icon: <AlertCircle size={15} />,
                        onClick: () => void openSendDialog("failed"),
                      },
                    ]
                  : []),
                {
                  label: "Send to failed",
                  description: "Only recipients whose previous send failed, as a new draft",
                  icon: <MailX size={15} />,
                  onClick: () => handleResend("failed"),
                },
                {
                  label: "Send to non-receivers",
                  description: "Anyone in the audience who never got this email, as a new draft",
                  icon: <UserPlus size={15} />,
                  onClick: () => handleResend("non_receivers"),
                },
                {
                  label: "Send to all",
                  description: "Send this exact campaign again to its full audience",
                  icon: <Copy size={15} />,
                  onClick: () => handleResend("duplicate"),
                },
              ]}
            />
          )}
          {(campaign.status === "SENT" || campaign.status === "SENDING" || campaign.status === "SCHEDULED" || campaign.status === "PAUSED") && (
            <Button variant="ghost" onClick={() => setShowStats(true)} title="View stats">
              <BarChart3 size={15} />
            </Button>
          )}
        </div>
      </div>

      <AnimatePresence initial={false}>
        {anyError && (
          <motion.div
            key="error"
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            className="overflow-hidden"
          >
            <FieldError>{anyError}</FieldError>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ── Stats (while sending) ── */}
      {(campaign.status === "SENDING" || campaign.status === "SCHEDULED") && (
        stats ? (
          <FadeIn>
            <Card className="grid grid-cols-2 divide-y divide-line p-0 sm:grid-cols-5 sm:divide-x sm:divide-y-0">
              <Stat label="Sent" value={stats.sent} />
              <Stat label="Opens" value={`${stats.uniqueOpens} (${Math.round(stats.openRate * 100)}%)`} />
              <Stat label="Clicks" value={`${stats.uniqueClicks} (${Math.round(stats.clickRate * 100)}%)`} />
              <Stat label="Failed" value={stats.failed} />
              <Stat label="Queued" value={stats.queued} />
            </Card>
          </FadeIn>
        ) : (
          <Skeleton className="h-[74px] w-full rounded-lg" />
        )
      )}

      {sendDialog && (
        <SendCampaignDialog
          workspaceId={workspaceId}
          campaignId={campaignId}
          mode={sendDialog.mode}
          onClose={() => setSendDialog(null)}
        />
      )}

      {/* ── Tabs ── */}
      <div className="flex gap-1 border-b border-line">
        {(["compose", "audience"] as Tab[]).map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`relative px-3 py-2 text-sm font-medium capitalize transition-colors ${
              tab === t ? "text-teal-dark" : "text-ink-soft hover:text-ink"
            }`}
          >
            {t}
            {tab === t && (
              <motion.span
                layoutId="campaign-tab-underline"
                className="absolute inset-x-0 -bottom-px h-0.5 rounded-full bg-teal"
                transition={{ type: "spring", stiffness: 500, damping: 36 }}
              />
            )}
          </button>
        ))}
      </div>

      <AnimatePresence mode="wait" initial={false}>
        {/* ── Compose tab ── */}
        {tab === "compose" && (
          <motion.div
            key="compose"
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.14 }}
            className="space-y-4"
          >
            <Card className="p-4">
              <div className="space-y-4">
                <div>
                  <Label htmlFor="subject">Subject</Label>
                  <Input
                    id="subject"
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    disabled={campaign.status !== "DRAFT"}
                    placeholder="Your subject line — {$first_name} merge fields work here"
                  />
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <Label htmlFor="fromName">From name</Label>
                    <Input id="fromName" value={fromName} onChange={(e) => setFromName(e.target.value)} disabled={campaign.status !== "DRAFT"} />
                  </div>
                  <div>
                    <Label htmlFor="fromEmail">From email</Label>
                    <Input id="fromEmail" type="email" value={fromEmail} onChange={(e) => setFromEmail(e.target.value)} disabled={campaign.status !== "DRAFT"} />
                  </div>
                </div>
                <div>
                  <Label htmlFor="replyTo">Reply-to (optional)</Label>
                  <Input id="replyTo" type="email" value={replyTo} onChange={(e) => setReplyTo(e.target.value)} disabled={campaign.status !== "DRAFT"} />
                  <p className="mt-1.5 text-xs text-ink-soft">
                    Verify DNS →{" "}
                    <a href={`/w/${workspaceId}/settings/domains`} className="text-teal underline hover:text-teal-dark">
                      Settings → Sending domains
                    </a>
                  </p>
                </div>
              </div>
            </Card>
          </motion.div>
        )}

        {/* ── Audience tab ── */}
        {tab === "audience" && (
          <motion.div
            key="audience"
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.14 }}
            className="space-y-4"
          >
            <Card className="p-5">
              {isLive && (
                <p className="mb-4 rounded-md bg-canvas px-3 py-2 text-xs text-ink-soft">
                  The audience is locked once a campaign has started sending.
                </p>
              )}
              <div className={isLive ? "pointer-events-none opacity-60" : undefined}>
                <AudienceFilter workspaceId={workspaceId} value={audience} onChange={setAudience} />
              </div>
            </Card>
            <AudiencePreviewCard
              data={audiencePreview.data}
              isLoading={audiencePreview.isLoading}
              isFetching={audiencePreview.isFetching}
              error={audiencePreview.error?.message}
            />
          </motion.div>
        )}
      </AnimatePresence>

      {/* ── Dialogs ── */}
      {showTestSend && (
        <TestSendDialog
          workspaceId={workspaceId}
          campaignId={campaignId}
          onClose={() => setShowTestSend(false)}
        />
      )}
      {showSchedule && (
        <ScheduleDialog
          workspaceId={workspaceId}
          campaignId={campaignId}
          onClose={() => setShowSchedule(false)}
          onScheduled={() => setShowSchedule(false)}
        />
      )}
      {showStats && stats && (
        <CampaignStatsModal
          workspaceId={workspaceId}
          campaignId={campaignId}
          stats={stats}
          onClose={() => setShowStats(false)}
        />
      )}
    </div>
  );
}

function SaveStatus({ state }: { state: SaveState }) {
  return (
    <AnimatePresence mode="wait" initial={false}>
      {state === "saving" && (
        <motion.span
          key="saving"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="flex items-center gap-1.5 text-xs text-ink-soft"
        >
          <Spinner className="h-3 w-3" /> Saving…
        </motion.span>
      )}
      {state === "saved" && (
        <motion.span
          key="saved"
          initial={{ opacity: 0, y: 2 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0 }}
          className="flex items-center gap-1 text-xs text-green"
        >
          <Check size={13} /> All changes saved
        </motion.span>
      )}
      {state === "error" && (
        <motion.span
          key="error"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="flex items-center gap-1 text-xs text-red"
        >
          <AlertCircle size={13} /> Couldn&apos;t save — will retry on your next edit
        </motion.span>
      )}
    </AnimatePresence>
  );
}

function Stat({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="p-4">
      <p className="text-xs text-ink-soft">{label}</p>
      <p className="mt-1 text-lg font-semibold text-ink">{value}</p>
    </div>
  );
}

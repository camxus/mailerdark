"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { AlertTriangle, CheckCircle2, Users } from "lucide-react";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { ProgressBar } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import { TableSkeleton } from "@/components/ui/skeleton";
import { AnimatedNumber } from "@/components/ui/motion";
import { apiFetch, ApiError } from "@/lib/api-fetch";
import {
  useSendCampaignNow,
  useContinueCampaignSending,
  useSendFailedCampaign,
  useAudiencePreview,
  type CampaignRecipient,
  type SendCampaignResult,
} from "@/lib/queries/campaigns";

type Mode = "send" | "continue" | "failed";
type Phase = "review" | "sending" | "done";
type RowStatus = "PENDING" | CampaignRecipient["status"];
type Row = { key: string; subscriberId: string; email: string };

const statusTone: Record<RowStatus, "neutral" | "green" | "red" | "teal"> = {
  SENT: "green",
  FAILED: "red",
  BOUNCED: "red",
  QUEUED: "teal",
  PENDING: "neutral",
};

const SAMPLE_LIMIT = { send: 200, continue: 500, failed: 1 } as const;

export function SendCampaignDialog({
  workspaceId,
  campaignId,
  mode,
  onClose,
}: {
  workspaceId: string;
  campaignId: string;
  mode: Mode;
  onClose: () => void;
}) {
  const sendNow = useSendCampaignNow(workspaceId, campaignId);
  const continueSending = useContinueCampaignSending(workspaceId, campaignId);
  const sendFailed = useSendFailedCampaign(workspaceId, campaignId);

  // The audience is what the campaign is *going to* reach. It used to be read
  // from previous send attempts, so an unsent campaign always looked empty.
  const needsAudience = mode !== "failed";
  const audience = useAudiencePreview(workspaceId, campaignId, undefined, {
    limit: SAMPLE_LIMIT[mode],
    excludeSent: mode === "continue",
    enabled: needsAudience,
  });

  const [phase, setPhase] = useState<Phase>("review");
  const [jobs, setJobs] = useState<CampaignRecipient[]>([]);
  const [jobsLoaded, setJobsLoaded] = useState(false);
  const [frozenRows, setFrozenRows] = useState<Row[] | null>(null);
  const [deselected, setDeselected] = useState<Set<string>>(new Set());
  const [result, setResult] = useState<SendCampaignResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [lockedTarget, setLockedTarget] = useState(0);
  const baselineDone = useRef(0);

  const title =
    mode === "send" ? "Send campaign" : mode === "continue" ? "Continue sending" : "Send to failed";
  const actionLabel =
    mode === "send" ? "Send now" : mode === "continue" ? "Continue Sending" : "Send to all failed";

  const fetchJobs = () =>
    apiFetch<CampaignRecipient[]>(`/api/workspaces/${workspaceId}/campaigns/${campaignId}/recipients`);

  // Existing send attempts: needed for statuses/errors on the rows below.
  useEffect(() => {
    let active = true;
    fetchJobs()
      .then((rows) => active && setJobs(rows))
      .catch((cause) => {
        if (active) setError(cause instanceof Error ? cause.message : "Failed to load recipients.");
      })
      .finally(() => active && setJobsLoaded(true));
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [workspaceId, campaignId]);

  // Live progress while the send request is running.
  useEffect(() => {
    if (phase !== "sending") return;
    let active = true;
    const timer = setInterval(async () => {
      try {
        const rows = await fetchJobs();
        if (active) setJobs(rows);
      } catch {
        // transient polling errors don't matter while sending
      }
    }, 1000);
    return () => {
      active = false;
      clearInterval(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, workspaceId, campaignId]);

  const jobByEmail = useMemo(() => new Map(jobs.map((j) => [j.email, j])), [jobs]);

  const liveRows: Row[] = useMemo(() => {
    if (mode === "failed") {
      return jobs
        .filter((j) => j.status === "FAILED")
        .map((j) => ({ key: j.id, subscriberId: j.subscriberId, email: j.email }));
    }
    return (audience.data?.sample ?? []).map((s) => ({ key: s.id, subscriberId: s.id, email: s.email }));
  }, [mode, jobs, audience.data?.sample]);

  const rows = phase === "review" ? liveRows : (frozenRows ?? liveRows);

  const audienceCount = audience.data?.count ?? 0;
  const truncated = mode !== "failed" && audienceCount > liveRows.length;
  // Per-recipient selection only when every recipient is actually listed.
  const canSelect = mode === "continue" && phase === "review" && !truncated;

  const selectedCount =
    mode === "failed"
      ? liveRows.length
      : canSelect
        ? liveRows.length - deselected.size
        : audienceCount;

  const doneCount = (list: CampaignRecipient[]) =>
    list.filter((j) => j.status === "SENT" || j.status === "FAILED").length;

  // Once sending starts the recipient count is fixed, even if the audience shifts underneath.
  const target = phase === "review" ? selectedCount : lockedTarget;
  const progressDone = Math.max(0, doneCount(jobs) - baselineDone.current);

  const loadingData = (needsAudience && audience.isLoading) || !jobsLoaded;
  const remainingToday = audience.data?.remainingToday ?? null;
  const overLimit =
    mode !== "failed" && remainingToday !== null && (audience.data?.dailySendLimit ?? 0) > 0 && selectedCount > remainingToday;

  function toggle(subscriberId: string) {
    setDeselected((prev) => {
      const next = new Set(prev);
      if (next.has(subscriberId)) next.delete(subscriberId);
      else next.add(subscriberId);
      return next;
    });
  }

  async function startSending() {
    setError(null);
    setResult(null);
    setFrozenRows(liveRows);
    setLockedTarget(selectedCount);
    baselineDone.current = doneCount(jobs);
    setPhase("sending");

    try {
      let res: SendCampaignResult;
      if (mode === "send") {
        res = await sendNow.mutateAsync();
      } else if (mode === "continue") {
        const ids =
          canSelect && deselected.size > 0
            ? liveRows.filter((r) => !deselected.has(r.subscriberId)).map((r) => r.subscriberId)
            : undefined;
        res = await continueSending.mutateAsync(ids);
      } else {
        res = await sendFailed.mutateAsync();
      }
      setJobs(await fetchJobs().catch(() => jobs));
      setResult(res);
      setPhase("done");
    } catch (cause) {
      setError(
        cause instanceof ApiError || cause instanceof Error ? cause.message : "Send failed."
      );
      setJobs(await fetchJobs().catch(() => jobs));
      setPhase("review");
    }
  }

  const sending = phase === "sending";
  const viaSes = result?.results.filter((r) => r.status === "SENT" && r.provider === "ses").length ?? 0;
  const startDisabled = loadingData || selectedCount === 0;

  return (
    <Modal title={title} onClose={onClose}>
      <div className="space-y-4">
        {/* Summary */}
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <div className="flex items-baseline gap-2">
              <AnimatedNumber value={loadingData ? 0 : target} className="text-2xl font-semibold text-ink" />
              <span className="text-sm text-ink-soft">
                {mode === "failed"
                  ? "failed recipients"
                  : mode === "continue"
                    ? "recipients left to send"
                    : "recipients will get this campaign"}
              </span>
            </div>
            {mode === "send" && audience.data?.everyone && (
              <p className="mt-0.5 flex items-center gap-1 text-xs text-ink-soft">
                <Users size={12} /> Audience: all subscribers
              </p>
            )}
          </div>
        </div>

        <AnimatePresence initial={false}>
          {sending && (
            <motion.div
              key="progress"
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              className="overflow-hidden"
            >
              <div className="space-y-1.5">
                <ProgressBar value={progressDone} max={target} indeterminate={target === 0} />
                <p className="text-xs text-ink-soft">
                  <AnimatedNumber value={progressDone} /> of {target.toLocaleString()} processed. Keep this window open.
                </p>
              </div>
            </motion.div>
          )}

          {overLimit && phase === "review" && (
            <Banner key="limit" tone="amber" icon={<AlertTriangle size={15} />}>
              Your daily send limit leaves room for {remainingToday?.toLocaleString()} more today. The rest will pause and
              can be resumed with Continue sending.
            </Banner>
          )}

          {error && (
            <Banner key="error" tone="red" icon={<AlertTriangle size={15} />}>
              {error}
            </Banner>
          )}

          {phase === "done" && result && (
            <Banner key="done" tone={result.failedCount > 0 || result.remaining > 0 ? "amber" : "green"} icon={<CheckCircle2 size={15} />}>
              <span className="font-medium">
                Sent to {result.sentCount.toLocaleString()} {result.sentCount === 1 ? "recipient" : "recipients"}.
              </span>{" "}
              {result.failedCount > 0 && <>{result.failedCount.toLocaleString()} failed (see the errors below). </>}
              {result.remaining > 0 && (
                <>{result.remaining.toLocaleString()} are paused, usually from the daily send limit. Use Continue sending to finish. </>
              )}
              {viaSes > 0 && <>{viaSes.toLocaleString()} went through AWS SES because Resend wasn&apos;t available.</>}
            </Banner>
          )}
        </AnimatePresence>

        {/* Recipients */}
        <div className="max-h-72 overflow-auto rounded-md border border-line">
          {loadingData ? (
            <TableSkeleton rows={5} />
          ) : (
            <table className="w-full text-sm">
              <thead className="sticky top-0 border-b border-line bg-canvas text-left text-xs uppercase tracking-wide text-ink-soft">
                <tr>
                  <th className="w-10 px-3 py-2">
                    {canSelect && <span className="sr-only">Select</span>}
                  </th>
                  <th className="px-3 py-2">Email</th>
                  <th className="px-3 py-2">Status</th>
                  <th className="hidden px-3 py-2 sm:table-cell">Error</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {rows.length === 0 && (
                  <tr>
                    <td colSpan={4} className="px-3 py-8 text-center text-ink-soft">
                      {mode === "continue"
                        ? "No remaining recipients."
                        : mode === "failed"
                          ? "No failed recipients."
                          : "Nobody matches this campaign's audience. Open the Audience tab and choose All subscribers."}
                    </td>
                  </tr>
                )}
                {rows.map((r) => {
                  const job = jobByEmail.get(r.email);
                  const status: RowStatus = job?.status ?? "PENDING";
                  const selected = !deselected.has(r.subscriberId);
                  return (
                    <tr key={r.key} className="hover:bg-canvas">
                      <td className="px-3 py-2">
                        {canSelect && (
                          <input
                            type="checkbox"
                            checked={selected}
                            onChange={() => toggle(r.subscriberId)}
                            className="h-4 w-4 rounded border-line accent-teal"
                            aria-label={`Include ${r.email}`}
                          />
                        )}
                      </td>
                      <td className={`px-3 py-2 ${canSelect && !selected ? "text-ink-soft line-through" : "text-ink"}`}>
                        {r.email}
                      </td>
                      <td className="px-3 py-2">
                        <AnimatePresence mode="wait" initial={false}>
                          <motion.span
                            key={status}
                            initial={{ opacity: 0, scale: 0.85 }}
                            animate={{ opacity: 1, scale: 1 }}
                            exit={{ opacity: 0, scale: 0.85 }}
                            transition={{ duration: 0.12 }}
                            className="inline-block"
                          >
                            <Badge tone={statusTone[status]}>{status.toLowerCase()}</Badge>
                          </motion.span>
                        </AnimatePresence>
                      </td>
                      <td className="hidden px-3 py-2 text-xs text-ink-soft sm:table-cell">{job?.error ?? "—"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
        {truncated && !loadingData && (
          <p className="text-xs text-ink-soft">
            Showing the first {liveRows.length.toLocaleString()} of {audienceCount.toLocaleString()} recipients. Everyone will
            still be included.
          </p>
        )}

        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="secondary" onClick={onClose} disabled={sending}>
            {phase === "done" ? "Done" : "Close"}
          </Button>
          {phase !== "done" && (
            <Button onClick={startSending} loading={sending} disabled={startDisabled}>
              {sending ? "Sending…" : actionLabel}
            </Button>
          )}
        </div>
      </div>
    </Modal>
  );
}

function Banner({
  tone,
  icon,
  children,
}: {
  tone: "amber" | "red" | "green";
  icon: React.ReactNode;
  children: React.ReactNode;
}) {
  const styles = {
    amber: "bg-amber-soft text-amber",
    red: "bg-red-soft text-red",
    green: "bg-green-soft text-green",
  } as const;
  return (
    <motion.div
      initial={{ opacity: 0, height: 0 }}
      animate={{ opacity: 1, height: "auto" }}
      exit={{ opacity: 0, height: 0 }}
      transition={{ duration: 0.18, ease: "easeOut" }}
      className="overflow-hidden"
    >
      <div className={`flex items-start gap-2 rounded-md px-3 py-2 text-sm ${styles[tone]}`}>
        <span className="mt-0.5 shrink-0">{icon}</span>
        <span>{children}</span>
      </div>
    </motion.div>
  );
}

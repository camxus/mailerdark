"use client";

import { AnimatePresence, motion } from "framer-motion";
import { AlertTriangle, Info, Users } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { AnimatedNumber } from "@/components/ui/motion";
import type { AudiencePreview } from "@/lib/queries/campaigns";

/**
 * Shows who a campaign will really go to: the live recipient count (resolved
 * on the server, so the default "all subscribers" is a real number), a sample
 * of addresses, and the things that quietly shrink a send — excluded contacts
 * and the daily sending limit.
 */
export function AudiencePreviewCard({
  data,
  isLoading,
  isFetching,
  error,
}: {
  data: AudiencePreview | undefined;
  isLoading: boolean;
  isFetching: boolean;
  error?: string | null;
}) {
  if (error && !data) {
    return (
      <Card className="p-5">
        <p className="text-sm text-red">Couldn&apos;t load the audience: {error}</p>
      </Card>
    );
  }

  if (isLoading || !data) {
    return (
      <Card className="space-y-3 p-5" aria-busy="true">
        <Skeleton className="h-4 w-28" />
        <Skeleton className="h-8 w-20" />
        <div className="flex gap-2">
          <Skeleton className="h-6 w-40 rounded-full" />
          <Skeleton className="h-6 w-32 rounded-full" />
          <Skeleton className="h-6 w-36 rounded-full" />
        </div>
      </Card>
    );
  }

  const excluded = Math.max(0, data.totalContacts - data.subscribedTotal);
  const hiddenSample = Math.max(0, data.count - data.sample.length);
  const overLimit =
    data.remainingToday !== null && data.dailySendLimit > 0 && data.count > data.remainingToday;

  return (
    <Card className="space-y-4 p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-sm font-medium text-ink">Who will receive this</p>
          <div className="mt-1 flex items-baseline gap-2">
            <AnimatedNumber value={data.count} className="text-3xl font-semibold text-ink" />
            <span className="text-sm text-ink-soft">
              {data.count === 1 ? "recipient" : "recipients"}
            </span>
          </div>
          <p className="mt-1 text-xs text-ink-soft">
            {data.everyone
              ? "Every subscribed contact (the default)."
              : `${data.count.toLocaleString()} of ${data.subscribedTotal.toLocaleString()} subscribed contacts match.`}
          </p>
        </div>
        <AnimatePresence>
          {isFetching && (
            <motion.span
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="flex items-center gap-1.5 text-xs text-ink-soft"
            >
              <Spinner className="h-3.5 w-3.5" /> Updating
            </motion.span>
          )}
        </AnimatePresence>
      </div>

      <AnimatePresence initial={false}>
        {data.sample.length > 0 && (
          <motion.div
            key="sample"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="flex flex-wrap gap-1.5"
          >
            {data.sample.map((s) => (
              <span
                key={s.id}
                className="rounded-full border border-line bg-canvas px-2.5 py-0.5 text-xs text-ink-soft"
              >
                {s.email}
              </span>
            ))}
            {hiddenSample > 0 && (
              <span className="px-1 py-0.5 text-xs text-ink-soft">
                +{hiddenSample.toLocaleString()} more
              </span>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence initial={false}>
        {data.count === 0 && (
          <Notice key="empty" tone="amber" icon={<AlertTriangle size={15} />}>
            {data.subscribedTotal === 0
              ? "You don't have any subscribed contacts yet, so there is nobody to send to."
              : "No subscribers match these settings. Choose All subscribers or loosen the conditions."}
          </Notice>
        )}
        {overLimit && data.count > 0 && (
          <Notice key="limit" tone="amber" icon={<AlertTriangle size={15} />}>
            Your daily send limit leaves room for {data.remainingToday?.toLocaleString()} more today. The
            rest will pause, and you can resume them with Continue sending.
          </Notice>
        )}
        {excluded > 0 && (
          <Notice key="excluded" tone="neutral" icon={<Info size={15} />}>
            {excluded.toLocaleString()} {excluded === 1 ? "contact is" : "contacts are"} left out because they
            are unsubscribed, bounced or cleaned.
          </Notice>
        )}
      </AnimatePresence>
    </Card>
  );
}

/** One-line recipient count for the campaign header. */
export function RecipientsPill({
  data,
  isLoading,
  onClick,
}: {
  data: AudiencePreview | undefined;
  isLoading: boolean;
  onClick?: () => void;
}) {
  if (isLoading || !data) {
    return <Skeleton className="h-6 w-36 rounded-full" />;
  }
  const empty = data.count === 0;
  return (
    <motion.button
      type="button"
      onClick={onClick}
      whileTap={{ scale: 0.97 }}
      title="View or change the audience"
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium transition-colors ${
        empty
          ? "border-amber/40 bg-amber-soft text-amber"
          : "border-line bg-surface text-ink-soft hover:bg-canvas"
      }`}
    >
      <Users size={12} />
      <AnimatedNumber value={data.count} />
      <span>{data.count === 1 ? "recipient" : "recipients"}</span>
      <span className="text-ink-soft/70">{data.everyone ? "· all subscribers" : "· filtered"}</span>
    </motion.button>
  );
}

function Notice({
  tone,
  icon,
  children,
}: {
  tone: "amber" | "neutral";
  icon: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, height: 0 }}
      animate={{ opacity: 1, height: "auto" }}
      exit={{ opacity: 0, height: 0 }}
      transition={{ duration: 0.18, ease: "easeOut" }}
      className="overflow-hidden"
    >
      <div
        className={`flex items-start gap-2 rounded-md px-3 py-2 text-xs ${
          tone === "amber" ? "bg-amber-soft text-amber" : "bg-canvas text-ink-soft"
        }`}
      >
        <span className="mt-px shrink-0">{icon}</span>
        <span>{children}</span>
      </div>
    </motion.div>
  );
}

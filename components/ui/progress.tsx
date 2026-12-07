"use client";

import { motion } from "framer-motion";
import { cx } from "@/lib/cx";

export function ProgressBar({
  value,
  max,
  className,
  indeterminate = false,
}: {
  value: number;
  max?: number;
  className?: string;
  /** Use when the total isn't known yet — shows a sliding bar. */
  indeterminate?: boolean;
}) {
  const percentage = max && max > 0 ? Math.min(100, Math.max(0, (value / max) * 100)) : value;

  return (
    <div
      className={cx("h-2 w-full overflow-hidden rounded-full bg-canvas", className)}
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={indeterminate ? undefined : Math.round(percentage)}
    >
      {indeterminate ? (
        <div className="progress-indeterminate h-full rounded-full bg-teal" />
      ) : (
        <motion.div
          className="h-full rounded-full bg-teal"
          initial={false}
          animate={{ width: `${percentage}%` }}
          transition={{ type: "spring", stiffness: 140, damping: 24 }}
        />
      )}
    </div>
  );
}

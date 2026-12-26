"use client";

import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react";
import { cx } from "@/lib/cx";

export type Sort = { column: string; order: "asc" | "desc" };

export function SortableHead({
  column,
  label,
  sort,
  onSort,
  className,
}: {
  column: string;
  label: string;
  sort: Sort | null;
  onSort: (column: string) => void;
  className?: string;
}) {
  const order = sort?.column === column ? sort.order : null;
  const Icon = order === "asc" ? ArrowUp : order === "desc" ? ArrowDown : ArrowUpDown;

  return (
    <th
      aria-sort={order === "asc" ? "ascending" : order === "desc" ? "descending" : undefined}
      className={cx("px-3 py-2 sm:px-4 sm:py-3 font-medium whitespace-nowrap", className)}
    >
      <button
        type="button"
        onClick={() => onSort(column)}
        className={cx("inline-flex items-center gap-1.5 hover:text-ink", order && "text-ink")}
      >
        {label}
        <Icon size={14} className={order ? undefined : "opacity-40"} />
      </button>
    </th>
  );
}

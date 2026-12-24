import type { ComponentProps } from "react";
import { cx } from "@/lib/cx";

export function Table({ className, ...props }: ComponentProps<"table">) {
  return <div className="relative w-full overflow-x-auto"><table data-slot="table" className={cx("w-full caption-bottom text-sm", className)} {...props} /></div>;
}

export function TableHeader({ className, ...props }: ComponentProps<"thead">) {
  return <thead data-slot="thead" className={cx("[&_tr]:border-b", className)} {...props} />;
}

export function TableBody({ className, ...props }: ComponentProps<"tbody">) {
  return <tbody data-slot="tbody" className={cx("[&_tr:last-child]:border-0", className)} {...props} />;
}

export function TableRow({ className, ...props }: ComponentProps<"tr">) {
  return <tr data-slot="tr" className={cx("border-b border-border transition-colors hover:bg-accent/50", className)} {...props} />;
}

export function TableHead({ className, ...props }: ComponentProps<"th">) {
  return <th data-slot="th" className={cx("h-10 px-3 text-left align-middle font-medium text-muted-foreground", className)} {...props} />;
}

export function TableCell({ className, ...props }: ComponentProps<"td">) {
  return <td data-slot="td" className={cx("px-3 py-2.5 align-middle", className)} {...props} />;
}

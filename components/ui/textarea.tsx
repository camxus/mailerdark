import type { ComponentProps } from "react";
import { cx } from "@/lib/cx";

export function Textarea({ className, ...props }: ComponentProps<"textarea">) {
  return <textarea data-slot="textarea" className={cx("min-h-20 w-full py-2 rounded-md border border-input bg-card px-3 text-sm placeholder:text-muted-foreground focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring disabled:opacity-50", className)} {...props} />;
}

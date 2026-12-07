"use client";

import { Card } from "@/components/ui/card";
import { AnimatedNumber } from "@/components/ui/motion";

export function StatCard({ label, value }: { label: string; value: number }) {
  return (
    <Card className="p-4">
      <p className="text-sm text-ink-soft">{label}</p>
      <p className="mt-1 text-2xl font-semibold text-ink">
        <AnimatedNumber value={value} from={0} />
      </p>
    </Card>
  );
}

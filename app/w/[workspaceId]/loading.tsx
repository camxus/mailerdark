import { Card } from "@/components/ui/card";
import { Skeleton, TableSkeleton } from "@/components/ui/skeleton";

// Shown instantly while a workspace page's server data streams in.
export default function Loading() {
  return (
    <div className="space-y-6" role="status" aria-label="Loading">
      <div className="space-y-2">
        <Skeleton className="h-6 w-44" />
        <Skeleton className="h-4 w-64 max-w-full" />
      </div>
      <div className="responsive-grid">
        {[0, 1, 2].map((i) => (
          <Card key={i} className="space-y-2 p-4">
            <Skeleton className="h-4 w-28" />
            <Skeleton className="h-7 w-16" />
          </Card>
        ))}
      </div>
      <Card>
        <TableSkeleton rows={5} />
      </Card>
    </div>
  );
}

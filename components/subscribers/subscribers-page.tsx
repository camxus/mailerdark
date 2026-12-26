"use client";

import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "@/components/ui/select";
import { useFields } from "@/lib/queries/fields";
import { SortableHead, type Sort } from "./sortable-head";
import { ColumnPicker } from "./column-picker";
import { useVisibleColumns } from "./use-visible-columns";
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "@/components/ui/table";
import { useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Search, Plus, Upload, Trash2, X, ChevronDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { MotionTBody, MotionTr } from "@/components/ui/motion";
import { TableSkeleton } from "@/components/ui/skeleton";
import { Input } from "@/components/ui/input";
import { Card, EmptyState } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { DropdownMenu } from "@/components/ui/dropdown-menu";
import { SubscriberStatusBadge } from "@/components/ui/badge";
import { useSubscribers, useBatchDeleteSubscribers } from "@/lib/queries/subscribers";
import { useGroups } from "@/lib/queries/groups";
import { AddSubscriberDialog } from "./add-subscriber-dialog";
import { ImportSubscribersDialog } from "./import-subscribers-dialog";

const PAGE_SIZE = 25;

function formatValue(value: unknown): string {
  if (value === undefined || value === null || value === "") return "—";
  if (typeof value === "boolean") return value ? "Yes" : "No";
  return String(value);
}

export function SubscribersPage({ workspaceId }: { workspaceId: string }) {
  const searchParams = useSearchParams();
  const [search, setSearch] = useState("");
  const [groupId, setGroupId] = useState<string | undefined>(
    searchParams.get("groupId") ?? undefined
  );
  const [status, setStatus] = useState<string | undefined>();
  // null = the default order, newest first.
  const [sort, setSort] = useState<Sort | null>(null);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [showAddDialog, setShowAddDialog] = useState(false);
  const [showImportDialog, setShowImportDialog] = useState(false);

  const { data, isLoading, refetch, fetchNextPage, hasNextPage, isFetchingNextPage } = useSubscribers(
    workspaceId,
    { search, groupId, status, sort: sort?.column, order: sort?.order, limit: PAGE_SIZE }
  );
  const batchDelete = useBatchDeleteSubscribers(workspaceId);
  const { data: groups } = useGroups(workspaceId);
  const { data: fields } = useFields(workspaceId);
  const [visibleKeys, toggleColumn] = useVisibleColumns(workspaceId);

  const pageSubscribers = data?.subscribers ?? [];
  const stats = data?.stats;
  const hasMore = Boolean(hasNextPage);

  // Defined fields, plus any keys on loaded subscribers that have no field (e.g. from older imports).
  const columns = [...(fields ?? []).map((field) => ({ key: field.key, label: field.label }))];
  for (const subscriber of pageSubscribers) {
    for (const key of Object.keys(subscriber.customFields ?? {})) {
      if (!columns.some((c) => c.key === key)) columns.push({ key, label: key });
    }
  }
  const visibleColumns = columns.filter((c) => visibleKeys.includes(c.key));

  const selectedCount = selectedIds.size;
  const allSelected = pageSubscribers.length > 0 && selectedCount === pageSubscribers.length;

  // Each click on a header goes: ascending, descending, back to the default.
  function toggleSort(column: string) {
    setSort((current) => {
      if (current?.column !== column) return { column, order: "asc" };
      return current.order === "asc" ? { column, order: "desc" } : null;
    });
    setSelectedIds(new Set());
  }

  function toggleSelect(id: string) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  }

  function toggleSelectAll() {
    if (allSelected) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(pageSubscribers.map((s) => s.id)));
    }
  }

  async function handleBatchDelete() {
    if (!confirm(`Delete ${selectedCount} subscribers? This can't be undone.`)) return;
    await batchDelete.mutateAsync(Array.from(selectedIds));
    setSelectedIds(new Set());
    refetch();
  }

  const statusCounts = useMemo(() => {
    if (!stats?.byStatus) return {};
    return stats.byStatus;
  }, [stats]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold text-ink">Subscribers</h1>
          <p className="mt-1 text-sm text-ink-soft">Everyone in your audience, in one place.</p>
        </div>
        <div className="flex flex-col sm:flex-row gap-2">
          <Button onClick={() => setShowAddDialog(true)}>
            <Plus size={16} /> Add subscriber
          </Button>
          <Button variant="secondary" onClick={() => setShowImportDialog(true)}>
            <Upload size={16} /> Import CSV
          </Button>
        </div>
      </div>

      {stats && (
        <Card className="p-4">
          <div className="flex flex-wrap items-center gap-4 text-sm">
            <span className="font-medium text-ink">Total: {stats.total}</span>
            <div className="flex flex-wrap gap-2">
              {Object.entries(statusCounts).map(([s, count]) => (
                <Badge key={s} tone={s === "SUBSCRIBED" ? "teal" : s === "UNSUBSCRIBED" ? "amber" : "neutral"}>
                  {s.toLowerCase()}: {count}
                </Badge>
              ))}
            </div>
          </div>
        </Card>
      )}

      {selectedCount > 0 && (
        <Card className="p-3 flex items-center justify-between">
          <span className="text-sm text-ink">{selectedCount} selected</span>
          <div className="flex gap-2">
            <Button variant="danger" onClick={handleBatchDelete} disabled={batchDelete.isPending}>
              <Trash2 size={15} /> Delete
            </Button>
            <Button variant="secondary" onClick={() => setSelectedIds(new Set())}>
              <X size={15} /> Clear
            </Button>
          </div>
        </Card>
      )}

      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:gap-3">
        <div className="relative w-full sm:w-64">
          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-soft" />
          <Input
            value={search}
            onChange={(e) => { setSearch(e.target.value); }}
            placeholder="Search by email"
            className="pl-9 w-full"
          />
        </div>
        <Select value={groupId ?? "all"} onValueChange={(v) => setGroupId(v === "all" ? undefined : v)}>
          <SelectTrigger aria-label="Filter by group" className="w-full sm:w-44">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All groups</SelectItem>
            {groups?.map((g) => (
              <SelectItem key={g.id} value={g.id}>{g.name}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={status ?? "all"} onValueChange={(v) => setStatus(v === "all" ? undefined : v)}>
          <SelectTrigger aria-label="Filter by status" className="w-full sm:w-44">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All statuses</SelectItem>
            <SelectItem value="SUBSCRIBED">Subscribed</SelectItem>
            <SelectItem value="UNSUBSCRIBED">Unsubscribed</SelectItem>
            <SelectItem value="BOUNCED">Bounced</SelectItem>
            <SelectItem value="CLEANED">Cleaned</SelectItem>
          </SelectContent>
        </Select>
        <div className="sm:ml-auto">
          <ColumnPicker columns={columns} selected={visibleKeys} onToggle={toggleColumn} />
        </div>
      </div>

      <Card>
        {isLoading ? (
          <TableSkeleton />
        ) : !data || pageSubscribers.length === 0 ? (
          <EmptyState
            title="No subscribers found"
            description="Add your first subscriber, or adjust your search and filters."
            action={<Button onClick={() => setShowAddDialog(true)}>Add subscriber</Button>}
          />
        ) : (
          <div className="table-container">
            <Table className="w-full text-sm">
              <TableHeader>
                <TableRow className="border-b border-line text-left text-ink-soft">
                      <TableHead className="px-3 py-2 sm:px-4 sm:py-3 w-10">
                        <input
                          type="checkbox"
                          checked={allSelected}
                          onChange={toggleSelectAll}
                          className="h-4 w-4 rounded border border-line bg-surface accent-teal"
                        />
                      </TableHead>
                      <SortableHead column="email" label="Email" sort={sort} onSort={toggleSort} />
                  <SortableHead column="status" label="Status" sort={sort} onSort={toggleSort} className="hidden sm:table-cell" />
                  <th className="px-3 py-2 sm:px-4 sm:py-3 font-medium hidden md:table-cell">Groups</th>
                  {visibleColumns.map((c) => (
                    <SortableHead key={c.key} column={`field:${c.key}`} label={c.label} sort={sort} onSort={toggleSort} />
                  ))}
                  <SortableHead column="createdAt" label="Added" sort={sort} onSort={toggleSort} className="hidden lg:table-cell" />
                </TableRow>
              </TableHeader>
              <MotionTBody className="divide-y divide-line">
                {pageSubscribers.map((s) => {
                  const checked = selectedIds.has(s.id);
                  return (
                    <MotionTr key={s.id} className={checked ? "bg-teal-soft/40" : "hover:bg-canvas"}>
                      <td className="px-3 py-2 sm:px-4 sm:py-3">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleSelect(s.id)}
                          className="h-4 w-4 rounded border border-line bg-surface accent-teal"
                        />
                      </td>
                      <TableCell className="px-3 py-2 sm:px-4 sm:py-3">
                        <div>
                          <Link
                            href={`/w/${workspaceId}/subscribers/${s.id}`}
                            className="font-medium text-ink hover:text-teal-dark"
                          >
                            {s.email}
                          </Link>
                          <div className="mt-1 sm:hidden">
                            <SubscriberStatusBadge status={s.status} />
                          </div>
                        </div>
                      </TableCell>
                      <TableCell className="px-3 py-2 sm:px-4 sm:py-3 hidden sm:table-cell">
                        <SubscriberStatusBadge status={s.status} />
                      </TableCell>
                      <TableCell className="px-3 py-2 sm:px-4 sm:py-3 text-ink-soft hidden md:table-cell">
                        {s.groups.length > 0 ? s.groups.map((g) => g.name).join(", ") : "—"}
                      </TableCell>
                      {visibleColumns.map((c) => (
                        <TableCell key={c.key} className="px-3 py-2 sm:px-4 sm:py-3 text-ink-soft max-w-60 truncate">
                          {formatValue(s.customFields?.[c.key])}
                        </TableCell>
                      ))}
                      <TableCell className="px-3 py-2 sm:px-4 sm:py-3 text-ink-soft hidden lg:table-cell">
                        {new Date(s.createdAt).toLocaleDateString()}
                      </TableCell>
                    </MotionTr>
                  );
                })}
               </MotionTBody>
             </Table>
           </div>
        )}
      </Card>

      {hasMore && (
        <div className="flex justify-center">
          <Button
            variant="secondary"
            onClick={() => void fetchNextPage()}
            loading={isFetchingNextPage}
            disabled={isLoading}
            className="gap-1"
          >
            {isFetchingNextPage ? "Loading…" : <>Load more <ChevronDown size={16} /></>}
          </Button>
        </div>
      )}

      {showAddDialog && (
        <AddSubscriberDialog workspaceId={workspaceId} onClose={() => setShowAddDialog(false)} />
      )}
      {showImportDialog && (
        <ImportSubscribersDialog workspaceId={workspaceId} onClose={() => setShowImportDialog(false)} />
      )}
    </div>
  );
}

"use client";

import { AnimatePresence, motion } from "framer-motion";
import { Plus, X, Lock, UserPlus, Users, Check } from "lucide-react";
import { useGroups } from "@/lib/queries/groups";
import { useFields } from "@/lib/queries/fields";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { Skeleton } from "@/components/ui/skeleton";

export type FieldFilter = {
  fieldKey: string;
  operator: "equals" | "not_equals" | "contains" | "gt" | "lt" | "is_set" | "is_not_set";
  value?: unknown;
};

export type AudienceValue = {
  groupIds?: string[];
  fieldFilters?: FieldFilter[];
  subscriberIds?: string[];
  joinedAfter?: string;
};

const operatorLabels: Record<FieldFilter["operator"], string> = {
  equals: "is",
  not_equals: "is not",
  contains: "contains",
  gt: "is greater than",
  lt: "is less than",
  is_set: "is set",
  is_not_set: "is not set",
};

export function AudienceFilter({
  workspaceId,
  value,
  onChange,
}: {
  workspaceId: string;
  value: AudienceValue;
  onChange: (next: AudienceValue) => void;
}) {
  const { data: groups, isLoading: groupsLoading } = useGroups(workspaceId);
  const { data: fields } = useFields(workspaceId);

  const groupIds = value.groupIds ?? [];
  const fieldFilters = value.fieldFilters ?? [];

  function toggleGroup(groupId: string) {
    const next = groupIds.includes(groupId)
      ? groupIds.filter((id) => id !== groupId)
      : [...groupIds, groupId];
    onChange({ ...value, groupIds: next });
  }

  function updateFilter(index: number, patch: Partial<FieldFilter>) {
    const next = fieldFilters.map((f, i) => (i === index ? { ...f, ...patch } : f));
    onChange({ ...value, fieldFilters: next });
  }

  function addFilter() {
    if (!fields || fields.length === 0) return;
    onChange({
      ...value,
      fieldFilters: [...fieldFilters, { fieldKey: fields[0].key, operator: "equals", value: "" }],
    });
  }

  function removeFilter(index: number) {
    onChange({ ...value, fieldFilters: fieldFilters.filter((_, i) => i !== index) });
  }

  // A frozen exact recipient list (set by "Resend to non-openers") replaces
  // live targeting entirely — editing group/field filters alongside a fixed
  // list of specific people would be confusing, so show only this banner
  // until it's explicitly cleared.
  if (value.subscriberIds && value.subscriberIds.length > 0) {
    return (
      <div className="flex items-start gap-3 rounded-md border border-line bg-canvas p-3">
        <Lock size={16} className="mt-0.5 shrink-0 text-ink-soft" />
        <div className="flex-1">
          <p className="text-sm font-medium text-ink">
            Exact list of {value.subscriberIds.length} subscriber{value.subscriberIds.length !== 1 ? "s" : ""}
          </p>
          <p className="mt-0.5 text-xs text-ink-soft">
            Snapshotted when this resend was created — it won&apos;t change even if subscribers&apos; group or field
            values change before this sends.
          </p>
        </div>
        <Button
          type="button"
          variant="ghost"
          className="!px-2 !py-1 text-xs"
          onClick={() => onChange({ ...value, subscriberIds: undefined, joinedAfter: undefined })}
        >
          Use group/field targeting instead
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {value.joinedAfter && (
        <div className="flex items-start gap-3 rounded-md border border-line bg-canvas p-3">
          <UserPlus size={16} className="mt-0.5 shrink-0 text-ink-soft" />
          <div className="flex-1">
            <p className="text-sm font-medium text-ink">
              Only subscribers who joined after {new Date(value.joinedAfter).toLocaleString()}
            </p>
            <p className="mt-0.5 text-xs text-ink-soft">
              Set by &quot;Resend to new subscribers&quot; — combined with any group/field targeting below.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onChange({ ...value, joinedAfter: undefined })}
            className="shrink-0 rounded p-1 text-ink-soft hover:bg-surface"
            title="Remove this restriction"
          >
            <X size={14} />
          </button>
        </div>
      )}
      <div>
        <p className="mb-2 text-sm font-medium text-ink">Send to</p>
        <div className="flex flex-wrap gap-2">
          <AudiencePill
            selected={groupIds.length === 0}
            onClick={() => onChange({ ...value, groupIds: [] })}
            icon={<Users size={13} />}
          >
            All subscribers
          </AudiencePill>
          {groupsLoading && (
            <>
              <Skeleton className="h-7 w-20 rounded-full" />
              <Skeleton className="h-7 w-24 rounded-full" />
            </>
          )}
          {groups?.map((g) => (
            <AudiencePill key={g.id} selected={groupIds.includes(g.id)} onClick={() => toggleGroup(g.id)}>
              {g.name}
            </AudiencePill>
          ))}
        </div>
        <p className="mt-1.5 text-xs text-ink-soft">
          {groupIds.length === 0
            ? groups && groups.length === 0
              ? "Everyone who is subscribed. Create groups to send to just part of your list."
              : "Everyone who is subscribed. Pick one or more groups to narrow it down."
            : "Anyone in at least one selected group."}
        </p>
      </div>

      {fields && fields.length > 0 && (
        <div>
          <div className="mb-2 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <p className="text-sm font-medium text-ink">Match by field</p>
            <Button type="button" variant="ghost" onClick={addFilter} className="!px-2 !py-1 text-xs w-full sm:w-auto">
              <Plus size={13} /> Add condition
            </Button>
          </div>
          {fieldFilters.length === 0 ? (
            <p className="text-sm text-ink-soft">No field conditions — every group member qualifies.</p>
          ) : (
            <div className="space-y-2">
              {fieldFilters.map((filter, index) => (
                <motion.div
                  key={index}
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: "auto" }}
                  transition={{ duration: 0.18, ease: "easeOut" }}
                  className="flex flex-col gap-2 sm:flex-row sm:items-center"
                >
                  <select
                    value={filter.fieldKey}
                    onChange={(e) => updateFilter(index, { fieldKey: e.target.value })}
                    className="w-full sm:w-auto rounded-md border border-line bg-surface px-2 py-1.5 text-sm text-ink"
                  >
                    {fields.map((f) => (
                      <option key={f.key} value={f.key}>
                        {f.label}
                      </option>
                    ))}
                  </select>
                  <NativeSelect
                    value={filter.operator}
                    onChange={(e) =>
                      updateFilter(index, { operator: e.target.value as FieldFilter["operator"] })
                    }
                    className="w-full sm:w-auto rounded-md border border-line bg-surface px-2 py-1.5 text-sm text-ink"
                  >
                    {Object.entries(operatorLabels).map(([op, label]) => (
                      <option key={op} value={op}>
                        {label}
                      </option>
                    ))}
                  </NativeSelect>
                  {filter.operator !== "is_set" && filter.operator !== "is_not_set" && (
                    <Input
                      value={String(filter.value ?? "")}
                      onChange={(e) => updateFilter(index, { value: e.target.value })}
                      className="!py-1.5 w-full sm:w-auto"
                      placeholder="Value"
                    />
                  )}
                  <button
                    type="button"
                    onClick={() => removeFilter(index)}
                    className="rounded-md p-1.5 text-ink-soft hover:bg-red-soft hover:text-red w-full sm:w-auto"
                  >
                    <X size={14} />
                  </button>
                </motion.div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function AudiencePill({
  selected,
  onClick,
  icon,
  children,
}: {
  selected: boolean;
  onClick: () => void;
  icon?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <motion.button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      whileTap={{ scale: 0.96 }}
      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
        selected
          ? "border-teal bg-teal-soft text-teal-dark"
          : "border-line bg-surface text-ink-soft hover:bg-canvas"
      }`}
    >
      <AnimatePresence initial={false} mode="popLayout">
        {selected ? (
          <motion.span
            key="check"
            initial={{ scale: 0, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0, opacity: 0 }}
            transition={{ duration: 0.12 }}
            className="flex"
          >
            <Check size={13} />
          </motion.span>
        ) : icon ? (
          <span key="icon" className="flex">
            {icon}
          </span>
        ) : null}
      </AnimatePresence>
      {children}
    </motion.button>
  );
}

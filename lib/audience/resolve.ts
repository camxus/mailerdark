import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import type { FieldFilter } from "@/lib/validation/subscriber.schema";

export type Audience = {
  groupIds?: string[];
  fieldFilters?: FieldFilter[];
  subscriberIds?: string[];
  joinedAfter?: string;
};

/**
 * Campaign.audience is a free-form JSON column. Older rows (or rows written by
 * other clients) can hold `null`, an array, or a partially-filled object, and
 * reading `.groupIds` off `null` would crash every send/preview. Always run
 * stored values through this before using them.
 *
 * An empty audience ({}) means "every subscribed contact" — that's the default.
 */
export function normalizeAudience(raw: unknown): Audience {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const value = raw as Record<string, unknown>;
  const audience: Audience = {};

  if (Array.isArray(value.groupIds)) {
    audience.groupIds = value.groupIds.filter((id): id is string => typeof id === "string");
  }
  if (Array.isArray(value.fieldFilters)) {
    audience.fieldFilters = value.fieldFilters.filter(
      (f): f is FieldFilter => Boolean(f) && typeof f === "object" && typeof (f as FieldFilter).fieldKey === "string"
    );
  }
  if (Array.isArray(value.subscriberIds)) {
    audience.subscriberIds = value.subscriberIds.filter((id): id is string => typeof id === "string");
  }
  if (typeof value.joinedAfter === "string" && value.joinedAfter) {
    audience.joinedAfter = value.joinedAfter;
  }
  return audience;
}

/** True when the audience has no narrowing at all, i.e. "all subscribers". */
export function isEveryone(audience: Audience): boolean {
  return (
    !audience.groupIds?.length &&
    !audience.fieldFilters?.length &&
    !audience.subscriberIds?.length &&
    !audience.joinedAfter
  );
}

function buildWhere(
  workspaceId: string,
  audience: Audience,
  excludeSubscriberIds?: string[]
): Prisma.SubscriberWhereInput {
  return {
    workspaceId,
    status: "SUBSCRIBED",
    ...(excludeSubscriberIds && excludeSubscriberIds.length > 0
      ? { AND: [{ id: { notIn: excludeSubscriberIds } }] }
      : {}),
    ...(audience.subscriberIds && audience.subscriberIds.length > 0
      ? { id: { in: audience.subscriberIds } }
      : {}),
    ...(audience.joinedAfter ? { createdAt: { gt: new Date(audience.joinedAfter) } } : {}),
    ...(audience.groupIds && audience.groupIds.length > 0
      ? { groups: { some: { groupId: { in: audience.groupIds } } } }
      : {}),
  };
}

/**
 * Group membership is OR'd ("send to any of these groups"); field filters
 * are AND'd with that and with each other. `subscriberIds` (a frozen exact
 * list, used by "resend to non-openers") and `joinedAfter` (used by "resend
 * to new subscribers") further AND the result down when present. Only
 * SUBSCRIBED subscribers are ever included — callers don't need to filter
 * status themselves. With no restrictions at all the audience is every
 * subscribed contact.
 *
 * Field filtering happens in application code rather than as a Postgres
 * JSONB query: customFields is a loosely-typed JSON blob, and at the scale
 * this scaffold targets, fetching the (already group-filtered) candidate
 * set and filtering in memory is simpler and plenty fast. Revisit with a
 * JSONB GIN index + raw SQL if a workspace's subscriber count grows large.
 */
export async function resolveAudience(workspaceId: string, rawAudience: Audience | unknown) {
  const audience = normalizeAudience(rawAudience);

  const subscribers = await db.subscriber.findMany({
    where: buildWhere(workspaceId, audience),
    orderBy: { createdAt: "asc" },
  });

  if (!audience.fieldFilters || audience.fieldFilters.length === 0) {
    return subscribers;
  }

  return subscribers.filter((s) =>
    audience.fieldFilters!.every((filter) =>
      matchesFilter((s.customFields ?? {}) as Record<string, unknown>, filter)
    )
  );
}

export type AudiencePreview = {
  /** Subscribed contacts this audience resolves to right now. */
  count: number;
  /** All subscribed contacts in the workspace (what "everyone" would be). */
  subscribedTotal: number;
  /** All contacts regardless of status. */
  totalContacts: number;
  /** True when the audience is the default "all subscribers". */
  everyone: boolean;
  sample: { id: string; email: string }[];
};

/**
 * Cheap summary of who an audience resolves to, for the editor and the send
 * dialog. Without field filters this is pure COUNT + LIMIT queries; with field
 * filters it has to evaluate them in memory (see resolveAudience).
 */
export async function previewAudience(
  workspaceId: string,
  rawAudience: Audience | unknown,
  sampleSize = 10,
  /** Leave these subscribers out (e.g. ones a campaign already reached). */
  excludeSubscriberIds?: string[]
): Promise<AudiencePreview> {
  const audience = normalizeAudience(rawAudience);

  const [subscribedTotal, totalContacts] = await Promise.all([
    db.subscriber.count({ where: { workspaceId, status: "SUBSCRIBED" } }),
    db.subscriber.count({ where: { workspaceId } }),
  ]);

  const everyone = isEveryone(audience);

  if (!audience.fieldFilters || audience.fieldFilters.length === 0) {
    const where = buildWhere(workspaceId, audience, excludeSubscriberIds);
    const [count, sample] = await Promise.all([
      db.subscriber.count({ where }),
      db.subscriber.findMany({
        where,
        orderBy: { createdAt: "asc" },
        take: sampleSize,
        select: { id: true, email: true },
      }),
    ]);
    return { count, subscribedTotal, totalContacts, everyone, sample };
  }

  const candidates = await db.subscriber.findMany({
    where: buildWhere(workspaceId, audience, excludeSubscriberIds),
    orderBy: { createdAt: "asc" },
    select: { id: true, email: true, customFields: true },
  });
  const matched = candidates.filter((s) =>
    audience.fieldFilters!.every((filter) =>
      matchesFilter((s.customFields ?? {}) as Record<string, unknown>, filter)
    )
  );

  return {
    count: matched.length,
    subscribedTotal,
    totalContacts,
    everyone,
    sample: matched.slice(0, sampleSize).map((s) => ({ id: s.id, email: s.email })),
  };
}

function matchesFilter(fields: Record<string, unknown>, filter: FieldFilter): boolean {
  const value = fields?.[filter.fieldKey];

  switch (filter.operator) {
    case "is_set":
      return value !== undefined && value !== null && value !== "";
    case "is_not_set":
      return value === undefined || value === null || value === "";
    case "equals":
      return String(value ?? "") === String(filter.value ?? "");
    case "not_equals":
      return String(value ?? "") !== String(filter.value ?? "");
    case "contains":
      return String(value ?? "")
        .toLowerCase()
        .includes(String(filter.value ?? "").toLowerCase());
    case "gt":
      return Number(value) > Number(filter.value);
    case "lt":
      return Number(value) < Number(filter.value);
    default:
      return true;
  }
}

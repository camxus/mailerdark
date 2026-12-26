import { Prisma, type PrismaClient } from "@prisma/client";

/**
 * Subscriber ids ordered by a custom field. Prisma can't order by a key inside
 * a JSON column, so this is raw SQL. Its filters must match the list route's.
 * Empty values sort last in both directions.
 */
export async function subscriberIdsSortedByField(
  db: PrismaClient,
  options: {
    workspaceId: string;
    fieldKey: string;
    order: "asc" | "desc";
    status?: string;
    groupId?: string;
    search?: string;
    offset: number;
    take: number;
  }
): Promise<string[]> {
  const { workspaceId, fieldKey, order, status, groupId, search, offset, take } = options;

  const field = await db.field.findUnique({ where: { workspaceId_key: { workspaceId, key: fieldKey } } });
  const text = Prisma.sql`NULLIF(s.custom_fields ->> ${fieldKey}, '')`;
  // Numbers must compare as numbers (10 after 9); anything non-numeric counts as empty.
  const value =
    field?.type === "NUMBER"
      ? Prisma.sql`CASE WHEN ${text} ~ '^ *-?[0-9]+([.][0-9]+)? *$' THEN (${text})::numeric END`
      : Prisma.sql`lower(${text})`;

  const filters = [Prisma.sql`s.workspace_id = ${workspaceId}`];
  if (status) filters.push(Prisma.sql`s.status::text = ${status}`);
  if (groupId) {
    filters.push(
      Prisma.sql`EXISTS (SELECT 1 FROM subscriber_groups g WHERE g.subscriber_id = s.id AND g.group_id = ${groupId})`
    );
  }
  if (search) {
    // Escape LIKE wildcards so "_" and "%" are matched literally, as Prisma's `contains` does.
    const pattern = `%${search.replace(/[\\%_]/g, "\\$&")}%`;
    filters.push(Prisma.sql`s.email ILIKE ${pattern}`);
  }

  const direction = Prisma.raw(order === "asc" ? "ASC" : "DESC");
  const rows = await db.$queryRaw<{ id: string }[]>(Prisma.sql`
    SELECT s.id FROM subscribers s
    WHERE ${Prisma.join(filters, " AND ")}
    ORDER BY ${value} ${direction} NULLS LAST, s.id ${direction}
    LIMIT ${take} OFFSET ${offset}
  `);
  return rows.map((row) => row.id);
}

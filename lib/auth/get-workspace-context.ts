import { cache } from "react";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { ensureUserRecord } from "@/lib/auth/ensure-user";

/**
 * For use in Server Components/layouts under app/w/[workspaceId]. Redirects
 * to sign-in or back to the workspace root if the viewer isn't a member —
 * this is the page-render counterpart to requireWorkspaceAccess, which
 * guards the API routes.
 *
 * Runs on every page navigation, so it's kept to one auth call and one query
 * (it used to be an auth call, a user upsert *write*, and two sequential
 * reads), and is wrapped in cache() so the layout and a page can both call it
 * within a request without repeating the work.
 */
export const getWorkspaceContext = cache(async (workspaceId: string) => {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) redirect("/sign-in");

  // One query for all of the user's workspaces; the current membership is among them.
  const allMemberships = await db.workspaceMember.findMany({
    where: { userId: data.user.id },
    include: { workspace: true },
    orderBy: { createdAt: "asc" },
  });

  const membership = allMemberships.find((m) => m.workspaceId === workspaceId);

  if (!membership) {
    // First sign-in before the DB trigger ran: make sure the user row exists,
    // but only on this rare path instead of on every page load.
    await ensureUserRecord(data.user);
    redirect("/");
  }

  return {
    user: { id: data.user.id, email: data.user.email ?? "" },
    workspace: membership.workspace,
    role: membership.role,
    workspaces: allMemberships.map((m) => ({
      id: m.workspace.id,
      name: m.workspace.name,
      slug: m.workspace.slug,
    })),
  };
});

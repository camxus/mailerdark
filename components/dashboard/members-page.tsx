"use client";

import { useState } from "react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { MotionList, MotionLi } from "@/components/ui/motion";
import { TableSkeleton } from "@/components/ui/skeleton";
import { Input, FieldError } from "@/components/ui/input";
import { useMembers, useAddMember } from "@/lib/queries/members";

export function MembersPage({ workspaceId }: { workspaceId: string }) {
  const { data: members, isLoading } = useMembers(workspaceId);
  const addMember = useAddMember(workspaceId);
  const [email, setEmail] = useState("");

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    await addMember.mutateAsync({ email, role: "MEMBER" });
    setEmail("");
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-ink">Members</h1>
        <p className="mt-1 text-sm text-ink-soft">People with access to this workspace.</p>
      </div>

      <Card>
        {isLoading ? (
          <TableSkeleton />
        ) : (
          <MotionList className="divide-y divide-line">
            {members?.map((m) => (
              <MotionLi key={m.userId} className="flex flex-col sm:flex-row sm:items-center justify-between px-3 py-3 sm:px-4 sm:py-3 gap-2">
                <span className="text-sm text-ink truncate">{m.email}</span>
                <Badge tone={m.role === "OWNER" ? "teal" : "neutral"}>{m.role.toLowerCase()}</Badge>
              </MotionLi>
            ))}
          </MotionList>
        )}
      </Card>

      <Card className="p-4">
        <h2 className="mb-1 text-sm font-semibold text-ink">Add a member</h2>
        <p className="mb-3 text-sm text-ink-soft">
          They need a Mailerdark account already — invite-by-email for new accounts arrives once
          outbound sending is wired up.
        </p>
        <form onSubmit={handleSubmit} className="flex flex-col sm:flex-row items-start gap-2">
          <div className="w-full sm:flex-1">
            <Input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="teammate@example.com"
              className="w-full"
            />
            <FieldError>{addMember.error?.message}</FieldError>
          </div>
          <Button type="submit" loading={addMember.isPending} className="w-full sm:w-auto">
            {addMember.isPending ? "Adding…" : "Add"}
          </Button>
        </form>
      </Card>
    </div>
  );
}

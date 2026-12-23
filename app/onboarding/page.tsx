"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useCreateWorkspace } from "@/lib/queries/workspaces";
import { Button } from "@/components/ui/button";
import { Input, Label, FieldError } from "@/components/ui/input";
import { AuthShell } from "@/components/auth-shell";

function slugify(value: string) {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-");
}

export default function OnboardingPage() {
  const router = useRouter();
  const createWorkspace = useCreateWorkspace();

  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [slugTouched, setSlugTouched] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();

    if (!name.trim() || !slug.trim()) return;

    try {
      const workspace = await createWorkspace.mutateAsync({
        name: name.trim(),
        slug: slug.replace(/^-+|-+$/g, ""),
      });

      router.push(`/w/${workspace.id}`);
    } catch {
      // Error is displayed through FieldError.
    }
  }

  return (
    <AuthShell title="Create your workspace">
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <Label htmlFor="name">Workspace name</Label>

          <Input
            id="name"
            value={name}
            onChange={(e) => {
              setName(e.target.value);

              if (!slugTouched) {
                setSlug(slugify(e.target.value));
              }
            }}
            placeholder="Acme Inc."
            required
          />
        </div>

        <div>
          <Label htmlFor="slug">Workspace URL</Label>

          <div className="flex flex-col gap-1.5 sm:flex-row sm:items-center text-sm text-ink-soft">
            <span>mailerdark.app/w/</span>

            <Input
              id="slug"
              value={slug}
              onChange={(e) => {
                setSlugTouched(true);
                setSlug(slugify(e.target.value));
              }}
              required
              className="w-full sm:flex-1"
            />
          </div>
        </div>

        <FieldError>
          {createWorkspace.error?.message}
        </FieldError>

        <Button
          type="submit"
          loading={createWorkspace.isPending}
          disabled={
            !name.trim() ||
            !slug.trim() ||
            createWorkspace.isPending
          }
          className="w-full"
        >
          {createWorkspace.isPending
            ? "Creating…"
            : "Create workspace"}
        </Button>
      </form>
    </AuthShell>
  );
}
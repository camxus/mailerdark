"use client";

import { useState } from "react";
import { Pencil, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Modal } from "@/components/ui/modal";
import { Input, Label, FieldError } from "@/components/ui/input";
import {
  useSaveResendAccount, useDeleteResendAccount, type ResendAccount,
} from "@/lib/queries/resend-accounts";

export function ResendAccountsCard({ workspaceId, accounts }: { workspaceId: string; accounts: ResendAccount[] }) {
  // "new" opens the add dialog; an account opens it for editing.
  const [editing, setEditing] = useState<ResendAccount | "new" | null>(null);
  const deleteAccount = useDeleteResendAccount(workspaceId);

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-ink">Other Resend accounts</h2>
          <p className="mt-0.5 text-sm text-ink-soft">
            Add an account to send some domains through it instead of your default one.
          </p>
        </div>
        <Button variant="secondary" onClick={() => setEditing("new")}>Add account</Button>
      </div>

      {accounts.length > 0 && (
        <Card>
          <ul className="divide-y divide-line">
            {accounts.map((a) => (
              <li key={a.id} className="flex items-center justify-between gap-3 px-4 py-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-ink">{a.name}</p>
                  <p className="mt-0.5 text-xs text-ink-soft">
                    Key {a.apiKeyMasked}, {a.domainCount} {a.domainCount === 1 ? "domain" : "domains"}
                    {!a.webhookSecretSet && ", bounce tracking not set up"}
                  </p>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    onClick={() => setEditing(a)}
                    className="rounded-md p-1.5 text-ink-soft hover:bg-canvas hover:text-ink"
                    aria-label={`Edit ${a.name}`}
                  >
                    <Pencil size={15} />
                  </button>
                  <button
                    onClick={() => {
                      if (confirm(`Remove the Resend account "${a.name}"?`)) deleteAccount.mutate(a.id);
                    }}
                    className="rounded-md p-1.5 text-ink-soft hover:bg-red-soft hover:text-red"
                    aria-label={`Remove ${a.name}`}
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </Card>
      )}
      <FieldError>{deleteAccount.error?.message}</FieldError>

      {editing && (
        <AccountDialog
          workspaceId={workspaceId}
          account={editing === "new" ? undefined : editing}
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  );
}

function AccountDialog({
  workspaceId,
  account,
  onClose,
}: {
  workspaceId: string;
  account?: ResendAccount;
  onClose: () => void;
}) {
  const [name, setName] = useState("");
  const [apiKey, setApiKey] = useState("");
  const [webhookSecret, setWebhookSecret] = useState("");
  const save = useSaveResendAccount(workspaceId);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const input = account
      ? { id: account.id, apiKey: apiKey || undefined, webhookSecret: webhookSecret || undefined }
      : { name, apiKey };
    save.mutate(input, { onSuccess: onClose });
  }

  return (
    <Modal title={account ? `Edit ${account.name}` : "Add a Resend account"} onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-4">
        {!account && (
          <div>
            <Label htmlFor="accountName">Name</Label>
            <Input id="accountName" required value={name} onChange={(e) => setName(e.target.value)} placeholder="Client account" />
          </div>
        )}
        <div>
          <Label htmlFor="accountKey">API key</Label>
          <Input
            id="accountKey"
            type="password"
            autoComplete="off"
            required={!account}
            value={apiKey}
            onChange={(e) => setApiKey(e.target.value)}
            placeholder={account ? "Leave blank to keep the current key" : "re_..."}
          />
          <p className="mt-1 text-xs text-ink-soft">The key needs Full access so domains can be managed.</p>
        </div>
        {account && (
          <div>
            <Label htmlFor="webhookSecret">Webhook signing secret</Label>
            <Input
              id="webhookSecret"
              type="password"
              autoComplete="off"
              value={webhookSecret}
              onChange={(e) => setWebhookSecret(e.target.value)}
              placeholder={account.webhookSecretSet ? "Saved. Enter a new one to replace it" : "whsec_..."}
            />
            <p className="mt-1 text-xs text-ink-soft">
              To track bounces and complaints, add a webhook in this Resend account for email.bounced and
              email.complained, then paste its signing secret here. Webhook URL:
            </p>
            <code className="mt-1 block break-all font-mono text-xs text-ink">
              {`${window.location.origin}/api/webhooks/email-provider?account=${account.id}`}
            </code>
          </div>
        )}
        <FieldError>{save.error?.message}</FieldError>
        <div className="flex justify-end gap-2 pt-1">
          <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit" disabled={save.isPending}>
            {save.isPending ? "Checking…" : account ? "Save changes" : "Add account"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

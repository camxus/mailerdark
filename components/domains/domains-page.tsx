"use client";

import { useState } from "react";
import { Plus, Trash2, RefreshCw, Copy, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { TableSkeleton } from "@/components/ui/skeleton";
import { Card, EmptyState } from "@/components/ui/card";
import { Modal } from "@/components/ui/modal";
import { Input, Label, FieldError } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  useDomains, useAddDomain, useVerifyDomain, useDeleteDomain, useMoveDomain,
  type SendingDomain, type DnsStatus, type DnsRecord,
} from "@/lib/queries/domains";
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "@/components/ui/select";
import { useResendAccounts, type ResendAccount } from "@/lib/queries/resend-accounts";
import { ResendAccountsCard } from "@/components/domains/resend-accounts-card";

const statusTone: Record<DnsStatus, "amber" | "green" | "red"> = {
  PENDING: "amber",
  VALID: "green",
  INVALID: "red",
};

export function DomainsPage({ workspaceId }: { workspaceId: string }) {
  const { data: domains, isLoading, error } = useDomains(workspaceId);
  const deleteDomain = useDeleteDomain(workspaceId);
  const { data: resend } = useResendAccounts(workspaceId);
  const accounts = resend?.accounts ?? [];
  const [showAdd, setShowAdd] = useState(false);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold text-ink">Sending domains</h1>
          <p className="mt-1 text-sm text-ink-soft">
            Verify SPF, DKIM, and DMARC so your campaigns land in the inbox, not spam.
          </p>
        </div>
        <Button onClick={() => setShowAdd(true)}>
          <Plus size={16} /> Add domain
        </Button>
      </div>

      <Card>
        {isLoading ? (
          <TableSkeleton />
        ) : error ? (
          <p role="alert" className="p-6 text-sm text-red">{error.message}</p>
        ) : !domains || domains.length === 0 ? (
          <EmptyState
            title="No sending domains yet"
            description="Add the domain you'll send campaigns from to set up SPF, DKIM, and DMARC."
            action={<Button onClick={() => setShowAdd(true)}>Add domain</Button>}
          />
        ) : (
          <ul className="divide-y divide-line">
            {domains.map((d) => (
              <DomainRow
                key={d.id}
                workspaceId={workspaceId}
                domain={d}
                accounts={accounts}
                expanded={expandedId === d.id}
                onToggleExpand={() => setExpandedId(expandedId === d.id ? null : d.id)}
                onDelete={() => {
                  if (confirm(`Remove ${d.domain}? Campaigns can no longer send from this domain.`)) {
                    deleteDomain.mutate(d.id);
                  }
                }}
              />
            ))}
          </ul>
        )}
      </Card>

      {resend?.enabled && <ResendAccountsCard workspaceId={workspaceId} accounts={accounts} />}

      {showAdd && (
        <AddDomainDialog
          workspaceId={workspaceId}
          accounts={accounts}
          allowApiKey={resend?.enabled !== false}
          onClose={() => setShowAdd(false)}
        />
      )}
    </div>
  );
}

function DomainRow({
  workspaceId,
  domain,
  accounts,
  expanded,
  onToggleExpand,
  onDelete,
}: {
  workspaceId: string;
  domain: SendingDomain;
  accounts: ResendAccount[];
  expanded: boolean;
  onToggleExpand: () => void;
  onDelete: () => void;
}) {
  const verifyDomain = useVerifyDomain(workspaceId);
  const moveDomain = useMoveDomain(workspaceId);

  function move(resendAccountId: string | null) {
    const target = accounts.find((a) => a.id === resendAccountId)?.name ?? "your main account";
    const warning = `Move ${domain.domain} to ${target}? It may stop sending until you publish its new DNS records.`;
    if (confirm(warning)) moveDomain.mutate({ id: domain.id, resendAccountId });
  }

  return (
    <li>
      <div className="flex items-center justify-between px-4 py-3">
        <button onClick={onToggleExpand} className="flex-1 text-left">
          <p className="text-sm font-medium text-ink">{domain.domain}</p>
          <div className="mt-1 flex gap-1.5">
            <Badge tone={statusTone[domain.spfStatus]}>SPF {domain.spfStatus.toLowerCase()}</Badge>
            <Badge tone={statusTone[domain.dkimStatus]}>DKIM {domain.dkimStatus.toLowerCase()}</Badge>
            <Badge tone={statusTone[domain.dmarcStatus]}>DMARC {domain.dmarcStatus.toLowerCase()}</Badge>
          </div>
        </button>
        <div className="flex items-center gap-1">
          {accounts.length > 0 && (
            <AccountSelect
              aria-label={`Resend account for ${domain.domain}`}
              className="mr-1 w-40"
              accounts={accounts}
              value={domain.resendAccountId}
              onChange={move}
              disabled={moveDomain.isPending}
            />
          )}
          <button
            onClick={() => verifyDomain.mutate(domain.id)}
            disabled={verifyDomain.isPending}
            className="rounded-md p-1.5 text-ink-soft hover:bg-canvas hover:text-ink"
            title="Re-check DNS"
          >
            <RefreshCw size={15} className={verifyDomain.isPending ? "animate-spin" : ""} />
          </button>
          <button onClick={onDelete} className="rounded-md p-1.5 text-ink-soft hover:bg-red-soft hover:text-red">
            <Trash2 size={15} />
          </button>
        </div>
      </div>

      {moveDomain.error && (
        <p className="px-4 pb-2 text-xs text-red">{moveDomain.error.message}</p>
      )}

      {verifyDomain.error && (
        <p className="px-4 pb-2 text-xs text-red">{verifyDomain.error.message}</p>
      )}

      {expanded && domain.dnsRecords && (
        <div className="border-t border-line bg-canvas px-4 py-3">
          <p className="mb-2 text-xs text-ink-soft">
            Add these records at your DNS provider, then click the refresh icon above to re-check.
          </p>
          <div className="space-y-2">
            {domain.dnsRecords.map((record, i) => (
              <DnsRecordRow key={i} record={record} />
            ))}
          </div>
        </div>
      )}
    </li>
  );
}

function DnsRecordRow({ record }: { record: DnsRecord }) {
  const [copiedKey, setCopiedKey] = useState(false);
  const [copiedValue, setCopiedValue] = useState(false);

  async function copyKey() {
    await navigator.clipboard.writeText(record.name);
    setCopiedKey(true);
    setTimeout(() => setCopiedKey(false), 1500);
  }

  async function copyValue() {
    await navigator.clipboard.writeText(record.value);
    setCopiedValue(true);
    setTimeout(() => setCopiedValue(false), 1500);
  }

  return (
    <div className="flex flex-col sm:flex-row sm:items-center gap-2 rounded-md border border-line bg-surface px-2.5 py-2 text-xs">
      <span className="font-mono font-semibold text-ink-soft w-12 shrink-0">{record.type}</span>
      <div className="flex-1 min-w-0 flex flex-wrap items-center gap-x-2 gap-y-1">
        <code className="font-mono text-ink break-all">{record.name}</code>
        <span className="text-ink-soft">:</span>
        <code className="font-mono text-ink-soft break-all flex-1">{record.value}</code>
      </div>
      <div className="flex items-center gap-1 shrink-0">
        <button onClick={copyKey} className="rounded p-1 text-ink-soft hover:bg-canvas" title="Copy key">
          {copiedKey ? <Check size={13} className="text-green" /> : <Copy size={13} />}
        </button>
        <button onClick={copyValue} className="rounded p-1 text-ink-soft hover:bg-canvas" title="Copy value">
          {copiedValue ? <Check size={13} className="text-green" /> : <Copy size={13} />}
        </button>
      </div>
    </div>
  );
}

function AccountSelect({
  accounts,
  value,
  onChange,
  disabled,
  className,
  ...props
}: {
  accounts: ResendAccount[];
  value: string | null;
  onChange: (resendAccountId: string | null) => void;
  disabled?: boolean;
  className?: string;
  id?: string;
  "aria-label"?: string;
}) {
  return (
    <Select value={value ?? "default"} onValueChange={(v) => onChange(v === "default" ? null : v)} disabled={disabled}>
      <SelectTrigger className={className} {...props}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="default">Main account</SelectItem>
        {accounts.map((a) => (
          <SelectItem key={a.id} value={a.id}>{a.name}</SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

function AddDomainDialog({
  workspaceId,
  accounts,
  allowApiKey,
  onClose,
}: {
  workspaceId: string;
  accounts: ResendAccount[];
  allowApiKey: boolean;
  onClose: () => void;
}) {
  const [domain, setDomain] = useState("");
  const [resendAccountId, setResendAccountId] = useState<string | null>(null);
  const [apiKey, setApiKey] = useState("");
  const addDomain = useAddDomain(workspaceId);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    addDomain.mutate(
      { domain, resendAccountId, resendApiKey: apiKey.trim() || undefined },
      { onSuccess: onClose }
    );
  }

  return (
    <Modal title="Add a sending domain" onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <Label htmlFor="domain">Domain</Label>
          <Input
            id="domain"
            required
            value={domain}
            onChange={(e) => setDomain(e.target.value)}
            placeholder="mail.yourcompany.com"
          />
          <p className="mt-1 text-xs text-ink-soft">
            A subdomain (like <span className="font-mono">mail.</span> or <span className="font-mono">send.</span>)
            is recommended so this doesn&apos;t affect your main domain&apos;s email.
          </p>
        </div>
        {accounts.length > 0 && (
          <div>
            <Label htmlFor="resendAccount">Resend account</Label>
            <AccountSelect
              id="resendAccount"
              className="w-full"
              accounts={accounts}
              value={resendAccountId}
              onChange={setResendAccountId}
              disabled={Boolean(apiKey.trim())}
            />
          </div>
        )}
        {allowApiKey && (
          <div>
            <Label htmlFor="resendApiKey">
              {accounts.length > 0 ? "Or a new Resend API key (optional)" : "Resend API key (optional)"}
            </Label>
            <Input
              id="resendApiKey"
              type="password"
              autoComplete="off"
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              placeholder="re_..."
            />
            <p className="mt-1 text-xs text-ink-soft">
              Adds the domain to that key&apos;s Resend account. It needs Full access. Leave blank to use
              {accounts.length > 0 ? " the account selected above." : " your main API key."}
            </p>
          </div>
        )}
        <FieldError>{addDomain.error?.message}</FieldError>
        <div className="flex justify-end gap-2 pt-1">
          <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit" loading={addDomain.isPending}>
            {addDomain.isPending ? "Adding…" : "Add domain"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

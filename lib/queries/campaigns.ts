"use client";

import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiFetch } from "@/lib/api-fetch";
import type { Audience } from "@/lib/validation/campaign.schema";
import type { JobStatus } from "@prisma/client";

export type CampaignStatus = "DRAFT" | "SCHEDULED" | "SENDING" | "SENT" | "FAILED" | "PAUSED";

export type CampaignSummary = {
  id: string;
  subject: string;
  status: CampaignStatus;
  scheduledAt: string | null;
  sentAt: string | null;
  createdAt: string;
  jobCount: number;
};

export type Campaign = {
  id: string;
  subject: string;
  fromName: string;
  fromEmail: string;
  replyTo: string | null;
  htmlContent: string;
  status: CampaignStatus;
  audience: Audience;
  scheduledAt: string | null;
  sentAt: string | null;
  createdAt: string;
};

export type CampaignStats = {
  status: CampaignStatus;
  total: number;
  sent: number;
  failed: number;
  queued: number;
  opens: number;
  uniqueOpens: number;
  clicks: number;
  uniqueClicks: number;
  unsubscribes: number;
  openRate: number;
  clickRate: number;
};

export type CampaignRecipient = {
  id: string;
  subscriberId: string;
  email: string;
  status: JobStatus;
  sentAt: string | null;
  error: string | null;
  opens: number;
  clicks: number;
};

export type SendCampaignResult = {
  totalRecipients: number;
  sentCount: number;
  failedCount: number;
  results: { email: string; status: "SENT" | "FAILED"; error?: string; provider?: "resend" | "ses" }[];
  remaining: number;
};

export type AudiencePreview = {
  count: number;
  subscribedTotal: number;
  totalContacts: number;
  everyone: boolean;
  sample: { id: string; email: string }[];
  dailySendLimit: number;
  sentToday: number;
  remainingToday: number | null;
};

const key = {
  list: (workspaceId: string) => ["campaigns", workspaceId],
  detail: (workspaceId: string, id: string) => ["campaign", workspaceId, id],
  stats: (workspaceId: string, id: string) => ["campaign-stats", workspaceId, id],
};

export function useCampaigns(workspaceId: string) {
  return useQuery({
    queryKey: key.list(workspaceId),
    queryFn: () => apiFetch<CampaignSummary[]>(`/api/workspaces/${workspaceId}/campaigns`),
  });
}

export function useCampaign(workspaceId: string, id: string) {
  return useQuery({
    queryKey: key.detail(workspaceId, id),
    queryFn: () => apiFetch<Campaign>(`/api/workspaces/${workspaceId}/campaigns/${id}`),
    enabled: Boolean(id),
  });
}

export function useCampaignStats(workspaceId: string, id: string, options?: { pollMs?: number }) {
  return useQuery({
    queryKey: key.stats(workspaceId, id),
    queryFn: () => apiFetch<CampaignStats>(`/api/workspaces/${workspaceId}/campaigns/${id}/stats`),
    enabled: Boolean(id),
    refetchInterval: options?.pollMs,
  });
}

export function useCreateCampaign(workspaceId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input?: { subject?: string; fromName?: string; fromEmail?: string; htmlContent?: string }) => {
      const payload: Record<string, unknown> = {
        subject: input?.subject ?? "Untitled campaign",
        htmlContent: input?.htmlContent ?? "<p>Write your email here…</p>",
        audience: {},
      };
      if (input?.fromName) payload.fromName = input.fromName;
      if (input?.fromEmail) payload.fromEmail = input.fromEmail;
      return apiFetch<Campaign>(`/api/workspaces/${workspaceId}/campaigns`, {
        method: "POST",
        body: JSON.stringify(payload),
      });
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: key.list(workspaceId) }),
  });
}

export function useUpdateCampaign(workspaceId: string, id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: Partial<Pick<Campaign, "subject" | "fromName" | "fromEmail" | "replyTo" | "htmlContent" | "audience">>) =>
      apiFetch<Campaign>(`/api/workspaces/${workspaceId}/campaigns/${id}`, {
        method: "PATCH",
        body: JSON.stringify(input),
      }),
    onSuccess: (data) => {
      queryClient.setQueryData(key.detail(workspaceId, id), data);
      queryClient.invalidateQueries({ queryKey: key.list(workspaceId) });
    },
  });
}

export function useDeleteCampaign(workspaceId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      apiFetch<{ id: string }>(`/api/workspaces/${workspaceId}/campaigns/${id}`, { method: "DELETE" }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: key.list(workspaceId) }),
  });
}

export function usePreviewCampaign(workspaceId: string, id: string) {
  return useMutation({
    mutationFn: (input?: { subscriberId?: string }) =>
      apiFetch<{ subject: string; html: string; usingSampleData: boolean; previewedAs: string }>(
        `/api/workspaces/${workspaceId}/campaigns/${id}/preview`,
        { method: "POST", body: JSON.stringify(input ?? {}) }
      ),
  });
}

export function useTestSendCampaign(workspaceId: string, id: string) {
  return useMutation({
    mutationFn: (emails: string[]) =>
      apiFetch<{ results: { email: string; ok: boolean; error?: string }[] }>(
        `/api/workspaces/${workspaceId}/campaigns/${id}/test-send`,
        { method: "POST", body: JSON.stringify({ emails }) }
      ),
  });
}

export function useScheduleCampaign(workspaceId: string, id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (scheduledAt: string) =>
      apiFetch<Campaign>(`/api/workspaces/${workspaceId}/campaigns/${id}/schedule`, {
        method: "POST",
        body: JSON.stringify({ scheduledAt }),
      }),
    onSuccess: (data) => {
      queryClient.setQueryData(key.detail(workspaceId, id), data);
      queryClient.invalidateQueries({ queryKey: key.list(workspaceId) });
    },
  });
}

export function useSendCampaignNow(workspaceId: string, id: string) {
  const queryClient = useQueryClient();
  return useMutation<SendCampaignResult, Error, void>({
    mutationFn: () =>
      apiFetch<SendCampaignResult>(
        `/api/workspaces/${workspaceId}/campaigns/${id}/send-now`,
        { method: "POST" }
      ),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: key.detail(workspaceId, id) });
      queryClient.invalidateQueries({ queryKey: key.list(workspaceId) });
      queryClient.invalidateQueries({ queryKey: key.stats(workspaceId, id) });
    },
  });
}

export function usePauseCampaign(workspaceId: string, id: string) {
  const queryClient = useQueryClient();
  return useMutation<Campaign, Error, void>({
    mutationFn: () =>
      apiFetch<Campaign>(`/api/workspaces/${workspaceId}/campaigns/${id}/pause`, { method: "POST" }),
    onSuccess: (data) => {
      queryClient.setQueryData(key.detail(workspaceId, id), data);
      queryClient.invalidateQueries({ queryKey: key.list(workspaceId) });
    },
  });
}

export function useContinueCampaignSending(workspaceId: string, id: string) {
  const queryClient = useQueryClient();
  return useMutation<SendCampaignResult, Error, string[] | undefined>({
    mutationFn: (subscriberIds?: string[]) =>
      apiFetch<SendCampaignResult>(
        `/api/workspaces/${workspaceId}/campaigns/${id}/continue-sending`,
        {
          method: "POST",
          body: JSON.stringify({ subscriberIds }),
        }
      ),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: key.detail(workspaceId, id) });
      queryClient.invalidateQueries({ queryKey: key.list(workspaceId) });
      queryClient.invalidateQueries({ queryKey: key.stats(workspaceId, id) });
    },
  });
}

export function useSendFailedCampaign(workspaceId: string, id: string) {
  const queryClient = useQueryClient();
  return useMutation<SendCampaignResult, Error, void>({
    mutationFn: () =>
      apiFetch<SendCampaignResult>(
        `/api/workspaces/${workspaceId}/campaigns/${id}/send-failed`,
        { method: "POST" }
      ),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: key.detail(workspaceId, id) });
      queryClient.invalidateQueries({ queryKey: key.list(workspaceId) });
      queryClient.invalidateQueries({ queryKey: key.stats(workspaceId, id) });
    },
  });
}

export type ResendMode = "non_openers" | "new_subscribers" | "duplicate" | "failed" | "non_receivers";

export function useResendCampaign(workspaceId: string, id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (mode: ResendMode) =>
      apiFetch<Campaign & { recipientCount: number }>(`/api/workspaces/${workspaceId}/campaigns/${id}/resend`, {
        method: "POST",
        body: JSON.stringify({ mode }),
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: key.list(workspaceId) }),
  });
}

export function useCampaignRecipients(workspaceId: string, id: string) {
  return useQuery({
    queryKey: ["campaign-recipients", workspaceId, id],
    queryFn: () => apiFetch<CampaignRecipient[]>(`/api/workspaces/${workspaceId}/campaigns/${id}/recipients`),
    enabled: Boolean(id),
  });
}

export function useExportCampaign(workspaceId: string, id: string) {
  return useMutation({
    mutationFn: async () => {
      const res = await fetch(`/api/workspaces/${workspaceId}/campaigns/${id}/export`);
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        const message = body?.error?.message ?? "Export failed.";
        throw new Error(message);
      }
      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `campaign-${id}-recipients.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
    },
  });
}

/**
 * Who a campaign will go to. Pass the *draft* audience so the count updates
 * live while the user edits it. Omit `audience` to use the one saved on the
 * server (what the send dialog needs). It resolves server-side, so "all
 * subscribers" (the default, an empty audience) is counted for real.
 */
export function useAudiencePreview(
  workspaceId: string,
  id: string,
  audience: Audience | undefined,
  options?: { limit?: number; enabled?: boolean; excludeSent?: boolean }
) {
  const limit = options?.limit ?? 10;
  const excludeSent = options?.excludeSent ?? false;
  return useQuery({
    queryKey: [
      "campaign-audience",
      workspaceId,
      id,
      limit,
      excludeSent,
      audience === undefined ? "saved" : JSON.stringify(audience),
    ],
    queryFn: () =>
      apiFetch<AudiencePreview>(`/api/workspaces/${workspaceId}/campaigns/${id}/audience`, {
        method: "POST",
        // `audience: undefined` is dropped by JSON.stringify → server uses the saved audience.
        body: JSON.stringify({ audience, limit, excludeSent }),
      }),
    enabled: Boolean(id) && (options?.enabled ?? true),
    staleTime: 0,
    placeholderData: keepPreviousData,
  });
}

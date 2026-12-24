"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiFetch } from "@/lib/api-fetch";

export type DnsStatus = "PENDING" | "VALID" | "INVALID";

export type DnsRecord = {
  record: string;
  name: string;
  value: string;
  type: string;
  ttl: string;
  status: string;
  priority?: number;
};

export type SendingDomain = {
  id: string;
  domain: string;
  resendAccountId: string | null;
  spfStatus: DnsStatus;
  dkimStatus: DnsStatus;
  dmarcStatus: DnsStatus;
  verifiedAt: string | null;
  dnsRecords: DnsRecord[] | null;
  createdAt: string;
};

export function useDomains(workspaceId: string) {
  return useQuery({
    queryKey: ["domains", workspaceId],
    queryFn: () => apiFetch<SendingDomain[]>(`/api/workspaces/${workspaceId}/domains`),
  });
}

export function useAddDomain(workspaceId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { domain: string; resendAccountId: string | null; resendApiKey?: string }) =>
      apiFetch<SendingDomain>(`/api/workspaces/${workspaceId}/domains`, {
        method: "POST",
        body: JSON.stringify(input),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["domains", workspaceId] });
      queryClient.invalidateQueries({ queryKey: ["resend-accounts", workspaceId] });
    },
  });
}

export function useVerifyDomain(workspaceId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      apiFetch<SendingDomain>(`/api/workspaces/${workspaceId}/domains/${id}/verify`, { method: "POST" }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["domains", workspaceId] }),
  });
}

export function useDeleteDomain(workspaceId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      apiFetch<{ id: string }>(`/api/workspaces/${workspaceId}/domains/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["domains", workspaceId] });
      queryClient.invalidateQueries({ queryKey: ["resend-accounts", workspaceId] });
    },
  });
}

export function useMoveDomain(workspaceId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, resendAccountId }: { id: string; resendAccountId: string | null }) =>
      apiFetch<SendingDomain>(`/api/workspaces/${workspaceId}/domains/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ resendAccountId }),
      }),
    // onSettled: a failed move can still have changed the domain's DNS records.
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ["domains", workspaceId] });
      queryClient.invalidateQueries({ queryKey: ["resend-accounts", workspaceId] });
    },
  });
}

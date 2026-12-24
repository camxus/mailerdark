"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiFetch } from "@/lib/api-fetch";

export type ResendAccount = {
  id: string;
  name: string;
  apiKeyMasked: string;
  webhookSecretSet: boolean;
  domainCount: number;
};

export function useResendAccounts(workspaceId: string) {
  return useQuery({
    queryKey: ["resend-accounts", workspaceId],
    queryFn: () =>
      apiFetch<{ enabled: boolean; accounts: ResendAccount[] }>(`/api/workspaces/${workspaceId}/resend-accounts`),
  });
}

/** Creates an account when `id` is omitted, otherwise updates it. */
export function useSaveResendAccount(workspaceId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...input }: { id?: string; name?: string; apiKey?: string; webhookSecret?: string }) =>
      apiFetch<ResendAccount>(`/api/workspaces/${workspaceId}/resend-accounts${id ? `/${id}` : ""}`, {
        method: id ? "PATCH" : "POST",
        body: JSON.stringify(input),
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["resend-accounts", workspaceId] }),
  });
}

export function useDeleteResendAccount(workspaceId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      apiFetch<{ id: string }>(`/api/workspaces/${workspaceId}/resend-accounts/${id}`, { method: "DELETE" }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["resend-accounts", workspaceId] }),
  });
}

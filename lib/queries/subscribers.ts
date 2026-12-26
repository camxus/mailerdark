"use client";

import { keepPreviousData, useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiFetch } from "@/lib/api-fetch";

export type Subscriber = {
  id: string;
  email: string;
  status: "SUBSCRIBED" | "UNSUBSCRIBED" | "BOUNCED" | "CLEANED";
  customFields: Record<string, unknown>;
  createdAt: string;
  groups: { id: string; name: string }[];
};

export type SubscriberDetail = Subscriber & {
  unsubscribedAt: string | null;
  activity: {
    id: string;
    campaign: { id: string; subject: string } | null;
    status: string;
    sentAt: string | null;
    events: { type: string; occurredAt: string }[];
  }[];
};

export type SubscribersPageData = {
  subscribers: Subscriber[];
  nextCursor: string | null;
  stats: {
    total: number;
    byStatus: Record<string, number>;
  };
};

/**
 * Paginated subscriber list. Pages accumulate ("Load more" appends) and are
 * flattened into one `data` object; changing a filter starts over from page 1
 * because the filters are part of the query key (the cursor is not).
 */
export function useSubscribers(
  workspaceId: string,
  filters: { groupId?: string; status?: string; search?: string; sort?: string; order?: "asc" | "desc"; limit?: number }
) {
  const query = useInfiniteQuery({
    queryKey: ["subscribers", workspaceId, filters],
    initialPageParam: undefined as string | undefined,
    // Keep the current rows on screen while re-sorting or filtering.
    placeholderData: keepPreviousData,
    queryFn: ({ pageParam }) => {
      const params = new URLSearchParams();
      if (filters.groupId) params.set("groupId", filters.groupId);
      if (filters.status) params.set("status", filters.status);
      if (filters.search) params.set("search", filters.search);
      if (filters.sort) params.set("sort", filters.sort);
      if (filters.order) params.set("order", filters.order);
      if (pageParam) params.set("cursor", pageParam);
      if (filters.limit) params.set("limit", String(filters.limit));
      return apiFetch<SubscribersPageData>(
        `/api/workspaces/${workspaceId}/subscribers?${params.toString()}`
      );
    },
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
    select: (data): SubscribersPageData => {
      const last = data.pages[data.pages.length - 1];
      return {
        subscribers: data.pages.flatMap((page) => page.subscribers),
        nextCursor: last?.nextCursor ?? null,
        // Counts come from the most recently loaded page, so they're the freshest.
        stats: last?.stats ?? { total: 0, byStatus: {} },
      };
    },
  });
  return query;
}

export function useSubscriber(workspaceId: string, id: string) {
  return useQuery({
    queryKey: ["subscriber", workspaceId, id],
    queryFn: () => apiFetch<SubscriberDetail>(`/api/workspaces/${workspaceId}/subscribers/${id}`),
    enabled: Boolean(id),
  });
}

export function useCreateSubscriber(workspaceId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { email: string; groupIds?: string[]; customFields?: Record<string, unknown> }) =>
      apiFetch<Subscriber>(`/api/workspaces/${workspaceId}/subscribers`, {
        method: "POST",
        body: JSON.stringify(input),
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["subscribers", workspaceId] }),
  });
}

export function useUpdateSubscriber(workspaceId: string, id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: Partial<Pick<Subscriber, "email" | "status" | "customFields">>) =>
      apiFetch<Subscriber>(`/api/workspaces/${workspaceId}/subscribers/${id}`, {
        method: "PATCH",
        body: JSON.stringify(input),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["subscribers", workspaceId] });
      queryClient.invalidateQueries({ queryKey: ["subscriber", workspaceId, id] });
    },
  });
}

export function useDeleteSubscriber(workspaceId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      apiFetch<{ id: string }>(`/api/workspaces/${workspaceId}/subscribers/${id}`, {
        method: "DELETE",
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["subscribers", workspaceId] }),
  });
}

export function useImportSubscribers(workspaceId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { subscribers: Array<{ email: string; status?: "SUBSCRIBED" | "UNSUBSCRIBED" | "BOUNCED" | "CLEANED"; customFields?: Record<string, unknown> }>; groupIds?: string[] }) =>
      apiFetch<{ created: number; skipped: number; total: number }>(
        `/api/workspaces/${workspaceId}/subscribers/import`,
        {
          method: "POST",
          body: JSON.stringify(input),
        }
      ),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["subscribers", workspaceId] }),
  });
}

export function useSetSubscriberGroup(workspaceId: string, subscriberId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ groupId, add }: { groupId: string; add: boolean }) =>
      apiFetch(`/api/workspaces/${workspaceId}/subscribers/${subscriberId}/groups/${groupId}`, {
        method: add ? "POST" : "DELETE",
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["subscriber", workspaceId, subscriberId] });
      queryClient.invalidateQueries({ queryKey: ["subscribers", workspaceId] });
    },
  });
}

export function useBatchDeleteSubscribers(workspaceId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (subscriberIds: string[]) =>
      apiFetch<{ deleted: number }>(`/api/workspaces/${workspaceId}/subscribers/batch`, {
        method: "POST",
        body: JSON.stringify({ subscriberIds }),
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["subscribers", workspaceId] }),
  });
}

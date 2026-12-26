import { useQuery } from "@tanstack/react-query";
import { conversationsApi } from "../api/conversations.api";

// AI-only conversations emit no org-wide socket event, so poll while the tab is open.
const AI_HANDLED_REFRESH_INTERVAL_MS = 30_000;

export const useConversations = (
  status: string,
  options?: { unassigned?: boolean; aiHandled?: boolean; channel?: "threads" },
  enabled = true,
) => {
  return useQuery({
    queryKey: ["conversations", status, options],
    queryFn: () => conversationsApi.getConversations(status, options),
    enabled,
    select: (response) => response.data.conversations || [],
    staleTime: 0,
    refetchOnWindowFocus: true,
    refetchInterval: options?.aiHandled ? AI_HANDLED_REFRESH_INTERVAL_MS : false,
  });
};

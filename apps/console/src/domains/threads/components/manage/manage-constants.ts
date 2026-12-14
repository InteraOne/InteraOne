import type {
  ThreadCategory,
  ThreadManagement,
  ThreadProgress,
  ThreadRelease,
} from "../../types/types";

export const THREAD_CATEGORY_LABELS: Record<ThreadCategory, string> = {
  support: "Private support",
  discussion: "Discussion",
  question: "Question",
  bug: "Bug report",
  feature: "Feature request",
};

export const THREAD_PROGRESS_LABELS: Record<ThreadProgress, string> = {
  under_review: "Under review",
  planned: "Planned",
  in_progress: "In progress",
  shipped: "Shipped",
};

export const RELEASE_KIND_LABELS: Record<ThreadRelease["kind"], string> = {
  release: "Release",
  improvement: "Improvement",
  fix: "Bug fix",
};

export function getPrimaryPortalUrl(portal: ThreadManagement): string {
  const activeCustom = portal.domains.find(
    (domain) =>
      domain.status === "active" &&
      domain.tlsStatus === "active" &&
      Boolean(domain.url),
  );
  return activeCustom?.url || portal.hostedUrl;
}

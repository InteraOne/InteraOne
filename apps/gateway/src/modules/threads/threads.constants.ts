export const COMMUNITY_CATEGORIES = [
  "question",
  "discussion",
  "bug",
  "feature",
] as const;

export const THREAD_STATUSES = ["open", "resolved", "closed"] as const;
export const THREAD_PROGRESS_VALUES = [
  "under_review",
  "planned",
  "in_progress",
  "shipped",
] as const;
export const RELEASE_KINDS = ["release", "improvement", "fix"] as const;

const PUBLIC_MESSAGE_SOURCES = ["threads", "web", "ai", "system"] as const;

export const PUBLIC_MESSAGE_FILTER = {
  type: "text",
  "metadata.source": { $in: [...PUBLIC_MESSAGE_SOURCES] },
};

export const REACTION_EMOJIS = [
  "👍",
  "❤️",
  "😀",
  "😂",
  "😢",
  "🙏",
  "👎",
  "😡",
  "🎉",
  "🔥",
  "👏",
  "🤔",
  "😍",
  "🚀",
  "👀",
  "💯",
] as const;

export const ALLOWED_ATTACHMENT_MIME_TYPES = [
  "image/png",
  "image/jpeg",
  "image/webp",
  "application/pdf",
  "text/plain",
  "application/zip",
] as const;

export const MAX_ATTACHMENT_SIZE_BYTES = 10 * 1024 * 1024;
export const DEFAULT_THREADS_ACCENT = "#32685b";
export const THREADS_PAGE_SIZE = 30;

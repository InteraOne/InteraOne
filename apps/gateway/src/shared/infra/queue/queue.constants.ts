export const QUEUE_NAMES = {
  AI_PROCESSING: "ai-processing",
  DOCUMENT_INGESTION: "document-ingestion",
  PLATFORM_ANALYTICS: "platform-analytics",
  CONVERSATION_ANALYZER: "conversation-analyzer",
  ASSIST_PROCESSING: "assist-processing",
  PLATFORM_EMAIL: "platform-email",
} as const;

export const DEFAULT_QUEUE_JOB_OPTIONS = {
  attempts: 1,
  removeOnComplete: 100,
  removeOnFail: 50,
} as const;

export const EMAIL_QUEUE_JOB_OPTIONS = {
  attempts: 3,
  backoff: { type: "exponential" as const, delay: 2000 },
  removeOnComplete: 100,
  removeOnFail: 50,
};

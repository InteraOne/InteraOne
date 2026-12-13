import { Queue } from "bullmq";
import Redis from "ioredis";
import config from "@shared/infra/config";
import { DEFAULT_QUEUE_JOB_OPTIONS, QUEUE_NAMES } from "./queue.constants";

export interface AIJobData {
  organizationId: string;
  conversationId: string;
  content: string;
  messageId: string;
  /** Display name of the company whose widget initiated the conversation */
  companyName?: string;
  /** Whether the widget allows escalation to a human agent */
  fallbackToAgent?: boolean;
  /** Which visitor info fields the AI should collect during the conversation */
  collectUserInfo?: {
    name?: boolean;
    email?: boolean;
    phone?: boolean;
  };
  knowledgeSuggestions?: string[];
  channel?: "widget" | "email" | "whatsapp" | "telegram" | "slack" | "discord" | "threads";
  aiEnabled?: boolean;
  subscriptionExpired?: boolean;
}

export interface IngestionJobData {
  documentId: string;
  organizationId: string;
  /** "ingest" (default) | "delete-vectors" — drives worker behaviour */
  jobType?: "ingest" | "delete-vectors";
  /** "text" | "pdf" | "docx" | "url" — drives which path the worker takes */
  source: string;
  fileKey: string;
  mimeType: string;
  fileName: string;
  title: string;
  catalog?: string;
  /** Populated when source === "url" */
  sourceUrl?: string;
  /** Raw text content for source === "text" */
  content?: string;
  /** URL-specific crawl options */
  fetchMode?: "single" | "crawl";
  crawlDepth?: number;
  syncFrequency?: string;
}

export interface AnalyticsJobData {
  event: string;
  organizationId: string;
  category: "ai" | "agent" | "system";
  metadata?: Record<string, any>;
  conversationId?: string;
  userId?: string;
  agentId?: string;
  widgetId?: string;
  channel?: "widget" | "web" | "mobile" | "api" | "qr";
  occurredAt?: Date | string;
  eventVersion?: string;
}

// Shared ioredis client connection instance for BullMQ queues
export const queueConnection = new Redis({
  host: config.redis.host,
  port: config.redis.port,
  password: config.redis.password,
  maxRetriesPerRequest: null, // Required by BullMQ
});

export const aiQueue = new Queue<AIJobData, void, string>(QUEUE_NAMES.AI_PROCESSING, {
  connection: queueConnection as any,
  defaultJobOptions: DEFAULT_QUEUE_JOB_OPTIONS,
});

export const ingestionQueue = new Queue<IngestionJobData, void, string>(
  QUEUE_NAMES.DOCUMENT_INGESTION,
  { connection: queueConnection as any, defaultJobOptions: DEFAULT_QUEUE_JOB_OPTIONS },
);

export const analyticsQueue = new Queue<AnalyticsJobData, void, string>(
  QUEUE_NAMES.PLATFORM_ANALYTICS,
  { connection: queueConnection as any, defaultJobOptions: DEFAULT_QUEUE_JOB_OPTIONS },
);

export interface AnalyzerJobData {
  conversationId: string;
  organizationId: string;
}

export const analyzerQueue = new Queue<AnalyzerJobData, void, string>(
  QUEUE_NAMES.CONVERSATION_ANALYZER,
  { connection: queueConnection as any, defaultJobOptions: DEFAULT_QUEUE_JOB_OPTIONS },
);

export interface AssistJobData {
  action: "suggest-reply" | "generate-note" | "draft-assist";
  requestId: string;
  userId: string;
  organizationId: string;
  conversationId: string;
  payload: {
    messages?: any[];
    contactName?: string;
    draft?: string;
    mode?: "variations" | "reframe";
  };
}

export const assistQueue = new Queue<AssistJobData, void, string>(
  QUEUE_NAMES.ASSIST_PROCESSING,
  { connection: queueConnection as any, defaultJobOptions: DEFAULT_QUEUE_JOB_OPTIONS },
);

export async function closeQueues(): Promise<void> {
  await Promise.allSettled([
    aiQueue.close(),
    ingestionQueue.close(),
    analyticsQueue.close(),
    analyzerQueue.close(),
    assistQueue.close(),
  ]);
  await queueConnection.quit().catch(() => {});
}

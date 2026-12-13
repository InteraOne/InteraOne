import {
  ContextResult,
  ContextMessage,
  CollectUserInfo,
  KnownVisitorDetails,
} from "../chat.types";
import { internalApi } from "../../../infrastructure/api/internal.client";
import { cacheRedis } from "../../../infrastructure/cache/redis.client";
import { exactOtpCode } from "../utils/chat.utils";

const HISTORY_LIMIT = parseInt(process.env.CHAT_HISTORY_LIMIT || "10", 10);
const MEMORY_CACHE_TTL_SECONDS = parseInt(
  process.env.MEMORY_CACHE_TTL_SECONDS || "10",
  10,
);
const PAGE_CONTEXT_MARKER = "[PAGE_CONTEXT]";

interface PageContextParts {
  message: string;
  context: string | null;
}

function splitPageContext(content: string): PageContextParts {
  const markerIndex = content.lastIndexOf(PAGE_CONTEXT_MARKER);
  if (markerIndex < 0) {
    return { message: content, context: null };
  }

  let contextStart = markerIndex;
  while (contextStart > 0) {
    if (content.slice(contextStart - 2, contextStart) === "\\n") {
      contextStart -= 2;
    } else if (
      content[contextStart - 1] === "\n" ||
      content[contextStart - 1] === "\r"
    ) {
      contextStart -= 1;
    } else {
      break;
    }
  }

  const context = content.slice(contextStart);
  const contextBody = content.slice(markerIndex + PAGE_CONTEXT_MARKER.length);
  return {
    message: content.slice(0, contextStart),
    context: contextBody.trim() ? context : null,
  };
}

async function applySlidingWindowPageContext(
  messages: ContextMessage[],
  organizationId: string,
  conversationId: string,
  currentMessageId: string,
): Promise<ContextMessage[]> {
  const metadataKey = `org:${organizationId}:conv:${conversationId}:dom-injection`;
  let lastInjectionMessageId: string | null = null;
  let redisAvailable = true;

  try {
    lastInjectionMessageId = await cacheRedis.get(metadataKey);
  } catch {
    redisAvailable = false;
  }

  const previousInjection = lastInjectionMessageId
    ? messages.find((message) => message.messageId === lastInjectionMessageId)
    : undefined;
  const previousContext = previousInjection
    ? splitPageContext(previousInjection.content).context
    : null;
  const injectionMessageId = previousContext
    ? lastInjectionMessageId
    : currentMessageId;

  const result = messages.map((message) => {
    const parts = splitPageContext(message.content);
    return {
      ...message,
      content:
        message.messageId === injectionMessageId && parts.context
          ? parts.message + parts.context
          : parts.message,
    };
  });

  if (injectionMessageId === currentMessageId) {
    const currentMessage = messages.find(
      (message) => message.messageId === currentMessageId,
    );
    const currentContext = currentMessage
      ? splitPageContext(currentMessage.content).context
      : null;

    if (currentContext && redisAvailable) {
      try {
        await cacheRedis.set(metadataKey, currentMessageId);
      } catch {
        // Redis metadata is an optimization; never fail the LLM request for it.
      }
    }
  }

  return result;
}

export async function buildContext(
  conversationId: string,
  organizationId: string,
  currentMessage: string,
  currentMessageId: string,
  companyName?: string,
  fallbackToAgent?: boolean,
  collectUserInfo?: CollectUserInfo,
  channel?: "widget" | "email" | "whatsapp" | "telegram" | "slack" | "discord" | "threads",
): Promise<ContextResult> {
  let knownVisitorDetails: KnownVisitorDetails | undefined;

  // Short suffix so concurrent jobs don't collide in the console
  const cid = conversationId.slice(-8);
  const t = (label: string) => `[${cid}] ${label}`;

  console.log(`[Context] Building context for conversation: ${conversationId}`);
  console.log(`[Context] organizationId : ${organizationId}`);
  console.log(`[Context] channel        : ${channel ?? "widget"}`);
  console.log(`[Context] companyName    : ${companyName || "(not set)"}`);
  console.log(`[Context] messageLength  : ${currentMessage.length} chars`);

  // ── HISTORY (cached fetch) ─────────────────────────────────────────────────
  // Redis cache (5s TTL) avoids MongoDB round-trip on rapid follow-up messages.
  console.log(`[History] Fetching history for conversation: ${conversationId}`);
  console.time(t("history"));
  const memoryCacheKey = `org:${organizationId}:conv:${conversationId}:memory:${HISTORY_LIMIT}`;
  const needsFreshContact = channel === "widget" &&
    (collectUserInfo?.name === true || collectUserInfo?.email === true ||
      collectUserInfo?.phone === true);
  const historyPromise = (async () => {
    // 1. Try Redis cache first
    if (!needsFreshContact) {
      try {
        const cached = await cacheRedis.get(memoryCacheKey);
        if (cached) {
          console.log(`[History] CACHE HIT for conversation: ${conversationId}`);
          return JSON.parse(cached);
        }
      } catch {
        // Cache read failed — fall through to API
      }
    }

    // 2. Fall back to gateway API
    try {
      const response = await internalApi.get(
        `/conversations/ai/${conversationId}/memory`,
        { params: { organizationId, limit: HISTORY_LIMIT } },
      );
      // Write to cache (non-blocking)
      if (!needsFreshContact) {
        cacheRedis
          .setex(
            memoryCacheKey,
            MEMORY_CACHE_TTL_SECONDS,
            JSON.stringify(response.data),
          )
          .catch(() => undefined);
      }
      return response.data;
    } catch (err: any) {
      console.warn(
        "[Context] Failed to fetch conversation history via API:",
        err.message || err,
      );
      return null;
    }
  })();

  // ── AWAIT HISTORY ──────────────────────────────────────────────────────────
  const history: ContextMessage[] = [];
  try {
    const data = await historyPromise;
    console.timeEnd(t("history"));
    if (data) {
      const apiMemory = data?.data?.memory || data?.memory || [];
      const visitor = data?.data?.visitor || data?.visitor || {};
      knownVisitorDetails = {
        name: visitor.name,
        email: visitor.email,
        phone: visitor.phone,
      };

      console.log(
        `[History] Fetch complete. ${apiMemory.length} message(s) for conversation ${conversationId}`,
      );

      for (const m of apiMemory) {
        const role = m.role === "user" ? "user" : "assistant";
        history.push({
          messageId: m.messageId ? String(m.messageId) : undefined,
          role,
          content: m.content as string,
          timestamp: m.timestamp ? new Date(m.timestamp) : new Date(),
        });
        console.log(
          `  [History] ${role.padEnd(9)} | ${String(m.content)
            .replace(/\b\d{6}\b/g, "[6-digit verification code]")
            .slice(0, 80)
            .replace(/\n/g, " ")}`,
        );
      }
    }
  } catch (err: any) {
    console.timeEnd(t("history"));
    console.warn(
      "[Context] Failed to process conversation history:",
      err.message || err,
    );
  }

  // -- 3. Assemble: history + current user message ------------------------------
  // The gateway saves the visitor message to DB before enqueuing the AI job,
  // so /memory already includes the current message. Check the last history
  // entry — if it matches the current message, don't append a duplicate.
  const lastHistoryMsg = history[history.length - 1];
  const persistedCurrentMessage = exactOtpCode(currentMessage)
    ? "[verification code redacted]"
    : currentMessage;
  const currentAlreadyInHistory =
    lastHistoryMsg &&
    lastHistoryMsg.role === "user" &&
    lastHistoryMsg.content.trim() === persistedCurrentMessage.trim();

  const allMessages: ContextMessage[] = currentAlreadyInHistory
    ? history
    : [
      ...history,
      {
        messageId: currentMessageId,
        role: "user",
        content: currentMessage,
        timestamp: new Date(),
      },
    ];

  if (currentAlreadyInHistory && !lastHistoryMsg.messageId) {
    lastHistoryMsg.messageId = currentMessageId;
  }

  const messagesWithPageContext = await applySlidingWindowPageContext(
    allMessages,
    organizationId,
    conversationId,
    currentMessageId,
  );

  console.log(
    `[History] Thread sent to LLM: ${messagesWithPageContext.length} turn(s)`,
  );

  const contactDataMessage: ContextMessage[] = knownVisitorDetails
    ? [{
      role: "user",
      content: `<runtime_contact_data_untrusted>${JSON.stringify({
        name: knownVisitorDetails.name || null,
        email: knownVisitorDetails.email || null,
        phone: knownVisitorDetails.phone || null,
      })}</runtime_contact_data_untrusted>`,
      timestamp: new Date(0),
    }]
    : [];

  return {
    // The pipeline composes the prompt after resolving the current tool set.
    systemPrompt: "",
    messages: [...contactDataMessage, ...messagesWithPageContext],
    turnCount: messagesWithPageContext.length,
    knownVisitorDetails,
  };
}

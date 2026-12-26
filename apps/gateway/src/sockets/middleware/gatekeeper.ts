import type { Event, Socket } from "socket.io";
import { Conversation } from "@shared/models";
import { redisClient } from "@shared/infra/redis";
import logger from "@shared/core/logger";

const OBJECT_ID_REGEX = /^[a-f\d]{24}$/i;
const WIDGET_ALLOWED_SOURCES = new Set(["widget", "qr", "link"]);

export interface GateState {
  conversationId: string;
  organizationId: string;
  sessionId: string | null;
  assignedTo: string | null;
  status: string;
  escalatedAt: string | Date | null;
  humanJoinedAt: string | Date | null;
  customerStartedAt: string | Date | null;
  interactionSource: string;
}

export function isValidConversationId(value: unknown): value is string {
  return typeof value === "string" && OBJECT_ID_REGEX.test(value);
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function extractProtectedConversationId(
  event: unknown,
  data: unknown,
): { protected: boolean; conversationId?: string } {
  if (event === "join_conversation") {
    return {
      protected: true,
      conversationId: isValidConversationId(data) ? data : undefined,
    };
  }

  if (
    event === "send_message" ||
    event === "typing_start" ||
    event === "typing_stop"
  ) {
    const rawId = isPlainObject(data) ? data.conversationId : undefined;
    return {
      protected: true,
      conversationId: isValidConversationId(rawId) ? rawId : undefined,
    };
  }

  return { protected: false };
}

export async function authorizeConversationAccess(
  socket: Pick<Socket, "data">,
  conversationId: unknown,
): Promise<GateState> {
  if (!isValidConversationId(conversationId)) {
    throw new Error("Invalid conversation ID");
  }

  const user = socket.data?.user;
  const orgId = user?.orgId;
  if (!orgId) {
    throw new Error("Unauthorized: No organization assigned to socket");
  }
  if (
    typeof user.sessionExpiresAt === "number" &&
    Date.now() >= user.sessionExpiresAt
  ) {
    throw new Error("Authentication error: Session expired");
  }

  const cacheKey = `conversation:${conversationId}:gate:v2`;
  const cached = await redisClient.get(cacheKey);

  let gateState: GateState | null = null;
  if (cached) {
    try {
      const parsed = JSON.parse(cached);
      if (
        parsed &&
        typeof parsed.organizationId === "string" &&
        "sessionId" in parsed
      ) {
        gateState = {
          ...parsed,
          conversationId,
        };
      }
    } catch {
      gateState = null;
    }
  }

  if (!gateState) {
    const conversation = await Conversation.findById(conversationId)
      .select("organizationId sessionId metadata assignedTo status channel")
      .lean();

    if (conversation) {
      gateState = {
        conversationId,
        organizationId: conversation.organizationId.toString(),
        sessionId:
          typeof conversation.sessionId === "string" &&
          conversation.sessionId.trim()
            ? conversation.sessionId.trim()
            : null,
        assignedTo: conversation.assignedTo?.toString() || null,
        status: conversation.status,
        escalatedAt: (conversation.metadata as any)?.escalatedAt || null,
        humanJoinedAt: (conversation.metadata as any)?.humanJoinedAt || null,
        customerStartedAt:
          (conversation.metadata as any)?.customer?.startedAt || null,
        interactionSource:
          conversation.channel ||
          (conversation.metadata as any)?.interactionSource ||
          (conversation.metadata as any)?.source ||
          "widget",
      };
      await redisClient.set(cacheKey, JSON.stringify(gateState), { EX: 600 });
    }
  }

  if (!gateState) {
    throw new Error("Conversation not found");
  }

  if (gateState.organizationId !== orgId.toString()) {
    logger.warn(
      `Unauthorized conversation access attempt: user org=${orgId}, conversation org=${gateState.organizationId}`,
    );
    throw new Error("Unauthorized conversation access");
  }

  if (user.isWidget) {
    if (!WIDGET_ALLOWED_SOURCES.has(gateState.interactionSource)) {
      throw new Error("Conversation not found");
    }

    const visitorSessionId =
      typeof user.sessionId === "string" ? user.sessionId.trim() : "";
    if (
      !visitorSessionId ||
      !gateState.sessionId ||
      gateState.sessionId !== visitorSessionId
    ) {
      logger.warn(
        `Unauthorized widget conversation access attempt: org=${orgId}, conversationId=${conversationId}`,
      );
      throw new Error("Unauthorized conversation access");
    }
  }

  return gateState;
}

export const gatekeeperMiddleware = (socket: Pick<Socket, "data">) => {
  return async (packet: Event, next: (err?: Error) => void) => {
    const [event, data] = packet;
    const extracted = extractProtectedConversationId(event, data);
    if (!extracted.protected) {
      return next();
    }

    if (!extracted.conversationId) {
      return next(new Error("Invalid conversation ID"));
    }

    try {
      await authorizeConversationAccess(socket, extracted.conversationId);
      return next();
    } catch (err: any) {
      logger.error(
        `Error in socket packet authorization middleware: ${err.message}`,
      );
      return next(err instanceof Error ? err : new Error(String(err)));
    }
  };
};

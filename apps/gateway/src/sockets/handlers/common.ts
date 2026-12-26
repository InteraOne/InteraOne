import type { Socket } from "socket.io";
import logger from "@shared/core/logger";
import {
  authorizeConversationAccess,
  isValidConversationId,
} from "../middleware/gatekeeper";

export function registerRoomHandlers(socket: Socket) {
  // Join conversation room
  socket.on("join_conversation", async (conversationId: unknown) => {
    try {
      if (!isValidConversationId(conversationId)) {
        logger.warn("Rejected join_conversation with invalid conversation ID");
        return;
      }

      await authorizeConversationAccess(socket, conversationId);

      socket.join(`conversation:${conversationId}`);
      logger.info(
        `${
          socket.data.user.isWidget
            ? `Widget user ${socket.id}`
            : `Agent ${socket.data.user.name} (${socket.data.user.userId})`
        } joined conversation room ${conversationId}`,
      );
    } catch (error: any) {
      logger.warn(
        `Unauthorized join_conversation attempt for conversation ${String(conversationId)}: ${error?.message || error}`,
      );
    }
  });

  // Leave conversation room
  socket.on("leave_conversation", (conversationId: unknown) => {
    if (!isValidConversationId(conversationId)) {
      return;
    }

    socket.leave(`conversation:${conversationId}`);
    logger.info(
      `${
        socket.data.user.isWidget
          ? "Widget user left"
          : `Agent ${socket.data.user.name} left`
      } conversation ${conversationId}`,
    );
  });

  // Typing indicators
  socket.on("typing_start", async (data: unknown) => {
    try {
      const conversationId =
        data && typeof data === "object" && !Array.isArray(data)
          ? (data as { conversationId?: unknown }).conversationId
          : undefined;
      if (!isValidConversationId(conversationId)) {
        return;
      }

      await authorizeConversationAccess(socket, conversationId);

      const isWidget = socket.data?.user?.isWidget;
      if (isWidget) {
        socket.to(`conversation:${conversationId}`).emit("customer_typing", {
          conversationId,
        });
      } else {
        socket.to(`conversation:${conversationId}`).emit("agent_typing", {
          conversationId,
          agentName: socket.data.user.name,
        });
      }
    } catch (error: any) {
      logger.warn(`Unauthorized typing_start attempt: ${error?.message || error}`);
    }
  });

  socket.on("typing_stop", async (data: unknown) => {
    try {
      const conversationId =
        data && typeof data === "object" && !Array.isArray(data)
          ? (data as { conversationId?: unknown }).conversationId
          : undefined;
      if (!isValidConversationId(conversationId)) {
        return;
      }

      await authorizeConversationAccess(socket, conversationId);

      const isWidget = socket.data?.user?.isWidget;
      if (isWidget) {
        socket.to(`conversation:${conversationId}`).emit("customer_stopped_typing", {
          conversationId,
        });
      } else {
        socket.to(`conversation:${conversationId}`).emit("agent_stopped_typing", {
          conversationId,
        });
      }
    } catch (error: any) {
      logger.warn(`Unauthorized typing_stop attempt: ${error?.message || error}`);
    }
  });
}

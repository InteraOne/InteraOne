import type { Socket } from "socket.io";
import { Message, Conversation } from "@shared/models";
import logger from "@shared/core/logger";
import { socketService } from "@sockets/services/socket.service";
import { tracker } from "@shared/utils/tracker";
import { ChannelService } from "@modules/channels";
import StorageService from "@modules/storage/storage.service";
import {
  authorizeConversationAccess,
  isValidConversationId,
} from "../middleware/gatekeeper";

type AgentAttachmentInput = {
  key?: unknown;
  name?: unknown;
  mimeType?: unknown;
};

type AgentSocket = {
  data: Socket["data"];
  on: (event: string, listener: (...args: any[]) => Promise<void>) => unknown;
  to: (room: string) => { emit: (event: string, payload: unknown) => unknown };
};

export const handleAgentMessage = ({ socket }: { socket: AgentSocket; io?: unknown }) => {
  socket.on(
    "send_message",
    async (data: {
      conversationId: string;
      content: string;
      type: string;
      metadata?: {
        senderName?: string;
        senderEmail?: string;
        internal?: boolean;
        attachments?: AgentAttachmentInput[];
      };
    }) => {
      if (!data || typeof data !== "object" || Array.isArray(data)) {
        return;
      }

      const { conversationId, content = "", type, metadata } = data;
      if (!isValidConversationId(conversationId)) {
        return;
      }

      try {
        const gateState = await authorizeConversationAccess(
          socket,
          conversationId,
        );

        const orgId = socket.data.user.orgId;
        const orgIdStr = orgId.toString();
        const isInternal = Boolean(metadata?.internal);

        const rawAttachments = Array.isArray(metadata?.attachments)
          ? metadata.attachments.slice(0, 5)
          : [];
        const validatedAttachments: Array<{
          key: string;
          name: string;
          mimeType?: string;
        }> = [];

        for (const item of rawAttachments) {
          if (typeof item?.key !== "string" || !item.key.trim()) continue;
          const key = item.key.trim();
          const owned = await StorageService.verifyKeyOwnership(key, orgIdStr);
          if (!owned) {
            logger.warn(
              `Rejected unowned attachment key=${key} for org=${orgIdStr}`,
            );
            continue;
          }
          const name =
            typeof item.name === "string" && item.name.trim()
              ? item.name.trim().slice(0, 180)
              : key.split("/").pop() || "attachment";
          const mimeType =
            typeof item.mimeType === "string" && item.mimeType.trim()
              ? item.mimeType.trim().slice(0, 120)
              : undefined;
          validatedAttachments.push({
            key,
            name,
            ...(mimeType ? { mimeType } : {}),
          });
        }

        const trimmedContent = typeof content === "string" ? content.trim() : "";
        if (!trimmedContent && validatedAttachments.length === 0) {
          return;
        }

        const message = new Message({
          organizationId: orgId,
          conversationId,
          senderId: socket.data.user.userId,
          content: trimmedContent,
          type: type || "text",
          metadata: {
            source: isInternal ? "internal_note" : "web",
            senderName: metadata?.senderName || socket.data.user.name || "Agent",
            senderEmail: metadata?.senderEmail || socket.data.user.email || "",
            ...(isInternal ? { internal: true } : {}),
            ...(validatedAttachments.length > 0
              ? { attachments: validatedAttachments }
              : {}),
          },
        });
        await message.save();

        // Emit message to other agents/members of the conversation
        socket.to(`conversation:${conversationId}`).emit("new_message", {
          conversationId,
          message: {
            _id: message._id,
            senderId: message.senderId,
            content: message.content,
            type: message.type,
            metadata: message.metadata,
            createdAt: message.createdAt,
          },
        });

        // Internal notes stay strictly inside Inbox: never notify customers,
        // never forward to external channels, and never trigger portal updates.
        if (isInternal) {
          return;
        }

        const agentId = socket.data.user.userId;
        const startedAt = gateState.customerStartedAt;

        tracker.trackMessage(
          orgIdStr,
          "agent",
          { messageLength: trimmedContent.length },
          { conversationId, agentId, channel: "web" },
        );

        // Update conversation's last activity, assignment & escalation status
        await Conversation.updateOne(
          { _id: conversationId, organizationId: orgId },
          {
            $set: {
              assignedTo: agentId,
              "metadata.humanJoinedAt": gateState.humanJoinedAt || new Date(),
              "metadata.escalatedAt": gateState.escalatedAt || new Date(),
              "metadata.pendingEscalation": false,
              "metadata.pendingOfflineEscalation": false,
            },
            $addToSet: { participants: agentId },
            $currentDate: { updatedAt: true },
          },
        );

        if (gateState.assignedTo !== agentId) {
          socketService.emitToConversation(conversationId, "conversation_assigned", {
            conversationId,
            agentId,
            agentName: socket.data.user.name,
          });

          // Broadcast to the whole organization so other agents' inbox lists refresh in real-time
          socketService.emitToOrg(orgIdStr, "conversation_assigned", {
            conversationId,
            agentId,
            agentName: socket.data.user.name,
          });
        }

        if (gateState.interactionSource === "threads") {
          socketService.emitToOrg(orgIdStr, "thread_activity", { conversationId });
          socketService.emitThreadUpdated(conversationId);
        }

        // Forward agent reply to channels if applicable
        if (gateState.interactionSource !== "widget" && trimmedContent) {
          ChannelService.sendConversationReply(orgIdStr, conversationId, trimmedContent).catch((err: any) => {
            logger.error(`[handleAgentMessage] Failed to forward agent reply to channel:`, err);
          });
        }

        // Track agent first response time
        if (startedAt) {
          const responseTimeMs = Date.now() - new Date(startedAt).getTime();
          const updateResult = await Conversation.updateOne(
            {
              _id: conversationId,
              "metadata.firstAgentReplyAt": { $exists: false },
            },
            {
              $set: {
                "metadata.firstAgentReplyAt": new Date(),
                "metadata.firstAgentReplyBy": agentId,
              },
            },
          );

          if (updateResult.modifiedCount > 0) {
            tracker.trackEvent(
              orgId.toString(),
              "agent_first_response",
              "agent",
              { responseTimeMs },
              { conversationId, agentId },
            );
          }
        }
      } catch (error: any) {
        logger.error(`Error in agent send_message: ${error.message}`);
      }
    }
  );
};
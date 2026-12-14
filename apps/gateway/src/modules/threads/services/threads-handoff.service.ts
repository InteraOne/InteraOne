import { Conversation } from "@shared/models/Conversation";
import { ConversationService } from "@modules/conversation/conversation.service";
import { socketService } from "@sockets/services/socket.service";
import { notifyThreadOwner } from "./threads-notifications.service";

export async function handoffThread(
  organizationId: string,
  conversationId: string,
  reason: string,
  options?: { notify?: boolean },
) {
  const conversationService = new ConversationService();
  const { agentId } =
    await conversationService.autoAssignConversation(organizationId);

  const update = agentId
    ? {
        $set: {
          assignedTo: agentId,
          "metadata.escalatedAt": new Date(),
          "metadata.escalationReason": reason,
          "metadata.pendingEscalation": false,
        },
        $addToSet: { participants: agentId },
      }
    : {
        $set: {
          "metadata.escalatedAt": new Date(),
          "metadata.escalationReason": reason,
          "metadata.pendingEscalation": true,
        },
      };

  const changed = await Conversation.findOneAndUpdate(
    {
      _id: conversationId,
      organizationId,
      channel: "threads",
      "metadata.thread.category": "support",
      status: "open",
      assignedTo: null,
      "metadata.escalatedAt": null,
      "metadata.humanJoinedAt": null,
    },
    update,
    { returnDocument: "after" },
  ).lean();

  if (changed) {
    if (agentId) {
      socketService.emitToOrg(organizationId, "conversation_assigned", {
        conversationId,
        agentId,
      });
      socketService.emitToOrg(organizationId, "conversation_escalated", {
        conversationId,
        agentId,
      });
    } else {
      socketService.emitToOrg(organizationId, "conversation_pending", {
        conversationId,
      });
    }
    socketService.emitToConversation(conversationId, "conversation_escalated", {
      conversationId,
      reason,
    });
    if (options?.notify !== false) {
      void notifyThreadOwner(changed, "handoff");
    }
  }

  return changed;
}

import {
  notifyThreadOwner,
  recordThreadActivity,
} from "@modules/threads/services/threads-notifications.service";
import { Request, Response } from "express";
import { asyncHandler, sendError, sendResponse } from "@shared/core/response";
import { ConversationService } from "./conversation.service";
import {
  AuthenticatedRequest,
  getOrgId,
} from "@shared/security/middleware/auth";
import { socketService } from "@sockets/services/socket.service";
import logger from "@shared/core/logger";
import { tracker } from "@shared/utils/tracker";

const conversationService = new ConversationService();

// ─── GET all conversations ──────────────────────────────────────────────────────

export const getConversations = asyncHandler(
  async (req: Request, res: Response) => {
    const {
      status,
      channel,
      limit = 50,
      offset = 0,
      assignedToMe,
      unassigned,
      aiHandled,
    } = req.query;
    const { userId, orgRole } = (req as AuthenticatedRequest).user;

    let assignedTo: string | null | undefined = undefined;

    if (unassigned === "true") {
      assignedTo = null; // Explicitly null for unassigned
    } else if (assignedToMe === "true") {
      assignedTo = userId;
    }

    const result = await conversationService.getConversations(getOrgId(req), {
      status: status as string,
      channel: channel === "threads" ? channel : undefined,
      limit: Number(limit),
      offset: Number(offset),
      assignedTo,
      userId,
      aiHandled: aiHandled === "true",
    });

    sendResponse(res, 200, true, "Conversations fetched successfully", result);
  },
);

// ─── GET single conversation ────────────────────────────────────────────────────

export const getConversationById = asyncHandler(
  async (req: Request, res: Response) => {
    const conversationId = req.params.conversationId as string;
    const userId = (req as AuthenticatedRequest).user.userId;
    const orgId = getOrgId(req);
    const result = await conversationService.getConversationById(
      orgId,
      conversationId,
    );
    if (!result) return sendError(res, 404, "Conversation not found");

    sendResponse(res, 200, true, "Conversation fetched successfully", result);
  },
);

export const markConversationRead = asyncHandler(
  async (req: Request, res: Response) => {
    const conversationId = req.params.conversationId as string;
    const { userId } = (req as AuthenticatedRequest).user;
    const orgId = getOrgId(req);

    const conversation = await conversationService.markConversationRead(
      orgId,
      conversationId,
      userId,
    );

    if (!conversation) return sendError(res, 404, "Conversation not found");

    sendResponse(res, 200, true, "Conversation marked as read", {
      conversationId,
    });
  },
);

export const suggestReply = asyncHandler(
  async (req: Request, res: Response) => {
    const conversationId = req.params.conversationId as string;
    const organizationId = getOrgId(req);
    const userId = (req as AuthenticatedRequest).user.userId;
    const data = await conversationService.suggestReply(
      organizationId,
      conversationId,
      userId,
    );

    if (!data) return sendError(res, 404, "Conversation not found");

    sendResponse(
      res,
      200,
      true,
      "Reply suggestions generation initiated successfully",
      data,
    );
  },
);

export const generateNote = asyncHandler(
  async (req: Request, res: Response) => {
    const conversationId = req.params.conversationId as string;
    const organizationId = getOrgId(req);
    const userId = (req as AuthenticatedRequest).user.userId;
    const data = await conversationService.generateNote(
      organizationId,
      conversationId,
      userId,
      req.body?.contactName,
    );

    if (!data) return sendError(res, 404, "Conversation not found");

    sendResponse(
      res,
      200,
      true,
      "CRM note generation initiated successfully",
      data,
    );
  },
);

export const assistDraft = asyncHandler(async (req: Request, res: Response) => {
  const conversationId = req.params.conversationId as string;
  const organizationId = getOrgId(req);
  const userId = (req as AuthenticatedRequest).user.userId;
  const data = await conversationService.assistDraft(
    organizationId,
    conversationId,
    userId,
    {
      draft: req.body?.draft,
      mode: req.body?.mode,
    },
  );

  if (!data) return sendError(res, 404, "Conversation not found");

  sendResponse(
    res,
    200,
    true,
    "Draft assistance generation initiated successfully",
    data,
  );
});

// ─── Route conversation ─────────────────────────────────────────────────────────

export const routeConversation = asyncHandler(
  async (req: Request, res: Response) => {
    const conversationId = req.params.conversationId as string;
    const { agentId, reason } = req.body;
    const orgId = getOrgId(req);

    if (!agentId) return sendError(res, 400, "agentId must be provided");

    const result = await conversationService.routeConversation(
      orgId,
      conversationId,
      { agentId, reason },
      (req as AuthenticatedRequest).user.userId,
    );

    if (!result.found) return sendError(res, 404, "Conversation not found");
    if (result.noAgent) return sendError(res, 404, "No available agents");
    if (result.agentNotFound) return sendError(res, 404, "Agent not found");

    if (result.selectedAgentId) {
      try {
        const payload = {
          conversationId: result.originalConversation!._id,
          subject: result.originalConversation!.subject,
          routedTo: result.selectedAgentId,
          agentName: result.agentName,
          reason: reason || "Manual routing",
          timestamp: new Date(),
        };

        socketService.emitToConversation(conversationId, "conversation_escalated", {
          conversationId,
          reason: reason || "Transferred to another agent",
          agent: {
            id: result.selectedAgentId.toString(),
            name: result.agentName,
            email: result.agentEmail,
          },
        });

        // Broadcast to the whole organization so other agents' inbox lists refresh in real-time
        socketService.emitToOrg(orgId, "conversation_assigned", { conversationId });
        socketService.emitToOrg(orgId, "conversation_escalated", { conversationId });

        // Notify the old agent that the conversation was removed from their queue
        const oldAgentId = result.originalConversation!.assignedTo;
        if (
          oldAgentId &&
          oldAgentId.toString() !== result.selectedAgentId.toString()
        ) {
          socketService.emitToUser(oldAgentId.toString(), "conversation_removed", {
            conversationId,
          });
        }

        // Notify the newly assigned agent directly so their inbox highlights immediately
        socketService.emitToUser(result.selectedAgentId.toString(), "assigned_to_you", {
          conversationId,
          type: "conversation",
          routedBy: (req as AuthenticatedRequest).user.email,
        });

      } catch (err: any) {
        logger.error(`Failed to emit routing notification: ${err?.message}`);
      }
    }

    sendResponse(res, 200, true, "Conversation routed successfully", {
      conversationId: result.updatedConversation?._id,
      assignedTo: result.updatedConversation?.assignedTo,
      agentName: result.agentName,
    });

    if (result.updatedConversation?._id && result.selectedAgentId) {
      tracker.trackEvent(
        orgId,
        "agent_assigned",
        "system",
        { reason: reason || "manual_routing" },
        {
          conversationId: result.updatedConversation._id.toString(),
          agentId: result.selectedAgentId.toString(),
          channel: "web",
        },
      );
    }
  },
);

// ─── Update conversation status (full) ──────────────────────────────────────────

export const updateConversationStatus = asyncHandler(
  async (req: Request, res: Response) => {
    const conversationId = req.params.conversationId as string;
    const { status } = req.body;
    const orgId = getOrgId(req);

    const result = await conversationService.updateConversationStatus(
      orgId,
      conversationId,
      status,
      (req as AuthenticatedRequest).user.userId,
    );

    if (!result.valid)
      return sendError(
        res,
        400,
        "Status must be one of: open, pending, closed, resolved",
      );
    if (!result.found) return sendError(res, 404, "Conversation not found");

    socketService.emitToConversation(conversationId, "status_updated", {
      conversationId: result.conversation!._id,
      status,
      updatedBy: (req as any).user?.name || "Agent",
      timestamp: new Date(),
    });

    // Broadcast to the whole organization so other agents' inbox lists refresh in real-time
    socketService.emitToOrg(orgId, "status_updated", {
      conversationId: result.conversation!._id,
      status,
      updatedBy: (req as any).user?.name || "Agent",
      timestamp: new Date(),
    });

    sendResponse(res, 200, true, "Status updated successfully", {
      conversationId: result.conversation!._id,
      status: result.conversation!.status,
    });

    if (result.conversation?.channel === "threads") {
      await recordThreadActivity(result.conversation, "status", { status });
      void notifyThreadOwner(result.conversation, "status");
    }

    if (status === "closed" || status === "resolved") {
      tracker.trackEvent(
        orgId,
        status === "closed" ? "conversation_closed" : "conversation_resolved",
        "agent",
        { updatedBy: (req as AuthenticatedRequest).user.userId },
        {
          conversationId: result.conversation!._id.toString(),
          agentId: (req as AuthenticatedRequest).user.userId,
          channel: "web",
        },
      );
    }
  },
);

// ─── AI-Internal: Conversation Gate (status/escalation check) ───────────────

export const aiGetConversationGate = asyncHandler(
  async (req: Request, res: Response) => {
    const conversationId = req.params.conversationId as string;
    const { organizationId } = req.query as Record<string, string>;

    if (!organizationId)
      return sendError(res, 400, "organizationId is required");

    const conv = await conversationService.getConversationGate(
      organizationId,
      conversationId,
    );
    if (!conv) return sendError(res, 404, "Conversation not found");

    sendResponse(res, 200, true, "Conversation gate fetched", { gate: conv });
  },
);

// ─── AI-Internal: Mark Query Resolved ────────────────────────────────────────

export const aiResolveConversation = asyncHandler(
  async (req: Request, res: Response) => {
    const conversationId = req.params.conversationId as string;
    const { organizationId, resolutionEntry } = req.body;

    if (!organizationId)
      return sendError(res, 400, "organizationId is required");
    if (!resolutionEntry)
      return sendError(res, 400, "resolutionEntry is required");

    const result = await conversationService.markQueryResolved(
      organizationId,
      conversationId,
      resolutionEntry,
    );

    if (!result) return sendError(res, 404, "Conversation not found");

    sendResponse(res, 200, true, "Query marked as resolved", {
      resolutionId: resolutionEntry.id,
    });
  },
);

// ─── AI-Internal: Conversation Memory ────────────────────────────────────────

export const aiGetMemory = asyncHandler(async (req: Request, res: Response) => {
  const conversationId = req.params.conversationId as string;
  const { organizationId, limit } = req.query as Record<string, string>;

  if (!organizationId) return sendError(res, 400, "organizationId is required");

  const result = await conversationService.getConversationMemory(
    organizationId,
    conversationId,
    Number(limit) || 10,
  );

  sendResponse(res, 200, true, "Conversation memory fetched", result);
});

// ─── AI-Internal: Escalate to Human ──────────────────────────────────────────

export const aiEscalate = asyncHandler(async (req: Request, res: Response) => {
  const conversationId = req.params.conversationId as string;
  const { organizationId, reason, agentId, unassigned } = req.body;

  if (!organizationId) return sendError(res, 400, "organizationId is required");

  const result = await conversationService.escalateFromAI(
    organizationId,
    conversationId,
    { reason, agentId, unassigned },
  );

  if (!result.ok) {
    return sendError(res, result.statusCode, result.error);
  }

  return sendResponse(res, 200, true, result.message, result.data);
});

// ─── Save Agent Run (AI-Internal) ───────────────────────────────────────────────

export const aiSaveAgentRun = asyncHandler(
  async (req: Request, res: Response) => {
    const conversationId = req.params.conversationId as string;
    const { organizationId, messageId, steps, duration, status, error, usage } =
      req.body;

    if (!organizationId || !messageId || duration === undefined || !status) {
      return sendError(res, 400, "Missing required fields");
    }

    const result = await conversationService.createAgentRun({
      organizationId,
      conversationId,
      messageId,
      steps: steps || [],
      duration,
      status,
      error,
      usage,
    });

    sendResponse(res, 201, true, "Agent run logged successfully", result);
  },
);

// ─── Get Agent Runs (Agent/Admin Dashboard) ─────────────────────────────────────

export const getAgentRuns = asyncHandler(
  async (req: Request, res: Response) => {
    const conversationId = req.params.conversationId as string;
    const orgId = getOrgId(req);

    const runs = await conversationService.getAgentRuns(orgId, conversationId);
    sendResponse(res, 200, true, "Agent runs fetched successfully", runs);
  },
);

export const aiCloseInactiveConversations = asyncHandler(
  async (req: Request, res: Response) => {
    const { inactivityLimitMs } = req.body;
    const result =
      await conversationService.closeInactiveConversations(inactivityLimitMs);
    sendResponse(
      res,
      200,
      true,
      "Inactive conversations scanned and closed",
      result,
    );
  },
);

export const aiGetPendingAnalysisConversations = asyncHandler(
  async (req: Request, res: Response) => {
    const result = await conversationService.getPendingAnalysisConversations();
    sendResponse(
      res,
      200,
      true,
      "Pending analysis conversations fetched successfully",
      result,
    );
  },
);

export const updateContactAssociation = asyncHandler(
  async (req: Request, res: Response) => {
    const conversationId = req.params.conversationId as string;
    const organizationId = getOrgId(req);
    const { name, email, phone, company, tags } = req.body;

    const contact = await conversationService.updateContactAssociation(
      organizationId,
      conversationId,
      { name, email, phone, company, tags },
    );

    if (!contact) {
      return sendError(res, 404, "Conversation not found");
    }

    sendResponse(res, 200, true, "Contact associated successfully", {
      contact,
    });
  },
);

// ─── GET recent conversations ──────────────────────────────────────────────────

export const getRecentConversations = asyncHandler(
  async (req: Request, res: Response) => {
    const userId = (req as AuthenticatedRequest).user.userId;
    const orgId = getOrgId(req);
    const results = await conversationService.getRecentConversations(
      userId,
      orgId,
    );
    sendResponse(
      res,
      200,
      true,
      "Recent conversations fetched successfully",
      results,
    );
  },
);

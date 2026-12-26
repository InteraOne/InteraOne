import { Types } from "mongoose";
import {
  Conversation,
  Message,
  User,
  Membership,
  SystemEvent,
  Ticket,
  Contact,
  Organization,
} from "@shared/models";
import { socketService } from "@sockets/services/socket.service";
import logger from "@shared/core/logger";
import { handoffThread } from "@modules/threads/services/threads-handoff.service";
import { ChannelService } from "@modules/channels/channels.service";
import {
  ListConversationsOptions,
  RouteConversationInput,
} from "./conversation.types";
import { assistQueue } from "@shared/infra/queue";
import { USER_MESSAGE_SOURCES } from "@shared/constants";

const INBOX_QUEUE_CONDITIONS = [
  { channel: "threads" },
  { "metadata.escalatedAt": { $ne: null } },
  { "metadata.pendingEscalation": true },
];

function toAssistMessages(messages: any[]) {
  return messages.map((message) => ({
    role:
      message.metadata?.source === "web" ||
        message.metadata?.source === "ai" ||
        message.senderId === "ai-bot"
        ? "assistant"
        : "user",
    content: message.content,
    senderName: message.metadata?.senderName,
    source: message.metadata?.source,
  }));
}

export class ConversationService {
  /**
   * Get all conversations for an organization (filtered by status/agent)
   */
  async getConversations(
    organizationId: string,
    options: ListConversationsOptions,
  ) {
    const {
      status,
      channel,
      limit = 50,
      offset = 0,
      assignedTo,
      userId,
      aiHandled,
    } = options;

    const filter: any = { organizationId, ...(channel && { channel }) };

    if (aiHandled) {
      // Conversations the AI is handling on its own: nobody assigned and not
      // in the human queue. Read-only visibility for review and auditing.
      filter.assignedTo = null;
      filter.$nor = INBOX_QUEUE_CONDITIONS;
    } else if (assignedTo === null) {
      filter.assignedTo = null;
      filter.$or = INBOX_QUEUE_CONDITIONS;
    } else if (assignedTo) {
      // Specifically requesting conversations for a certain agent
      filter.assignedTo = assignedTo;
    } else {
      // Include assigned conversations and anything visible in the queue.
      filter.$or = [
        { assignedTo: { $ne: null } },
        ...INBOX_QUEUE_CONDITIONS,
      ];
    }

    if (status && status !== "all") filter.status = status;

    const conversations = await Conversation.find(filter)
      .sort({ updatedAt: -1 })
      .limit(Number(limit))
      .skip(Number(offset))
      .lean();

    const conversationIds = conversations.map((c) => c._id);
    const orgIdObj = new Types.ObjectId(organizationId);
    const unreadMessageFilters = conversations.map((conv) => {
      const readAt = userId
        ? (conv.metadata as any)?.agentReads?.[userId]?.lastReadAt
        : null;
      const readDate = readAt ? new Date(readAt) : null;

      return {
        conversationId: conv._id,
        ...(readDate && !Number.isNaN(readDate.getTime())
          ? { createdAt: { $gt: readDate } }
          : {}),
      };
    });

    const [latestMessages, unreadCounts] = await Promise.all([
      Message.aggregate([
        {
          $match: {
            conversationId: { $in: conversationIds },
            organizationId: orgIdObj,
          },
        },
        {
          $sort: { conversationId: 1, createdAt: -1 },
        },
        {
          $group: {
            _id: "$conversationId",
            message: { $first: "$$ROOT" },
          },
        },
      ]),
      Message.aggregate([
        {
          $match: {
            organizationId: orgIdObj,
            "metadata.source": { $in: ["widget", "threads"] },
            ...(unreadMessageFilters.length > 0
              ? { $or: unreadMessageFilters }
              : { conversationId: { $in: [] } }),
          },
        },
        {
          $group: {
            _id: "$conversationId",
            count: { $sum: 1 },
          },
        },
      ]),
    ]);

    const latestMessagesMap = new Map<string, any>(
      latestMessages.map((item) => [item._id.toString(), item.message]),
    );

    const unreadCountsMap = new Map<string, number>(
      unreadCounts.map((item) => [item._id.toString(), item.count]),
    );

    const conversationsWithMeta = conversations.map((conv) => {
      const convIdStr = conv._id.toString();
      const lastMessage = latestMessagesMap.get(convIdStr) || null;
      const unreadCount = unreadCountsMap.get(convIdStr) || 0;
      return {
        ...conv,
        lastMessage,
        unreadCount,
        lastMessageAt: lastMessage?.createdAt || conv.updatedAt,
      };
    });

    return {
      conversations: conversationsWithMeta,
      total: conversations.length,
    };
  }

  /**
   * Get a specific conversation with all messages (validates org ownership)
   */
  async getConversationById(organizationId: string, conversationId: string) {
    const conversation = await Conversation.findOne({
      _id: conversationId,
      organizationId,
    }).lean();
    if (!conversation) return null;

    const messages = await Message.find({ conversationId, organizationId })
      .sort({ createdAt: 1 })
      .lean();
    return { conversation, messages };
  }

  async markConversationRead(
    organizationId: string,
    conversationId: string,
    userId: string,
  ) {
    return Conversation.findOneAndUpdate(
      { _id: conversationId, organizationId },
      {
        $set: {
          [`metadata.agentReads.${userId}.lastReadAt`]: new Date(),
        },
      },
      { returnDocument: "after", timestamps: false },
    ).lean();
  }

  async suggestReply(
    organizationId: string,
    conversationId: string,
    userId: string,
  ) {
    const result = await this.getConversationById(
      organizationId,
      conversationId,
    );
    if (!result) return null;

    const messages = (result.messages || []).slice(-10);
    const requestId = new Types.ObjectId().toString();

    await assistQueue.add("suggest-reply", {
      action: "suggest-reply",
      requestId,
      userId,
      organizationId,
      conversationId,
      payload: {
        messages: toAssistMessages(messages),
      },
    });

    return { requestId };
  }

  async generateNote(
    organizationId: string,
    conversationId: string,
    userId: string,
    fallbackContactName?: string,
  ) {
    const result = await this.getConversationById(
      organizationId,
      conversationId,
    );
    if (!result) return null;

    const contactName =
      result.conversation.metadata?.customer?.name ||
      result.conversation.metadata?.customerName ||
      result.conversation.metadata?.senderName ||
      fallbackContactName;

    const requestId = new Types.ObjectId().toString();

    await assistQueue.add("generate-note", {
      action: "generate-note",
      requestId,
      userId,
      organizationId,
      conversationId,
      payload: {
        contactName,
        messages: toAssistMessages(result.messages || []),
      },
    });

    return { requestId };
  }

  async assistDraft(
    organizationId: string,
    conversationId: string,
    userId: string,
    input: { draft?: string; mode?: "variations" | "reframe" },
  ) {
    const conversation = await Conversation.findOne({
      _id: conversationId,
      organizationId,
    })
      .select("_id organizationId")
      .lean();
    if (!conversation) return null;

    const requestId = new Types.ObjectId().toString();

    await assistQueue.add("draft-assist", {
      action: "draft-assist",
      requestId,
      userId,
      organizationId,
      conversationId,
      payload: {
        draft: input.draft,
        mode: input.mode,
      },
    });

    return { requestId };
  }

  /**
   * Auto-assign conversation to a team/agent within the org.
   * Priority: online agents -> online admins -> null (no one online).
   */
  async autoAssignConversation(
    organizationId: string,
  ): Promise<{ agentId: string | null }> {
    try {
      const onlineStatuses = ["online"];
      const baseFilter = { organizationId, inviteStatus: "accepted" as const };

      const pickLeastBusy = async (
        memberships: any[],
      ): Promise<string | null> => {
        const online = memberships.filter(
          (m) =>
            (m.userId as any)?.isActive &&
            onlineStatuses.includes((m.userId as any)?.status),
        );
        if (online.length === 0) return null;
        const withLoad = await Promise.all(
          online.map(async (m) => {
            const userId = (m.userId as any)._id;
            const load = await Conversation.countDocuments({
              organizationId,
              assignedTo: userId,
              status: { $in: ["open", "pending"] },
            });
            return { agentId: userId.toString(), load };
          }),
        );
        withLoad.sort((a, b) => a.load - b.load);
        return withLoad[0].agentId;
      };

      // 1. Try agents first
      const agentMembers = await Membership.find({
        ...baseFilter,
        role: "agent",
      }).populate("userId", "name email status isActive");
      const agentId = await pickLeastBusy(agentMembers);
      if (agentId) return { agentId };

      // 2. No agents online — try admins
      const adminMembers = await Membership.find({
        ...baseFilter,
        role: "admin",
      }).populate("userId", "name email status isActive");
      const adminId = await pickLeastBusy(adminMembers);
      if (adminId) return { agentId: adminId };

      // 3. No admins online — try owners
      const ownerMembers = await Membership.find({
        ...baseFilter,
        role: "owner",
      }).populate("userId", "name email status isActive");
      const ownerId = await pickLeastBusy(ownerMembers);
      if (ownerId) return { agentId: ownerId };

      logger.warn(
        `[AutoAssign] No online members for org ${organizationId} — skipping assignment`,
      );
      return { agentId: null };
    } catch (error: any) {
      logger.error(`Error in auto-assignment: ${error.message}`);
      return { agentId: null };
    }
  }

  async routeConversation(
    organizationId: string,
    conversationId: string,
    data: RouteConversationInput,
    routedBy: string,
  ) {
    const { agentId, reason } = data;
    const conversation = await Conversation.findOne({
      _id: conversationId,
      organizationId,
    });
    if (!conversation) return { found: false };

    const agent = await User.findById(agentId).select("name email");

    const updatedConversation = await Conversation.findOneAndUpdate(
      { _id: conversationId, organizationId },
      {
        $set: {
          assignedTo: agentId,
          "metadata.routedBy": routedBy,
          "metadata.routedAt": new Date(),
          "metadata.routeReason": reason || "Manual routing",
          "metadata.escalatedAt": new Date(),
          "metadata.escalationReason": reason || "Manual routing",
          "metadata.pendingEscalation": false,
        },
        $addToSet: { participants: agentId },
      },
      { returnDocument: "after" },
    ).populate("assignedTo", "name email");

    // NOTE: Tickets and conversations are independent entities.
    // Routing a conversation does NOT reassign linked tickets.

    return {
      found: true,
      noAgent: false,
      agentNotFound: false,
      updatedConversation,
      selectedAgentId: agentId,
      agentName: agent?.name,
      agentEmail: (agent as any)?.email,
      originalConversation: conversation,
    };
  }


  async updateConversationStatus(
    organizationId: string,
    conversationId: string,
    status: string,
    updatedBy: string,
  ) {
    const validStatuses = ["open", "pending", "closed", "resolved"];
    if (!validStatuses.includes(status)) return { valid: false };

    const conversation = await Conversation.findOneAndUpdate(
      { _id: conversationId, organizationId },
      {
        $set: {
          status,
          "metadata.statusUpdatedBy": updatedBy,
          "metadata.statusUpdatedAt": new Date(),
        },
      },
      { returnDocument: "after" },
    );

    if (!conversation) return { valid: true, found: false };

    // NOTE: Tickets and conversations are independent entities.
    // Changing conversation status does NOT auto-resolve or close linked tickets.

    return { valid: true, found: true, conversation };
  }

  /**
   * Returns the minimal gate fields the AI service needs to check
   * whether it should still process a conversation (is it escalated / assigned?).
   * Used by the AI conversation.cache instead of a direct DB call.
   */
  async getConversationGate(organizationId: string, conversationId: string) {
    const conv = await Conversation.findOne(
      { _id: conversationId, organizationId },
      {
        status: 1,
        channel: 1,
        assignedTo: 1,
        "metadata.escalatedAt": 1,
        "metadata.humanJoinedAt": 1,
      },
    ).lean();

    if (!conv) return null;

    return {
      status: conv.status,
      ...(conv.channel === "threads" && { interactionSource: "threads" }),
      assignedTo: conv.assignedTo?.toString() || null,
      metadata: {
        escalatedAt: conv.metadata?.escalatedAt
          ? new Date(conv.metadata.escalatedAt).toISOString()
          : null,
        humanJoinedAt: conv.metadata?.humanJoinedAt
          ? new Date(conv.metadata.humanJoinedAt).toISOString()
          : null,
      },
    };
  }

  /**
   * Pushes a resolution entry to the conversation's metadata.resolvedQueries array.
   * Called by the AI mark_query_resolved tool via API instead of a direct DB write.
   */
  async markQueryResolved(
    organizationId: string,
    conversationId: string,
    resolutionEntry: Record<string, unknown>,
  ) {
    const resolvedAt = resolutionEntry.resolvedAt
      ? new Date(resolutionEntry.resolvedAt as string)
      : new Date();

    const result = await Conversation.updateOne(
      { _id: conversationId, organizationId },
      {
        $push: { "metadata.resolvedQueries": resolutionEntry },
        $set: {
          "metadata.lastResolvedAt": resolvedAt,
          "metadata.lastResolvedBy": "ai_tool",
        },
      },
    );

    return result.matchedCount > 0;
  }

  /**
   * Fetch recent conversation messages and visitor info for AI memory context.
   */
  async getConversationMemory(
    organizationId: string,
    conversationId: string,
    limit = 10,
  ) {
    const [messages, conversation] = await Promise.all([
      Message.find({ conversationId, organizationId })
        .sort({ createdAt: -1 })
        .limit(limit)
        .lean(),
      Conversation.findOne({ _id: conversationId, organizationId })
        .select("sessionId")
        .lean(),
    ]);

    const memory = messages.reverse().map((m) => ({
      messageId: m._id.toString(),
      role: (USER_MESSAGE_SOURCES as readonly string[]).includes(m.metadata?.source) ? "user" : "assistant",
      content: m.content,
      senderName: m.metadata?.senderName || null,
      timestamp: m.createdAt,
    }));

    let contact = null;
    if (conversation && (conversation as any).sessionId) {
      contact = await Contact.findOne({
        organizationId,
        sessionId: (conversation as any).sessionId,
      }).lean();
    }

    const visitorName =
      contact?.name && contact.name !== "Anonymous User" ? contact.name : null;
    const visitorEmail =
      contact?.email && contact.email !== "anonymous@temp.local"
        ? contact.email
        : null;

    return { memory, visitor: { name: visitorName, email: visitorEmail, phone: contact?.phone || null } };
  }

  /**
   * Save a record of an AI agent run / execution.
   */
  async createAgentRun(payload: {
    organizationId: string;
    conversationId: string;
    messageId: string;
    steps: any[];
    duration: number;
    status: "success" | "failed";
    error?: string;
    usage?: any;
  }) {
    return SystemEvent.create({
      organizationId: payload.organizationId,
      category: "agent_execution",
      eventType: "agent_run",
      conversationId: payload.conversationId,
      messageId: payload.messageId,
      latencyMs: payload.duration,
      success: payload.status === "success",
      error: payload.error,
      tokens: payload.usage
        ? {
          prompt: payload.usage.promptTokens,
          completion: payload.usage.completionTokens,
          total: payload.usage.totalTokens,
        }
        : undefined,
      metadata: {
        steps: payload.steps,
      },
    });
  }

  /**
   * Retrieve all agent run logs for a specific conversation.
   */
  async getAgentRuns(organizationId: string, conversationId: string) {
    const events = await SystemEvent.find({
      organizationId,
      conversationId,
      category: "agent_execution",
      eventType: "agent_run",
    })
      .sort({ createdAt: -1 })
      .lean();

    return events.map((e) => ({
      _id: e._id,
      organizationId: e.organizationId,
      conversationId: e.conversationId,
      messageId: e.messageId,
      steps: e.metadata?.steps || [],
      duration: e.latencyMs || 0,
      status: e.success ? "success" : "failed",
      error: e.error,
      usage: e.tokens
        ? {
          promptTokens: e.tokens.prompt,
          completionTokens: e.tokens.completion,
          totalTokens: e.tokens.total,
        }
        : undefined,
      createdAt: e.createdAt,
      updatedAt: e.createdAt,
    }));
  }

  async closeInactiveConversations(
    inactivityLimitMs = 30 * 60 * 1000,
    batchLimit = 500,
  ): Promise<{ closedCount: number }> {
    const cutoffTime = new Date(Date.now() - inactivityLimitMs);
    const inactiveConversations = await Conversation.find({
      channel: { $ne: "threads" },
      status: { $in: ["open", "pending"] },
      updatedAt: { $lt: cutoffTime },
    })
      .select("_id organizationId")
      .limit(batchLimit)
      .lean();

    let closedCount = 0;
    for (const conv of inactiveConversations) {
      await this.updateConversationStatus(
        conv.organizationId.toString(),
        conv._id.toString(),
        "closed",
        "system_inactivity_worker",
      );
      closedCount++;
    }

    return { closedCount };
  }

  async getPendingAnalysisConversations(): Promise<any[]> {
    const conversations = await Conversation.find({
      status: { $in: ["closed", "resolved"] },
      "metadata.analyzed": { $ne: true },
    })
      .limit(100)
      .lean();

    if (conversations.length === 0) return [];

    const convIds = conversations.map((conv) => conv._id);
    const sessionIds = conversations
      .map((conv) => conv.sessionId)
      .filter((id): id is string => Boolean(id));

    const [allMessages, allContacts] = await Promise.all([
      Message.find({ conversationId: { $in: convIds } })
        .select("organizationId conversationId content metadata.source createdAt")
        .sort({ createdAt: 1 })
        .lean(),
      sessionIds.length > 0
        ? Contact.find({ sessionId: { $in: sessionIds } })
            .select("organizationId sessionId name email phone company")
            .lean()
        : Promise.resolve([]),
    ]);

    const messagesByOrgConv = new Map<string, typeof allMessages>();
    for (const msg of allMessages) {
      const key = `${msg.organizationId.toString()}:${msg.conversationId.toString()}`;
      const list = messagesByOrgConv.get(key);
      if (list) list.push(msg);
      else messagesByOrgConv.set(key, [msg]);
    }

    const contactByOrgSession = new Map<string, (typeof allContacts)[number]>();
    for (const contact of allContacts) {
      if (contact.sessionId) {
        contactByOrgSession.set(
          `${contact.organizationId.toString()}:${contact.sessionId}`,
          contact,
        );
      }
    }

    return conversations.map((conv) => {
      const orgId = conv.organizationId.toString();
      const convId = conv._id.toString();
      const messages = messagesByOrgConv.get(`${orgId}:${convId}`) || [];
      const contact = conv.sessionId
        ? contactByOrgSession.get(`${orgId}:${conv.sessionId}`) || null
        : null;

      return {
        conversationId: convId,
        organizationId: orgId,
        visitor: contact
          ? {
              sessionId: contact.sessionId,
              name: contact.name,
              email: contact.email,
              phone: contact.phone,
              company: contact.company,
            }
          : { sessionId: conv.sessionId },
        messages: messages.map((m) => ({
          role: (USER_MESSAGE_SOURCES as readonly string[]).includes(
            m.metadata?.source,
          )
            ? "user"
            : "assistant",
          content: m.content || "",
        })),
      };
    });
  }

  /**
   * Get recently active/assigned conversations for an agent
   */
  async getRecentConversations(
    userId: string,
    organizationId: string,
  ): Promise<any[]> {
    try {
      // Fetch active conversations for this organization that:
      // - Are assigned to the user OR
      // - Are unassigned and visible in the inbox queue
      // Sorted by updatedAt desc, limited to 10
      const convs = await Conversation.find({
        organizationId,
        status: { $nin: ["closed", "resolved"] },
        $or: [
          { assignedTo: userId },
          {
            assignedTo: null,
            $or: INBOX_QUEUE_CONDITIONS,
          },
        ],
      })
        .sort({ updatedAt: -1 })
        .limit(10)
        .lean();

      if (convs.length === 0) return [];

      const orgObjectId = new Types.ObjectId(organizationId);
      const convIds = convs.map((conv) => conv._id);
      const sessionIds = convs
        .map((conv) => conv.sessionId)
        .filter((id): id is string => Boolean(id));

      const [latestMessages, contacts, tickets] = await Promise.all([
        Message.aggregate<{ _id: Types.ObjectId; content: string }>([
          {
            $match: {
              organizationId: orgObjectId,
              conversationId: { $in: convIds },
            },
          },
          { $sort: { createdAt: -1 } },
          {
            $group: {
              _id: "$conversationId",
              content: { $first: "$content" },
            },
          },
        ]),
        sessionIds.length > 0
          ? Contact.find({ organizationId, sessionId: { $in: sessionIds } })
              .select("sessionId name")
              .lean()
          : Promise.resolve([]),
        Ticket.find({ organizationId, conversationId: { $in: convIds } })
          .select("_id conversationId ticketNumber")
          .lean(),
      ]);

      const lastMessageByConvId = new Map<string, string>();
      for (const msg of latestMessages) {
        lastMessageByConvId.set(msg._id.toString(), msg.content);
      }

      const contactBySession = new Map<string, (typeof contacts)[number]>();
      for (const contact of contacts) {
        if (contact.sessionId) {
          contactBySession.set(contact.sessionId, contact);
        }
      }

      const ticketByConvId = new Map<string, (typeof tickets)[number]>();
      for (const ticket of tickets) {
        if (ticket.conversationId) {
          ticketByConvId.set(ticket.conversationId.toString(), ticket);
        }
      }

      return convs.map((conv) => {
        const convId = conv._id.toString();
        const contact = conv.sessionId
          ? contactBySession.get(conv.sessionId)
          : undefined;
        const linkedTicket = ticketByConvId.get(convId);

        return {
          _id: convId,
          subject: conv.subject || "No Subject",
          visitorName: contact?.name || "Anonymous User",
          channel: conv.channel || conv.metadata?.source || "widget",
          lastMessage: lastMessageByConvId.get(convId) || "",
          openedAt: conv.updatedAt.getTime(),
          status: conv.status,
          ticketId: linkedTicket?._id?.toString() || undefined,
          ticketNumber: linkedTicket?.ticketNumber || undefined,
        };
      });
    } catch (error: any) {
      logger.error(`Error in getRecentConversations: ${error.message}`);
      return [];
    }
  }

  async escalateFromAI(
    organizationId: string,
    conversationId: string,
    options: { reason?: string; agentId?: string; unassigned?: boolean },
  ): Promise<
    | { ok: false; statusCode: number; error: string }
    | { ok: true; message: string; data: Record<string, unknown> }
  > {
    const { reason, agentId, unassigned } = options;

    const conv = await Conversation.findOne({ _id: conversationId, organizationId })
      .select("channel channelId sessionId metadata subject status assignedTo")
      .lean();

    if (!conv) {
      return { ok: false, statusCode: 404, error: "Conversation not found" };
    }

    if (conv.channel === "threads") {
      if (conv.metadata?.thread?.category !== "support") {
        return { ok: false, statusCode: 404, error: "Conversation not found" };
      }
      await handoffThread(
        organizationId,
        conversationId,
        reason || "AI requested the support team",
      );
      return {
        ok: true,
        message: "Escalated to human support",
        data: {
          conversationId,
          assignedAgent: conv.assignedTo?.toString() || null,
          status: conv.status,
        },
      };
    }

    // Enforce the contact gate at the trusted API boundary
    const savedContact = await Contact.findOne({
      organizationId,
      $or: [{ conversationId: conv._id }, { sessionId: conv.sessionId }],
    })
      .select("name email")
      .lean();

    if (
      !savedContact?.name?.trim() ||
      savedContact.name === "Anonymous User" ||
      !savedContact.email ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(savedContact.email)
    ) {
      return {
        ok: false,
        statusCode: 409,
        error:
          "A saved contact with a valid name and email is required before human escalation",
      };
    }

    let bodyText = "";
    if (conv.channel === "email_channel") {
      const organization = await Organization.findById(organizationId)
        .select("name")
        .lean();
      const company = organization?.name || "Support";

      bodyText = `Dear ${savedContact.name},

I've saved your contact details so the right team member can follow up with you.

Your inquiry has been handed to our support team for review.

If you want to continue talking with me, please create a new email instead of replying to this thread. This thread is now connected to a human agent who will continue the conversation; the AI assistant is only available on a new email thread.

If there's anything else I can help you with in the meantime, please don't hesitate to let me know.

Best regards,
the ${company} Team`;
    }

    const notifyChannel = async (messageText: string) => {
      if (!conv.channel || !conv.channelId) return;
      try {
        await ChannelService.sendConversationReply(
          organizationId,
          conversationId,
          messageText,
        );
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : String(err);
        logger.error(
          "[AI Escalate] Failed to send escalation notification to channel:",
          message,
        );
      }
    };

    let resolvedAgentId = agentId;
    if (!unassigned && !resolvedAgentId) {
      const autoAssign = await this.autoAssignConversation(organizationId);
      resolvedAgentId = autoAssign.agentId || undefined;
    }

    // PATH A: Route to an online agent
    if (resolvedAgentId) {
      const result = await this.routeConversation(
        organizationId,
        conversationId,
        { agentId: resolvedAgentId, reason },
        "ai_tool",
      );

      if (!result.found) {
        return { ok: false, statusCode: 404, error: "Conversation not found" };
      }

      await this.updateConversationStatus(
        organizationId,
        conversationId,
        "open",
        "ai_tool",
      );

      if (result.selectedAgentId) {
        try {
          socketService.emitToConversation(
            conversationId,
            "conversation_escalated",
            {
              conversationId,
              reason: reason || "AI escalated this conversation to a human agent",
              agent: {
                id: result.selectedAgentId.toString(),
                name: result.agentName,
                email: result.agentEmail,
              },
            },
          );

          socketService.emitToOrg(organizationId, "conversation_assigned", {
            conversationId,
          });
          socketService.emitToOrg(organizationId, "conversation_escalated", {
            conversationId,
          });
        } catch (err: unknown) {
          const message = err instanceof Error ? err.message : String(err);
          logger.error(`[AI Escalate] Socket emit failed: ${message}`);
        }
      }

      await notifyChannel(
        bodyText ||
          `You are being connected to ${result.agentName || "a support agent"}.`,
      );

      return {
        ok: true,
        message: "Escalated to human agent",
        data: {
          conversationId,
          assignedAgent: result.selectedAgentId?.toString() || null,
          agentName: result.agentName || null,
          status: "open",
        },
      };
    }

    // PATH B: Escalated as Unassigned (no agents online or unassigned requested)
    const supportMsg = new Message({
      organizationId,
      conversationId,
      senderId: "support-team",
      content:
        bodyText || "Your request has been handed to our support team for review.",
      type: "text",
      metadata: {
        senderName: "Support Team",
        senderEmail: "support@interaone.internal",
        source: "system",
      },
    });
    await supportMsg.save();

    await Conversation.findOneAndUpdate(
      { _id: conversationId, organizationId },
      {
        $set: {
          status: "open",
          assignedTo: null,
          "metadata.escalatedAt": new Date(),
          "metadata.escalationReason": reason,
          "metadata.pendingEscalation": false,
        },
      },
    );

    await notifyChannel(bodyText || "Our team will get back to you shortly.");

    socketService.emitToOrg(organizationId, "conversation_pending", {
      conversationId,
      reason: reason || "AI escalated — awaiting agent",
    });
    socketService.emitToConversation(conversationId, "status_updated", {
      conversationId,
      status: "open",
    });
    socketService.emitToConversation(conversationId, "new_message", {
      conversationId,
      message: {
        _id: supportMsg._id,
        senderId: supportMsg.senderId,
        content: supportMsg.content,
        type: supportMsg.type,
        metadata: supportMsg.metadata,
        createdAt: supportMsg.createdAt,
      },
    });

    return {
      ok: true,
      message: "Escalated to human backlog (unassigned)",
      data: {
        conversationId,
        assignedAgent: null,
        agentName: null,
        status: "open",
      },
    };
  }

  async updateContactAssociation(
    organizationId: string,
    conversationId: string,
    input: {
      name?: string;
      email?: string;
      phone?: string;
      company?: string;
      tags?: string[];
    },
  ): Promise<{
    id: string;
    name: string;
    email?: string;
    phone?: string;
    company?: string;
  } | null> {
    const conversation = await Conversation.findOne({
      _id: conversationId,
      organizationId,
    });

    if (!conversation) return null;

    const { name, email, phone, company, tags } = input;
    const sessionId = conversation.sessionId || `conv:${conversationId}`;
    let contact = null;

    if (email && email.trim() !== "") {
      const trimmedEmail = email.trim().toLowerCase();
      contact = await Contact.findOne({
        organizationId,
        email: trimmedEmail,
      });

      if (contact) {
        contact.sessionId = sessionId;
        contact.conversationId = new Types.ObjectId(conversationId);
        if (name) contact.name = name.trim();
        if (phone) contact.phone = phone.trim();
        if (company) contact.company = company.trim();
        if (tags) contact.tags = tags;
        await contact.save();
      }
    }

    if (!contact) {
      contact = await Contact.findOne({
        organizationId,
        sessionId,
      });

      if (contact) {
        if (name) contact.name = name.trim();
        if (email) contact.email = email.trim().toLowerCase();
        if (phone) contact.phone = phone.trim();
        if (company) contact.company = company.trim();
        if (tags) contact.tags = tags;
        await contact.save();
      } else {
        contact = await Contact.create({
          organizationId,
          sessionId,
          conversationId: new Types.ObjectId(conversationId),
          name: name ? name.trim() : "Anonymous User",
          email: email ? email.trim().toLowerCase() : undefined,
          phone: phone ? phone.trim() : undefined,
          company: company ? company.trim() : undefined,
          tags: tags || [],
          source: "agent",
          lastActivityAt: new Date(),
        });
      }
    }

    const conversationUpdate: Record<string, string> = {};
    if (contact.name) conversationUpdate["metadata.senderName"] = contact.name;
    if (contact.email)
      conversationUpdate["metadata.senderEmail"] = contact.email;
    if (contact.phone)
      conversationUpdate["metadata.visitorPhone"] = contact.phone;

    if (Object.keys(conversationUpdate).length > 0) {
      await Conversation.updateOne(
        { _id: conversationId, organizationId },
        { $set: conversationUpdate },
      );
    }

    const contactSummary = {
      id: contact._id.toString(),
      name: contact.name,
      email: contact.email,
      phone: contact.phone,
      company: contact.company,
    };

    try {
      socketService.emitToConversation(conversationId, "conversation_updated", {
        conversationId,
        contact: contactSummary,
      });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      logger.error(`Failed to emit contact update socket: ${message}`);
    }

    return contactSummary;
  }
}

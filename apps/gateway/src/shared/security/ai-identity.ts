import { Contact, Conversation, Ticket } from "@shared/models";
import { Types } from "mongoose";
import { escapeRegex } from "@shared/utils/regex";

const VERIFICATION_TTL_MS = 30 * 60_000;

export async function verifiedAiEmail(organizationId: string, conversationId: string): Promise<string | null> {
  if (!Types.ObjectId.isValid(organizationId) || !Types.ObjectId.isValid(conversationId)) return null;
  const conversation = await Conversation.findOne({ _id: conversationId, organizationId })
    .select("metadata.identityVerification").lean();
  const state = conversation?.metadata?.identityVerification;
  const verifiedAt = new Date(state?.verifiedAt || "").getTime();
  if (!state?.email || state.codeHash || !Number.isFinite(verifiedAt) ||
      verifiedAt > Date.now() || Date.now() - verifiedAt > VERIFICATION_TTL_MS) return null;
  return String(state.email).trim().toLowerCase();
}

export async function authorizedAiTicketId(
  organizationId: string,
  conversationId: string,
  identifier: string,
): Promise<string | null> {
  const email = await verifiedAiEmail(organizationId, conversationId);
  if (!email) return null;
  const normalized = identifier.trim().replace(/^#/, "");
  if (!normalized) return null;
  const filters: Record<string, unknown>[] = [
    { ticketNumber: new RegExp(`^${escapeRegex(normalized)}$`, "i") },
  ];
  if (/^[a-f\d]{24}$/i.test(normalized)) filters.push({ _id: normalized });
  const ticket = await Ticket.findOne({
    organizationId,
    $or: filters,
  }).select("_id contactId metadata.requesterEmail").lean();
  if (!ticket) return null;
  if (String(ticket.metadata?.requesterEmail || "").trim().toLowerCase() === email)
    return ticket._id.toString();
  if (!ticket.contactId) return null;
  return await Contact.exists({ _id: ticket.contactId, organizationId, email })
    ? ticket._id.toString() : null;
}

export async function canAccessAiTicket(organizationId: string, conversationId: string, identifier: string): Promise<boolean> {
  return Boolean(await authorizedAiTicketId(organizationId, conversationId, identifier));
}

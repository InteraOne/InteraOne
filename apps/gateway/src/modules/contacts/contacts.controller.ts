import { Request, Response } from "express";
import config from "@shared/infra/config";
import { AuthenticatedRequest } from "@shared/security/middleware";
import { sendError, sendResponse } from "@shared/core/response";
import { ContactsService } from "./contacts.service";
import { ContactsMetadataService } from "./contacts-metadata.service";
import { verifiedAiEmail } from "@shared/security/ai-identity";

const contactsService = new ContactsService();
const metadataService = new ContactsMetadataService();

function getOrgId(req: Request): string {
  return (req as AuthenticatedRequest).user.activeOrganizationId;
}

export class ContactsController {
  static async listContacts(req: Request, res: Response): Promise<void> {
    try {
      const result = await contactsService.listContacts(getOrgId(req), {
        search: (req.query.q as string) || undefined,
        page: req.query.page ? parseInt(String(req.query.page), 10) : undefined,
        limit: req.query.limit
          ? parseInt(String(req.query.limit), 10)
          : undefined,
        lifecycleStage: (req.query.lifecycleStage as string) || undefined,
        acquisitionSource: (req.query.acquisitionSource as string) || undefined,
        ownerId: (req.query.ownerId as string) || undefined,
        organization: (req.query.organization as string) || undefined,
        customFieldKey: (req.query.customFieldKey as string) || undefined,
        customFieldValue: (req.query.customFieldValue as string) || undefined,
        interactionRange: req.query.interactionRange as "7d" | "30d" | "90d" | "never" | undefined,
        followUp: req.query.followUp as "overdue" | "upcoming" | undefined,
        tags: req.query.tags
          ? String(req.query.tags)
            .split(",")
            .map((tag) => tag.trim())
            .filter(Boolean)
          : undefined,
        activityRange: req.query.activityRange as
          | "24h"
          | "7d"
          | "30d"
          | "90d"
          | undefined,
        conversationRange: req.query.conversationRange as
          | "1-2"
          | "3-10"
          | "10+"
          | undefined,
        sort: req.query.sort as
          | "name"
          | "recent"
          | "conversations"
          | "created"
          | undefined,
      });

      sendResponse(res, 200, true, "Contacts retrieved", {
        contacts: result.contacts,
        total: result.total,
        page: result.page,
        limit: result.limit,
        totalPages: result.totalPages,
      });
    } catch (error: any) {
      sendError(res, error.message === "Contact field not found" ? 400 : 500, error.message || "Failed to list contacts");
    }
  }

  static async getContact(req: Request, res: Response): Promise<void> {
    try {
      const id = String(req.params.id);
      if (!/^[a-f\d]{24}$/i.test(id)) {
        sendError(res, 400, "Invalid contact id");
        return;
      }
      const result = await contactsService.listContacts(getOrgId(req), { contactId: id, limit: 1 });
      if (!result.contacts[0]) {
        sendError(res, 404, "Contact not found");
        return;
      }
      sendResponse(res, 200, true, "Contact retrieved", { contact: result.contacts[0] });
    } catch (error: any) {
      sendError(res, 500, error.message || "Failed to get contact");
    }
  }

  static async createContact(req: Request, res: Response): Promise<void> {
    try {
      const role = (req as AuthenticatedRequest).user.orgRole;
      const source = role === "owner" || role === "admin" ? role : "agent";
      const contact = await contactsService.createContact(
        getOrgId(req),
        req.body,
        source,
      );
      sendResponse(res, 201, true, "Contact created successfully", { contact });
    } catch (error: any) {
      const duplicateEmail = error?.code === 11000 && error?.keyPattern?.email;
      sendError(
        res,
        duplicateEmail ? 409 : 400,
        duplicateEmail
          ? "A contact with this email already exists"
          : error.message || "Failed to create contact",
      );
    }
  }

  static async listContactOwners(req: Request, res: Response): Promise<void> {
    try {
      const owners = await contactsService.listContactOwners(getOrgId(req));
      sendResponse(res, 200, true, "Contact owners retrieved", { owners });
    } catch (error: any) {
      sendError(res, 500, error.message || "Failed to list contact owners");
    }
  }

  static async upsertFromAI(req: Request, res: Response): Promise<void> {
    try {
      const secret = config.security?.aiToolSecret;
      const isDev = (config.app?.env || "development") === "development";

      if (secret) {
        const provided = req.headers["x-ai-tool-secret"];
        if (provided !== secret) {
          sendError(res, 401, "Unauthorized AI tool request");
          return;
        }
      } else if (!isDev) {
        sendError(res, 503, "AI contact tool is not configured");
        return;
      }

      const {
        organizationId,
        conversationId,
        name,
        email,
        phone,
        company,
        tags,
        note,
        sentiment,
        summary,
        topics,
      } = req.body as {
        organizationId?: string;
        conversationId?: string;
        name?: string;
        email?: string;
        phone?: string;
        company?: string;
        tags?: string[];
        note?: string;
        sentiment?: "positive" | "neutral" | "negative";
        summary?: string;
        topics?: string[];
      };

      if (!organizationId || !conversationId) {
        sendError(res, 400, "organizationId and conversationId are required");
        return;
      }

      const result = await contactsService.upsertFromAI({
        organizationId,
        conversationId,
        name,
        email,
        phone,
        company,
        tags,
        note,
        sentiment,
        summary,
        topics,
      });

      sendResponse(res, 200, true, "Contact upserted from AI", {
        contact: result,
      });
    } catch (error: any) {
      sendError(res, 400, error.message || "Failed to upsert contact from AI");
    }
  }

  static async aiSeekContact(req: Request, res: Response): Promise<void> {
    try {
      const { organizationId, conversationId, email } = req.query as Record<
        string,
        string
      >;

      if (!organizationId) {
        sendError(res, 400, "organizationId is required");
        return;
      }
      const verifiedEmail = await verifiedAiEmail(organizationId, conversationId);
      if (!verifiedEmail || (email && email.trim().toLowerCase() !== verifiedEmail)) {
        sendError(res, 404, "Contact not found");
        return;
      }

      const result = await contactsService.listContacts(organizationId, {
        search: verifiedEmail,
        limit: 5,
      });
      const contacts = result.contacts.filter((contact) => contact.email?.toLowerCase() === verifiedEmail);

      const found = contacts.length > 0;
      sendResponse(
        res,
        200,
        true,
        found ? "Contact found" : "No contact found",
        {
          found,
          contact: found ? contacts[0] : null,
          total: contacts.length,
        },
      );
    } catch (error: any) {
      sendError(res, 500, error.message || "Failed to seek contact");
    }
  }

  static async deleteContacts(req: Request, res: Response): Promise<void> {
    try {
      const orgId = getOrgId(req);
      const { ids } = req.body as { ids: string[] };

      const result = await contactsService.deleteContacts(orgId, ids);
      sendResponse(
        res,
        200,
        true,
        `${result.deletedCount} contact(s) deleted`,
        result,
      );
    } catch (error: any) {
      sendError(res, 500, error.message || "Failed to delete contacts");
    }
  }

  static async bulkAddTags(req: Request, res: Response): Promise<void> {
    try {
      const orgId = getOrgId(req);
      const { ids, tags } = req.body as { ids: string[]; tags: string[] };

      const result = await contactsService.bulkAddTags(orgId, ids, tags);
      sendResponse(
        res,
        200,
        true,
        `Tags added to ${result.modifiedCount} contact(s)`,
        result,
      );
    } catch (error: any) {
      sendError(res, 500, error.message || "Failed to add tags to contacts");
    }
  }

  static async addNote(req: Request, res: Response): Promise<void> {
    try {
      const orgId = getOrgId(req);
      const id = req.params.id as string;
      const { content } = req.body as { content: string };
      const author =
        (req as any).user?.name || (req as any).user?.email || "Agent";

      const note = await contactsService.addNote(orgId, id, author, content);
      sendResponse(res, 201, true, "Note added successfully", note);
    } catch (error: any) {
      sendError(res, 500, error.message || "Failed to add note to contact");
    }
  }

  static async updateNote(req: Request, res: Response): Promise<void> {
    try {
      const orgId = getOrgId(req);
      const id = req.params.id as string;
      const noteId = req.params.noteId as string;
      const note = await contactsService.updateNote(orgId, id, noteId, req.body);
      sendResponse(res, 200, true, "Note updated successfully", note);
    } catch (error: any) {
      const notFound = error.message === "Contact note not found";
      sendError(
        res,
        notFound ? 404 : 500,
        error.message || "Failed to update contact note",
      );
    }
  }

  static async deleteNote(req: Request, res: Response): Promise<void> {
    try {
      const orgId = getOrgId(req);
      const id = req.params.id as string;
      const noteId = req.params.noteId as string;

      await contactsService.deleteNote(orgId, id, noteId);
      sendResponse(res, 200, true, "Note deleted successfully");
    } catch (error: any) {
      const notFound = error.message === "Contact note not found";
      sendError(
        res,
        notFound ? 404 : 500,
        error.message || "Failed to delete contact note",
      );
    }
  }

  static async addTimelineItem(req: Request, res: Response): Promise<void> {
    try {
      const author = (req as AuthenticatedRequest).user.email || "Agent";
      const item = await contactsService.addTimelineItem(
        getOrgId(req),
        req.params.id as string,
        author,
        req.body,
      );
      sendResponse(res, 201, true, "Contact file added", item);
    } catch (error: any) {
      sendError(res, 500, error.message || "Failed to add contact file");
    }
  }

  static async addActivity(req: Request, res: Response): Promise<void> {
    try {
      const author = (req as AuthenticatedRequest).user.email || "Agent";
      const item = await contactsService.addActivity(
        getOrgId(req),
        req.params.id as string,
        author,
        req.body,
      );
      sendResponse(res, 201, true, "Activity scheduled", item);
    } catch (error: any) {
      sendError(res, 400, error.message || "Failed to schedule activity");
    }
  }

  static async updateTimelineItem(req: Request, res: Response): Promise<void> {
    try {
      const item = await contactsService.updateTimelineItem(getOrgId(req), req.params.id as string, req.params.itemId as string, req.body.content);
      sendResponse(res, 200, true, "File description updated", item);
    } catch (error: any) {
      sendError(res, error.message === "Contact file not found" ? 404 : 400, error.message || "Failed to update file");
    }
  }

  static async deleteTimelineItem(req: Request, res: Response): Promise<void> {
    try {
      await contactsService.deleteTimelineItem(getOrgId(req), req.params.id as string, req.params.itemId as string);
      sendResponse(res, 200, true, "File deleted");
    } catch (error: any) {
      sendError(res, error.message === "Contact file not found" ? 404 : 400, error.message || "Failed to delete file");
    }
  }

  static async updateActivity(req: Request, res: Response): Promise<void> {
    try {
      const activity = await contactsService.updateActivity(getOrgId(req), req.params.id as string, req.params.activityId as string, req.body);
      sendResponse(res, 200, true, "Activity updated", activity);
    } catch (error: any) {
      sendError(res, error.message === "Contact activity not found" ? 404 : 400, error.message || "Failed to update activity");
    }
  }

  static async deleteActivity(req: Request, res: Response): Promise<void> {
    try {
      await contactsService.deleteTimelineItem(getOrgId(req), req.params.id as string, req.params.activityId as string, "activity");
      sendResponse(res, 200, true, "Activity deleted");
    } catch (error: any) {
      sendError(res, error.message === "Contact activity not found" ? 404 : 400, error.message || "Failed to delete activity");
    }
  }

  static async updateActivityStatus(req: Request, res: Response): Promise<void> {
    try {
      const activity = await contactsService.updateActivityStatus(
        getOrgId(req),
        req.params.id as string,
        req.params.activityId as string,
        req.body.status,
      );
      sendResponse(res, 200, true, "Activity status updated", activity);
    } catch (error: any) {
      const notFound = error.message === "Contact activity not found";
      sendError(res, notFound ? 404 : 400, error.message || "Failed to update activity");
    }
  }

  static async updateInsights(req: Request, res: Response): Promise<void> {
    try {
      const insights = await contactsService.updateInsights(
        getOrgId(req),
        req.params.id as string,
        req.body,
      );
      sendResponse(res, 200, true, "Contact insights updated", insights);
    } catch (error: any) {
      const notFound = error.message === "Contact not found";
      sendError(res, notFound ? 404 : 400, error.message || "Failed to update contact insights");
    }
  }

  static async sendEmail(req: Request, res: Response): Promise<void> {
    try {
      const author = (req as AuthenticatedRequest).user.email || "Agent";
      const item = await contactsService.sendContactEmail(
        getOrgId(req),
        req.params.id as string,
        author,
        req.body,
      );
      sendResponse(res, 201, true, "Email sent successfully", item);
    } catch (error: any) {
      sendError(res, 400, error.message || "Failed to send email");
    }
  }

  static async addTag(req: Request, res: Response): Promise<void> {
    try {
      const orgId = getOrgId(req);
      const id = req.params.id as string;
      const { tag } = req.body as { tag: string };

      const addedTag = await contactsService.addTag(orgId, id, tag);
      sendResponse(res, 201, true, "Tag added successfully", { tag: addedTag });
    } catch (error: any) {
      sendError(res, 500, error.message || "Failed to add tag to contact");
    }
  }

  static async removeTag(req: Request, res: Response): Promise<void> {
    try {
      const orgId = getOrgId(req);
      const id = req.params.id as string;
      const tag = req.params.tag as string;

      await contactsService.removeTag(orgId, id, tag);
      sendResponse(res, 200, true, "Tag removed successfully");
    } catch (error: any) {
      sendError(res, 500, error.message || "Failed to remove tag from contact");
    }
  }

  static async listConflicts(req: Request, res: Response): Promise<void> {
    try {
      const orgId = getOrgId(req);
      const conflicts = await contactsService.listPendingConflicts(orgId);
      sendResponse(
        res,
        200,
        true,
        "Pending conflicts retrieved successfully",
        conflicts,
      );
    } catch (error: any) {
      sendError(
        res,
        500,
        error.message || "Failed to retrieve pending conflicts",
      );
    }
  }

  static async resolveConflict(req: Request, res: Response): Promise<void> {
    try {
      const orgId = getOrgId(req);
      const id = req.params.id as string;
      const { action } = req.body as { action: "apply" | "dismiss" };
      const agentName =
        (req as any).user?.name || (req as any).user?.email || "Agent";

      await contactsService.resolveConflict(orgId, id, action, agentName);
      sendResponse(
        res,
        200,
        true,
        `Conflict ${action === "apply" ? "applied" : "dismissed"} successfully`,
      );
    } catch (error: any) {
      sendError(res, 500, error.message || "Failed to resolve conflict");
    }
  }

  static async updateContact(req: Request, res: Response): Promise<void> {
    try {
      const orgId = getOrgId(req);
      const id = req.params.id as string;
      const result = await contactsService.updateContact(orgId, id, req.body);

      sendResponse(res, 200, true, "Contact updated successfully", {
        contact: result,
      });
    } catch (error: any) {
      const duplicateEmail = error?.code === 11000 && error?.keyPattern?.email;
      const notFound = error.message === "Contact not found";
      sendError(
        res,
        duplicateEmail ? 409 : notFound ? 404 : 400,
        duplicateEmail
          ? "A contact with this email already exists"
          : error.message || "Failed to update contact",
      );
    }
  }

  static async listTags(req: Request, res: Response): Promise<void> {
    try {
      const tags = await metadataService.listTags(getOrgId(req));
      sendResponse(res, 200, true, "Contact tags retrieved", { tags });
    } catch (error: any) {
      sendError(res, 500, error.message || "Failed to list contact tags");
    }
  }

  static async getAiTaggingSettings(req: Request, res: Response): Promise<void> {
    try {
      const settings = await metadataService.getAiTaggingSettings(getOrgId(req));
      sendResponse(res, 200, true, "AI tagging settings retrieved", settings);
    } catch (error: any) {
      sendError(res, 500, error.message || "Failed to retrieve AI tagging settings");
    }
  }

  static async updateAiTaggingLimits(req: Request, res: Response): Promise<void> {
    try {
      const settings = await metadataService.updateAiTaggingLimits(getOrgId(req), req.body);
      sendResponse(res, 200, true, "AI tagging limits updated", settings);
    } catch (error: any) {
      sendError(res, 400, error.message || "Failed to update AI tagging limits");
    }
  }

  static async createTag(req: Request, res: Response): Promise<void> {
    try {
      await metadataService.ensureTags(getOrgId(req), [req.body.name]);
      sendResponse(res, 201, true, "Contact tag created");
    } catch (error: any) {
      sendError(res, 400, error.message || "Failed to create contact tag");
    }
  }

  static async renameTag(req: Request, res: Response): Promise<void> {
    try {
      await metadataService.renameTag(getOrgId(req), String(req.params.name), req.body.name);
      sendResponse(res, 200, true, "Contact tag renamed");
    } catch (error: any) {
      sendError(res, 400, error.message || "Failed to rename contact tag");
    }
  }

  static async deleteTag(req: Request, res: Response): Promise<void> {
    try {
      await metadataService.deleteTag(getOrgId(req), String(req.params.name));
      sendResponse(res, 200, true, "Contact tag deleted");
    } catch (error: any) {
      sendError(res, 400, error.message || "Failed to delete contact tag");
    }
  }

  static async listFields(req: Request, res: Response): Promise<void> {
    try {
      const fields = await metadataService.listFields(getOrgId(req));
      sendResponse(res, 200, true, "Contact fields retrieved", { fields });
    } catch (error: any) {
      sendError(res, 500, error.message || "Failed to list contact fields");
    }
  }

  static async createField(req: Request, res: Response): Promise<void> {
    try {
      const field = await metadataService.createField(getOrgId(req), req.body);
      sendResponse(res, 201, true, "Contact field created", { field });
    } catch (error: any) {
      sendError(res, 400, error.message || "Failed to create contact field");
    }
  }

  static async updateField(req: Request, res: Response): Promise<void> {
    try {
      const field = await metadataService.updateField(getOrgId(req), String(req.params.key), req.body);
      sendResponse(res, 200, true, "Contact field updated", { field });
    } catch (error: any) {
      sendError(res, 400, error.message || "Failed to update contact field");
    }
  }

  static async deleteField(req: Request, res: Response): Promise<void> {
    try {
      await metadataService.deleteField(getOrgId(req), String(req.params.key));
      sendResponse(res, 200, true, "Contact field deleted");
    } catch (error: any) {
      sendError(res, 400, error.message || "Failed to delete contact field");
    }
  }
}

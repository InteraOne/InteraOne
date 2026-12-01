import { Router } from "express";
import {
  authenticate,
  resolveOrganization,
  requireRole,
  validateRequest,
  validateAiSecret,
} from "@shared/security/middleware";
import { ContactsController } from "./contacts.controller";
import { contactsSchema } from "./contacts.schema";

const router = Router();

// ─── AI-Internal Routes (x-ai-tool-secret, no JWT) ──────────────────────────

// Seek contact by email/phone/name

/**
 * @openapi
 * /contacts/ai/seek:
 *   get:
 *     summary: Search for a contact from AI context
 *     tags:
 *       - Contacts
 *     parameters:
 *       - in: header
 *         name: x-ai-tool-secret
 *         required: true
 *         schema:
 *           type: string
 *       - in: query
 *         name: email
 *         schema:
 *           type: string
 *       - in: query
 *         name: phone
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Contact details found and returned
 *       404:
 *         description: Contact not found
 */
router.get("/ai/seek", validateAiSecret, ContactsController.aiSeekContact);

// Internal endpoint called by AI tool (authenticated by shared secret header).

/**
 * @openapi
 * /contacts/ai/upsert:
 *   post:
 *     summary: Upsert contact details from AI context
 *     tags:
 *       - Contacts
 *     parameters:
 *       - in: header
 *         name: x-ai-tool-secret
 *         required: true
 *         schema:
 *           type: string
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - email
 *               - name
 *             properties:
 *               email:
 *                 type: string
 *               name:
 *                 type: string
 *               phone:
 *                 type: string
 *     responses:
 *       200:
 *         description: Contact upserted successfully
 */
router.post(
  "/ai/upsert",
  validateAiSecret,
  validateRequest(contactsSchema.upsertFromAI),
  ContactsController.upsertFromAI,
);

// ─── Agent UI Routes (JWT required) ─────────────────────────────────────────

router.use(authenticate);
router.use(resolveOrganization);

router.get("/tag-catalog", requireRole("agent"), ContactsController.listTags);
router.get("/tag-catalog/ai-settings", requireRole("admin"), ContactsController.getAiTaggingSettings);
router.patch("/tag-catalog/ai-settings", validateRequest(contactsSchema.aiTaggingLimits), requireRole("admin"), ContactsController.updateAiTaggingLimits);
router.post("/tag-catalog", validateRequest(contactsSchema.createTag), requireRole("admin"), ContactsController.createTag);
router.patch("/tag-catalog/:name", validateRequest(contactsSchema.renameTag), requireRole("admin"), ContactsController.renameTag);
router.delete("/tag-catalog/:name", requireRole("admin"), ContactsController.deleteTag);

router.get("/field-definitions", requireRole("agent"), ContactsController.listFields);
router.post("/field-definitions", validateRequest(contactsSchema.createField), requireRole("admin"), ContactsController.createField);
router.patch("/field-definitions/:key", validateRequest(contactsSchema.updateField), requireRole("admin"), ContactsController.updateField);
router.delete("/field-definitions/:key", requireRole("admin"), ContactsController.deleteField);

/**
 * @openapi
 * /contacts:
 *   get:
 *     summary: Retrieve list of contacts for the organization
 *     tags:
 *       - Contacts
 *     security:
 *       - BearerAuth: []
 *     parameters:
 *       - in: query
 *         name: page
 *         schema:
 *           type: integer
 *       - in: query
 *         name: limit
 *         schema:
 *           type: integer
 *     responses:
 *       200:
 *         description: Successfully retrieved list of contacts
 */
router.get(
  "/",
  validateRequest(contactsSchema.listContactsQuery, "query"),
  requireRole("agent"),
  ContactsController.listContacts,
);

router.post(
  "/",
  validateRequest(contactsSchema.createContact),
  requireRole("agent"),
  ContactsController.createContact,
);

router.get(
  "/owners",
  requireRole("agent"),
  ContactsController.listContactOwners,
);

router.delete(
  "/",
  validateRequest(contactsSchema.deleteContacts),
  requireRole("agent"),
  ContactsController.deleteContacts,
);

router.post(
  "/tags",
  validateRequest(contactsSchema.bulkAddTags),
  requireRole("agent"),
  ContactsController.bulkAddTags,
);

router.post(
  "/:id/notes",
  validateRequest(contactsSchema.addNote),
  requireRole("agent"),
  ContactsController.addNote,
);

router.patch(
  "/:id/notes/:noteId",
  validateRequest(contactsSchema.updateNote),
  requireRole("agent"),
  ContactsController.updateNote,
);

router.delete(
  "/:id/notes/:noteId",
  requireRole("agent"),
  ContactsController.deleteNote,
);

router.post(
  "/:id/timeline",
  validateRequest(contactsSchema.addTimelineItem),
  requireRole("agent"),
  ContactsController.addTimelineItem,
);

router.patch(
  "/:id/timeline/:itemId",
  validateRequest(contactsSchema.updateTimelineItem),
  requireRole("agent"),
  ContactsController.updateTimelineItem,
);

router.delete(
  "/:id/timeline/:itemId",
  requireRole("agent"),
  ContactsController.deleteTimelineItem,
);

router.post(
  "/:id/activities",
  validateRequest(contactsSchema.addActivity),
  requireRole("agent"),
  ContactsController.addActivity,
);

router.patch(
  "/:id/activities/:activityId/status",
  validateRequest(contactsSchema.updateActivityStatus),
  requireRole("agent"),
  ContactsController.updateActivityStatus,
);

router.patch(
  "/:id/activities/:activityId",
  validateRequest(contactsSchema.updateActivity),
  requireRole("agent"),
  ContactsController.updateActivity,
);

router.delete(
  "/:id/activities/:activityId",
  requireRole("agent"),
  ContactsController.deleteActivity,
);

router.patch(
  "/:id/insights",
  validateRequest(contactsSchema.updateInsights),
  requireRole("agent"),
  ContactsController.updateInsights,
);

router.post(
  "/:id/email",
  validateRequest(contactsSchema.sendContactEmail),
  requireRole("agent"),
  ContactsController.sendEmail,
);

router.post(
  "/:id/tags",
  validateRequest(contactsSchema.addTag),
  requireRole("agent"),
  ContactsController.addTag,
);

router.delete(
  "/:id/tags/:tag",
  requireRole("agent"),
  ContactsController.removeTag,
);

router.get(
  "/conflicts",
  requireRole("agent"),
  ContactsController.listConflicts,
);

router.post(
  "/conflicts/:id/resolve",
  validateRequest(contactsSchema.resolveConflict),
  requireRole("agent"),
  ContactsController.resolveConflict,
);

router.get("/:id", requireRole("agent"), ContactsController.getContact);

router.patch(
  "/:id",
  validateRequest(contactsSchema.updateContact),
  requireRole("agent"),
  ContactsController.updateContact,
);

export default router;

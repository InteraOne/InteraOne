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

/**
 * @openapi
 * /contacts/ai/seek:
 *   get:
 *     summary: Search for a contact from AI context
 *     description: Looks up an existing contact by email, phone, or name for the AI agent tool layer.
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

/**
 * @openapi
 * /contacts/ai/upsert:
 *   post:
 *     summary: Upsert contact details from AI context
 *     description: Creates or updates a contact from AI conversation context, recording conflict proposals when existing fields differ.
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
 *               - organizationId
 *               - conversationId
 *             properties:
 *               organizationId:
 *                 type: string
 *               conversationId:
 *                 type: string
 *               email:
 *                 type: string
 *               name:
 *                 type: string
 *               phone:
 *                 type: string
 *               company:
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

/**
 * @openapi
 * /contacts/tag-catalog:
 *   get:
 *     summary: List contact tag catalog
 *     description: Retrieves all managed contact tags defined in the active organization.
 *     tags:
 *       - Contacts
 *     security:
 *       - BearerAuth: []
 *     responses:
 *       200:
 *         description: Contact tag catalog retrieved
 */
router.get("/tag-catalog", requireRole("agent"), ContactsController.listTags);

/**
 * @openapi
 * /contacts/tag-catalog/ai-settings:
 *   get:
 *     summary: Get AI contact tagging settings
 *     description: Retrieves AI auto-tagging limits and rules for the active organization (admin role required).
 *     tags:
 *       - Contacts
 *     security:
 *       - BearerAuth: []
 *     responses:
 *       200:
 *         description: AI tagging settings retrieved
 */
router.get("/tag-catalog/ai-settings", requireRole("admin"), ContactsController.getAiTaggingSettings);

/**
 * @openapi
 * /contacts/tag-catalog/ai-settings:
 *   patch:
 *     summary: Update AI contact tagging settings
 *     description: Updates AI auto-tagging limits for the active organization (admin role required).
 *     tags:
 *       - Contacts
 *     security:
 *       - BearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *     responses:
 *       200:
 *         description: AI tagging settings updated
 */
router.patch("/tag-catalog/ai-settings", validateRequest(contactsSchema.aiTaggingLimits), requireRole("admin"), ContactsController.updateAiTaggingLimits);

/**
 * @openapi
 * /contacts/tag-catalog:
 *   post:
 *     summary: Create a contact tag in the catalog
 *     description: Adds a new reusable tag to the organization's contact tag catalog (admin role required).
 *     tags:
 *       - Contacts
 *     security:
 *       - BearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - name
 *             properties:
 *               name:
 *                 type: string
 *               color:
 *                 type: string
 *     responses:
 *       201:
 *         description: Contact tag created
 */
router.post("/tag-catalog", validateRequest(contactsSchema.createTag), requireRole("admin"), ContactsController.createTag);

/**
 * @openapi
 * /contacts/tag-catalog/{name}:
 *   patch:
 *     summary: Rename a contact tag
 *     description: Renames an existing catalog tag and updates references across contacts (admin role required).
 *     tags:
 *       - Contacts
 *     security:
 *       - BearerAuth: []
 *     parameters:
 *       - in: path
 *         name: name
 *         required: true
 *         schema:
 *           type: string
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *     responses:
 *       200:
 *         description: Contact tag renamed
 */
router.patch("/tag-catalog/:name", validateRequest(contactsSchema.renameTag), requireRole("admin"), ContactsController.renameTag);

/**
 * @openapi
 * /contacts/tag-catalog/{name}:
 *   delete:
 *     summary: Delete a contact tag
 *     description: Removes a tag from the organization catalog and unassigns it from contacts (admin role required).
 *     tags:
 *       - Contacts
 *     security:
 *       - BearerAuth: []
 *     parameters:
 *       - in: path
 *         name: name
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Contact tag deleted
 */
router.delete("/tag-catalog/:name", requireRole("admin"), ContactsController.deleteTag);

/**
 * @openapi
 * /contacts/field-definitions:
 *   get:
 *     summary: List custom contact field definitions
 *     description: Retrieves all custom metadata field schemas configured for contacts in the active organization.
 *     tags:
 *       - Contacts
 *     security:
 *       - BearerAuth: []
 *     responses:
 *       200:
 *         description: Field definitions retrieved
 */
router.get("/field-definitions", requireRole("agent"), ContactsController.listFields);

/**
 * @openapi
 * /contacts/field-definitions:
 *   post:
 *     summary: Create a custom contact field definition
 *     description: Defines a new custom field for contacts in the active organization (admin role required).
 *     tags:
 *       - Contacts
 *     security:
 *       - BearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *     responses:
 *       201:
 *         description: Field definition created
 */
router.post("/field-definitions", validateRequest(contactsSchema.createField), requireRole("admin"), ContactsController.createField);

/**
 * @openapi
 * /contacts/field-definitions/{key}:
 *   patch:
 *     summary: Update a custom contact field definition
 *     description: Updates label, options, or metadata for a custom contact field (admin role required).
 *     tags:
 *       - Contacts
 *     security:
 *       - BearerAuth: []
 *     parameters:
 *       - in: path
 *         name: key
 *         required: true
 *         schema:
 *           type: string
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *     responses:
 *       200:
 *         description: Field definition updated
 */
router.patch("/field-definitions/:key", validateRequest(contactsSchema.updateField), requireRole("admin"), ContactsController.updateField);

/**
 * @openapi
 * /contacts/field-definitions/{key}:
 *   delete:
 *     summary: Delete a custom contact field definition
 *     description: Removes a custom field definition from the organization (admin role required).
 *     tags:
 *       - Contacts
 *     security:
 *       - BearerAuth: []
 *     parameters:
 *       - in: path
 *         name: key
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Field definition deleted
 */
router.delete("/field-definitions/:key", requireRole("admin"), ContactsController.deleteField);

/**
 * @openapi
 * /contacts:
 *   get:
 *     summary: List contacts
 *     description: Retrieves paginated contacts for the organization with filtering by search query, lifecycle stage, owner, tags, custom fields, and date ranges.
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
 *       - in: query
 *         name: q
 *         schema:
 *           type: string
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

/**
 * @openapi
 * /contacts:
 *   post:
 *     summary: Create a contact
 *     description: Creates a new contact record in the active organization.
 *     tags:
 *       - Contacts
 *     security:
 *       - BearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               name:
 *                 type: string
 *               email:
 *                 type: string
 *               phone:
 *                 type: string
 *               company:
 *                 type: string
 *     responses:
 *       201:
 *         description: Contact created successfully
 */
router.post(
  "/",
  validateRequest(contactsSchema.createContact),
  requireRole("agent"),
  ContactsController.createContact,
);

/**
 * @openapi
 * /contacts/owners:
 *   get:
 *     summary: List assignable contact owners
 *     description: Returns organization members eligible to be assigned as contact owners.
 *     tags:
 *       - Contacts
 *     security:
 *       - BearerAuth: []
 *     responses:
 *       200:
 *         description: Contact owners retrieved
 */
router.get(
  "/owners",
  requireRole("agent"),
  ContactsController.listContactOwners,
);

/**
 * @openapi
 * /contacts:
 *   delete:
 *     summary: Bulk delete contacts
 *     description: Deletes one or more contacts by ID in the active organization.
 *     tags:
 *       - Contacts
 *     security:
 *       - BearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - contactIds
 *             properties:
 *               contactIds:
 *                 type: array
 *                 items:
 *                   type: string
 *     responses:
 *       200:
 *         description: Contacts deleted successfully
 */
router.delete(
  "/",
  validateRequest(contactsSchema.deleteContacts),
  requireRole("agent"),
  ContactsController.deleteContacts,
);

/**
 * @openapi
 * /contacts/tags:
 *   post:
 *     summary: Bulk add tags to contacts
 *     description: Applies one or more tags to multiple contacts simultaneously.
 *     tags:
 *       - Contacts
 *     security:
 *       - BearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - contactIds
 *               - tags
 *             properties:
 *               contactIds:
 *                 type: array
 *                 items:
 *                   type: string
 *               tags:
 *                 type: array
 *                 items:
 *                   type: string
 *     responses:
 *       200:
 *         description: Tags added to contacts
 */
router.post(
  "/tags",
  validateRequest(contactsSchema.bulkAddTags),
  requireRole("agent"),
  ContactsController.bulkAddTags,
);

/**
 * @openapi
 * /contacts/{id}/notes:
 *   post:
 *     summary: Add a note to a contact
 *     description: Appends an internal note to the specified contact.
 *     tags:
 *       - Contacts
 *     security:
 *       - BearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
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
 *               - content
 *             properties:
 *               content:
 *                 type: string
 *     responses:
 *       201:
 *         description: Note added to contact
 */
router.post(
  "/:id/notes",
  validateRequest(contactsSchema.addNote),
  requireRole("agent"),
  ContactsController.addNote,
);

/**
 * @openapi
 * /contacts/{id}/notes/{noteId}:
 *   patch:
 *     summary: Update a contact note
 *     description: Updates the text or pinned flag on an existing contact note.
 *     tags:
 *       - Contacts
 *     security:
 *       - BearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *       - in: path
 *         name: noteId
 *         required: true
 *         schema:
 *           type: string
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *     responses:
 *       200:
 *         description: Contact note updated
 */
router.patch(
  "/:id/notes/:noteId",
  validateRequest(contactsSchema.updateNote),
  requireRole("agent"),
  ContactsController.updateNote,
);

/**
 * @openapi
 * /contacts/{id}/notes/{noteId}:
 *   delete:
 *     summary: Delete a contact note
 *     description: Removes a note from the specified contact.
 *     tags:
 *       - Contacts
 *     security:
 *       - BearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *       - in: path
 *         name: noteId
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Contact note deleted
 */
router.delete(
  "/:id/notes/:noteId",
  requireRole("agent"),
  ContactsController.deleteNote,
);

/**
 * @openapi
 * /contacts/{id}/timeline:
 *   post:
 *     summary: Add a timeline item to a contact
 *     description: Appends a note, attachment, or event item to the contact timeline.
 *     tags:
 *       - Contacts
 *     security:
 *       - BearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *     responses:
 *       201:
 *         description: Timeline item added
 */
router.post(
  "/:id/timeline",
  validateRequest(contactsSchema.addTimelineItem),
  requireRole("agent"),
  ContactsController.addTimelineItem,
);

/**
 * @openapi
 * /contacts/{id}/timeline/{itemId}:
 *   patch:
 *     summary: Update a contact timeline item
 *     description: Edits an existing item on the contact timeline.
 *     tags:
 *       - Contacts
 *     security:
 *       - BearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *       - in: path
 *         name: itemId
 *         required: true
 *         schema:
 *           type: string
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *     responses:
 *       200:
 *         description: Timeline item updated
 */
router.patch(
  "/:id/timeline/:itemId",
  validateRequest(contactsSchema.updateTimelineItem),
  requireRole("agent"),
  ContactsController.updateTimelineItem,
);

/**
 * @openapi
 * /contacts/{id}/timeline/{itemId}:
 *   delete:
 *     summary: Delete a contact timeline item
 *     description: Removes an entry from the contact timeline.
 *     tags:
 *       - Contacts
 *     security:
 *       - BearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *       - in: path
 *         name: itemId
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Timeline item deleted
 */
router.delete(
  "/:id/timeline/:itemId",
  requireRole("agent"),
  ContactsController.deleteTimelineItem,
);

/**
 * @openapi
 * /contacts/{id}/activities:
 *   post:
 *     summary: Add an activity to a contact
 *     description: Schedules or logs a call, meeting, email, or task activity on the contact.
 *     tags:
 *       - Contacts
 *     security:
 *       - BearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *     responses:
 *       201:
 *         description: Contact activity created
 */
router.post(
  "/:id/activities",
  validateRequest(contactsSchema.addActivity),
  requireRole("agent"),
  ContactsController.addActivity,
);

/**
 * @openapi
 * /contacts/{id}/activities/{activityId}/status:
 *   patch:
 *     summary: Update a contact activity status
 *     description: Marks a contact activity as pending, completed, or cancelled.
 *     tags:
 *       - Contacts
 *     security:
 *       - BearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *       - in: path
 *         name: activityId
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
 *               - status
 *             properties:
 *               status:
 *                 type: string
 *     responses:
 *       200:
 *         description: Activity status updated
 */
router.patch(
  "/:id/activities/:activityId/status",
  validateRequest(contactsSchema.updateActivityStatus),
  requireRole("agent"),
  ContactsController.updateActivityStatus,
);

/**
 * @openapi
 * /contacts/{id}/activities/{activityId}:
 *   patch:
 *     summary: Update a contact activity
 *     description: Edits details of an existing contact activity.
 *     tags:
 *       - Contacts
 *     security:
 *       - BearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *       - in: path
 *         name: activityId
 *         required: true
 *         schema:
 *           type: string
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *     responses:
 *       200:
 *         description: Activity updated
 */
router.patch(
  "/:id/activities/:activityId",
  validateRequest(contactsSchema.updateActivity),
  requireRole("agent"),
  ContactsController.updateActivity,
);

/**
 * @openapi
 * /contacts/{id}/activities/{activityId}:
 *   delete:
 *     summary: Delete a contact activity
 *     description: Deletes an activity from the contact timeline.
 *     tags:
 *       - Contacts
 *     security:
 *       - BearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *       - in: path
 *         name: activityId
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Activity deleted
 */
router.delete(
  "/:id/activities/:activityId",
  requireRole("agent"),
  ContactsController.deleteActivity,
);

/**
 * @openapi
 * /contacts/{id}/insights:
 *   patch:
 *     summary: Update contact AI insights
 *     description: Updates summary, sentiment, or topic insights stored on a contact.
 *     tags:
 *       - Contacts
 *     security:
 *       - BearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *     responses:
 *       200:
 *         description: Contact insights updated
 */
router.patch(
  "/:id/insights",
  validateRequest(contactsSchema.updateInsights),
  requireRole("agent"),
  ContactsController.updateInsights,
);

/**
 * @openapi
 * /contacts/{id}/email:
 *   post:
 *     summary: Send an email to a contact
 *     description: Dispatches an outbound email to the contact through the organization's verified email channel.
 *     tags:
 *       - Contacts
 *     security:
 *       - BearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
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
 *               - subject
 *               - body
 *             properties:
 *               subject:
 *                 type: string
 *               body:
 *                 type: string
 *     responses:
 *       200:
 *         description: Email sent to contact
 */
router.post(
  "/:id/email",
  validateRequest(contactsSchema.sendContactEmail),
  requireRole("agent"),
  ContactsController.sendEmail,
);

/**
 * @openapi
 * /contacts/{id}/tags:
 *   post:
 *     summary: Add a tag to a contact
 *     description: Assigns a tag to the specified contact.
 *     tags:
 *       - Contacts
 *     security:
 *       - BearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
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
 *               - tag
 *             properties:
 *               tag:
 *                 type: string
 *     responses:
 *       200:
 *         description: Tag added to contact
 */
router.post(
  "/:id/tags",
  validateRequest(contactsSchema.addTag),
  requireRole("agent"),
  ContactsController.addTag,
);

/**
 * @openapi
 * /contacts/{id}/tags/{tag}:
 *   delete:
 *     summary: Remove a tag from a contact
 *     description: Unassigns a specific tag from the contact.
 *     tags:
 *       - Contacts
 *     security:
 *       - BearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *       - in: path
 *         name: tag
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Tag removed from contact
 */
router.delete(
  "/:id/tags/:tag",
  requireRole("agent"),
  ContactsController.removeTag,
);

/**
 * @openapi
 * /contacts/conflicts:
 *   get:
 *     summary: List pending contact data conflicts
 *     description: Retrieves unresolved contact field update conflicts proposed by AI conversations.
 *     tags:
 *       - Contacts
 *     security:
 *       - BearerAuth: []
 *     responses:
 *       200:
 *         description: Pending conflicts retrieved
 */
router.get(
  "/conflicts",
  requireRole("agent"),
  ContactsController.listConflicts,
);

/**
 * @openapi
 * /contacts/conflicts/{id}/resolve:
 *   post:
 *     summary: Resolve a contact data conflict
 *     description: Accepts or rejects a proposed contact field update conflict.
 *     tags:
 *       - Contacts
 *     security:
 *       - BearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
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
 *               - action
 *             properties:
 *               action:
 *                 type: string
 *                 enum: [accept, reject]
 *     responses:
 *       200:
 *         description: Conflict resolved
 */
router.post(
  "/conflicts/:id/resolve",
  validateRequest(contactsSchema.resolveConflict),
  requireRole("agent"),
  ContactsController.resolveConflict,
);

/**
 * @openapi
 * /contacts/{id}:
 *   get:
 *     summary: Get a contact by ID
 *     description: Retrieves full profile, linked conversations, timeline, notes, activities, and conflicts for a contact.
 *     tags:
 *       - Contacts
 *     security:
 *       - BearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Contact retrieved successfully
 *       404:
 *         description: Contact not found
 */
router.get("/:id", requireRole("agent"), ContactsController.getContact);

/**
 * @openapi
 * /contacts/{id}:
 *   patch:
 *     summary: Update a contact
 *     description: Updates contact fields, owner, account link, lifecycle stage, or custom fields.
 *     tags:
 *       - Contacts
 *     security:
 *       - BearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *     responses:
 *       200:
 *         description: Contact updated successfully
 *       404:
 *         description: Contact not found
 */
router.patch(
  "/:id",
  validateRequest(contactsSchema.updateContact),
  requireRole("agent"),
  ContactsController.updateContact,
);

export default router;

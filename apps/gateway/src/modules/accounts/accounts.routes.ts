import { Router } from "express";
import {
  authenticate,
  requireRole,
  resolveOrganization,
  validateRequest,
} from "@shared/security/middleware";
import { AccountsController } from "./accounts.controller";
import { accountsSchema } from "./accounts.schema";

const router = Router();
router.use(authenticate, resolveOrganization, requireRole("agent"));

/**
 * @openapi
 * /accounts:
 *   get:
 *     summary: List CRM accounts
 *     description: Lists CRM accounts (organizations) in the active workspace with optional search, lifecycle stage, owner, and pagination filters. Also mounted at /crm/organizations.
 *     tags:
 *       - Accounts
 *     security:
 *       - BearerAuth: []
 *     parameters:
 *       - in: query
 *         name: search
 *         schema:
 *           type: string
 *       - in: query
 *         name: lifecycleStage
 *         schema:
 *           type: string
 *       - in: query
 *         name: ownerId
 *         schema:
 *           type: string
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
 *         description: Accounts retrieved successfully
 *       401:
 *         description: Unauthorized
 */
router.get(
  "/",
  validateRequest(accountsSchema.list, "query"),
  AccountsController.list,
);

/**
 * @openapi
 * /accounts:
 *   post:
 *     summary: Create a CRM account
 *     description: Creates a new CRM account in the active organization.
 *     tags:
 *       - Accounts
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
 *               domain:
 *                 type: string
 *               website:
 *                 type: string
 *               industry:
 *                 type: string
 *               lifecycleStage:
 *                 type: string
 *     responses:
 *       201:
 *         description: Account created successfully
 *       400:
 *         description: Validation error
 */
router.post(
  "/",
  validateRequest(accountsSchema.create),
  AccountsController.create,
);

/**
 * @openapi
 * /accounts/{id}:
 *   get:
 *     summary: Get a CRM account by ID
 *     description: Retrieves full details, linked contacts, deals, notes, and timeline for a CRM account.
 *     tags:
 *       - Accounts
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
 *         description: Account retrieved successfully
 *       404:
 *         description: Account not found
 */
router.get("/:id", AccountsController.get);

/**
 * @openapi
 * /accounts/{id}:
 *   patch:
 *     summary: Update a CRM account
 *     description: Updates fields, ownership, tags, or custom fields on a CRM account.
 *     tags:
 *       - Accounts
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
 *         description: Account updated successfully
 *       404:
 *         description: Account not found
 */
router.patch(
  "/:id",
  validateRequest(accountsSchema.update),
  AccountsController.update,
);

/**
 * @openapi
 * /accounts/{id}/notes:
 *   post:
 *     summary: Add a note to a CRM account
 *     description: Appends an internal note to the specified CRM account.
 *     tags:
 *       - Accounts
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
 *         description: Note added successfully
 *       404:
 *         description: Account not found
 */
router.post(
  "/:id/notes",
  validateRequest(accountsSchema.addNote),
  AccountsController.addNote,
);

/**
 * @openapi
 * /accounts/{id}/notes/{noteId}:
 *   patch:
 *     summary: Update a note on a CRM account
 *     description: Updates the content or pinned state of an existing note on a CRM account.
 *     tags:
 *       - Accounts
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
 *         description: Note updated successfully
 *       404:
 *         description: Account or note not found
 */
router.patch(
  "/:id/notes/:noteId",
  validateRequest(accountsSchema.updateNote),
  AccountsController.updateNote,
);

/**
 * @openapi
 * /accounts/{id}/notes/{noteId}:
 *   delete:
 *     summary: Delete a note from a CRM account
 *     description: Removes an internal note from the specified CRM account.
 *     tags:
 *       - Accounts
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
 *         description: Note deleted successfully
 *       404:
 *         description: Account or note not found
 */
router.delete("/:id/notes/:noteId", AccountsController.deleteNote);

/**
 * @openapi
 * /accounts/{id}/activities:
 *   post:
 *     summary: Add an activity to a CRM account
 *     description: Schedules or logs a call, meeting, email, or task activity on a CRM account.
 *     tags:
 *       - Accounts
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
 *         description: Activity created successfully
 *       404:
 *         description: Account not found
 */
router.post(
  "/:id/activities",
  validateRequest(accountsSchema.addActivity),
  AccountsController.addActivity,
);

/**
 * @openapi
 * /accounts/{id}/activities/{activityId}:
 *   patch:
 *     summary: Update an activity on a CRM account
 *     description: Edits details of an existing activity on a CRM account.
 *     tags:
 *       - Accounts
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
 *         description: Activity updated successfully
 *       404:
 *         description: Account or activity not found
 */
router.patch(
  "/:id/activities/:activityId",
  validateRequest(accountsSchema.updateActivity),
  AccountsController.updateActivity,
);

/**
 * @openapi
 * /accounts/{id}/activities/{activityId}/status:
 *   patch:
 *     summary: Update an account activity status
 *     description: Marks an account activity as pending, completed, or cancelled.
 *     tags:
 *       - Accounts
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
 *         description: Activity status updated successfully
 *       404:
 *         description: Account or activity not found
 */
router.patch(
  "/:id/activities/:activityId/status",
  validateRequest(accountsSchema.updateActivityStatus),
  AccountsController.updateActivityStatus,
);

/**
 * @openapi
 * /accounts/{id}/activities/{activityId}:
 *   delete:
 *     summary: Delete an activity from a CRM account
 *     description: Deletes an activity record from the specified CRM account.
 *     tags:
 *       - Accounts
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
 *         description: Activity deleted successfully
 *       404:
 *         description: Account or activity not found
 */
router.delete("/:id/activities/:activityId", AccountsController.deleteActivity);

/**
 * @openapi
 * /accounts/{id}/timeline:
 *   post:
 *     summary: Add a timeline item to a CRM account
 *     description: Records a note, file attachment, or custom event on the account timeline.
 *     tags:
 *       - Accounts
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
 *         description: Timeline item created successfully
 *       404:
 *         description: Account not found
 */
router.post(
  "/:id/timeline",
  validateRequest(accountsSchema.addTimelineItem),
  AccountsController.addTimelineItem,
);

/**
 * @openapi
 * /accounts/{id}/timeline/{itemId}:
 *   patch:
 *     summary: Update a timeline item on a CRM account
 *     description: Updates an existing timeline entry on the specified CRM account.
 *     tags:
 *       - Accounts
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
 *         description: Timeline item updated successfully
 *       404:
 *         description: Account or timeline item not found
 */
router.patch(
  "/:id/timeline/:itemId",
  validateRequest(accountsSchema.updateTimelineItem),
  AccountsController.updateTimelineItem,
);

/**
 * @openapi
 * /accounts/{id}/timeline/{itemId}:
 *   delete:
 *     summary: Delete a timeline item from a CRM account
 *     description: Deletes an entry from the CRM account timeline.
 *     tags:
 *       - Accounts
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
 *         description: Timeline item deleted successfully
 *       404:
 *         description: Account or timeline item not found
 */
router.delete("/:id/timeline/:itemId", AccountsController.deleteTimelineItem);

export default router;

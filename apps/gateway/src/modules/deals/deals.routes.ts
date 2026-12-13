import { Router } from "express";
import {
  authenticate,
  requireRole,
  resolveOrganization,
  validateRequest,
} from "@shared/security/middleware";
import { DealsController } from "./deals.controller";
import { dealsSchema } from "./deals.schema";

const router = Router();
router.use(authenticate, resolveOrganization, requireRole("agent"));

/**
 * @openapi
 * /deals/pipeline:
 *   get:
 *     summary: Get the sales pipeline configuration
 *     description: Retrieves ordered stages and colors for the active organization's deals pipeline.
 *     tags:
 *       - Deals
 *     security:
 *       - BearerAuth: []
 *     responses:
 *       200:
 *         description: Pipeline configuration retrieved successfully
 *       401:
 *         description: Unauthorized
 */
router.get("/pipeline", DealsController.getPipeline);

/**
 * @openapi
 * /deals/pipeline:
 *   put:
 *     summary: Update the sales pipeline configuration
 *     description: Replaces stages, order, and colors for the organization's sales pipeline (admin role required).
 *     tags:
 *       - Deals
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
 *         description: Pipeline configuration updated successfully
 *       403:
 *         description: Admin role required
 */
router.put(
  "/pipeline",
  requireRole("admin"),
  validateRequest(dealsSchema.updatePipeline),
  DealsController.updatePipeline,
);

/**
 * @openapi
 * /deals:
 *   get:
 *     summary: List deals
 *     description: Retrieves all active deals in the current organization ordered by pipeline stage and position.
 *     tags:
 *       - Deals
 *     security:
 *       - BearerAuth: []
 *     responses:
 *       200:
 *         description: Deals retrieved successfully
 */
router.get("/", DealsController.list);

/**
 * @openapi
 * /deals:
 *   post:
 *     summary: Create a deal
 *     description: Creates a new deal in the active organization's sales pipeline.
 *     tags:
 *       - Deals
 *     security:
 *       - BearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - title
 *             properties:
 *               title:
 *                 type: string
 *               value:
 *                 type: number
 *               currency:
 *                 type: string
 *               stage:
 *                 type: string
 *     responses:
 *       201:
 *         description: Deal created successfully
 *       400:
 *         description: Validation error
 */
router.post("/", validateRequest(dealsSchema.create), DealsController.create);

/**
 * @openapi
 * /deals/{id}:
 *   patch:
 *     summary: Update a deal
 *     description: Updates core fields, associations, or custom fields on an existing deal.
 *     tags:
 *       - Deals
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
 *         description: Deal updated successfully
 *       404:
 *         description: Deal not found
 */
router.patch(
  "/:id",
  validateRequest(dealsSchema.update),
  DealsController.update,
);

/**
 * @openapi
 * /deals/{id}:
 *   delete:
 *     summary: Delete a deal
 *     description: Permanently removes a deal and recalculates linked contact follow-up dates.
 *     tags:
 *       - Deals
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
 *         description: Deal deleted successfully
 *       404:
 *         description: Deal not found
 */
router.delete("/:id", DealsController.remove);

/**
 * @openapi
 * /deals/{id}/stage:
 *   patch:
 *     summary: Update a deal's pipeline stage
 *     description: Moves a deal to another pipeline stage and records a stage-change activity.
 *     tags:
 *       - Deals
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
 *               - stage
 *             properties:
 *               stage:
 *                 type: string
 *     responses:
 *       200:
 *         description: Deal stage updated successfully
 *       404:
 *         description: Deal not found
 */
router.patch(
  "/:id/stage",
  validateRequest(dealsSchema.updateStage),
  DealsController.updateStage,
);

/**
 * @openapi
 * /deals/{id}/color:
 *   patch:
 *     summary: Update a deal card color
 *     description: Sets the visual highlight color for a deal card on the pipeline board.
 *     tags:
 *       - Deals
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
 *               - color
 *             properties:
 *               color:
 *                 type: string
 *     responses:
 *       200:
 *         description: Deal color updated successfully
 *       404:
 *         description: Deal not found
 */
router.patch(
  "/:id/color",
  validateRequest(dealsSchema.updateColor),
  DealsController.updateColor,
);

/**
 * @openapi
 * /deals/{id}/priority:
 *   patch:
 *     summary: Update a deal priority
 *     description: Updates the priority level (1 to 3) of a deal.
 *     tags:
 *       - Deals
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
 *               - priority
 *             properties:
 *               priority:
 *                 type: integer
 *                 enum: [1, 2, 3]
 *     responses:
 *       200:
 *         description: Deal priority updated successfully
 *       404:
 *         description: Deal not found
 */
router.patch(
  "/:id/priority",
  validateRequest(dealsSchema.updatePriority),
  DealsController.updatePriority,
);

/**
 * @openapi
 * /deals/{id}/move:
 *   patch:
 *     summary: Move and reorder a deal on the pipeline board
 *     description: Moves a deal to a target stage and index position, reindexing cards in that stage.
 *     tags:
 *       - Deals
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
 *               - stage
 *               - position
 *             properties:
 *               stage:
 *                 type: string
 *               position:
 *                 type: integer
 *     responses:
 *       200:
 *         description: Deal moved successfully
 *       404:
 *         description: Deal not found
 */
router.patch(
  "/:id/move",
  validateRequest(dealsSchema.move),
  DealsController.move,
);

/**
 * @openapi
 * /deals/{id}/next-action:
 *   patch:
 *     summary: Update a deal's next action
 *     description: Sets the next-action summary text displayed on a deal.
 *     tags:
 *       - Deals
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
 *               - nextAction
 *             properties:
 *               nextAction:
 *                 type: string
 *     responses:
 *       200:
 *         description: Next action updated successfully
 *       404:
 *         description: Deal not found
 */
router.patch(
  "/:id/next-action",
  validateRequest(dealsSchema.updateNextAction),
  DealsController.updateNextAction,
);

/**
 * @openapi
 * /deals/{id}/activities:
 *   post:
 *     summary: Add an activity to a deal
 *     description: Logs a planned follow-up or note activity on a deal.
 *     tags:
 *       - Deals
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
 *               dueAt:
 *                 type: string
 *                 format: date-time
 *               category:
 *                 type: string
 *     responses:
 *       201:
 *         description: Activity recorded successfully
 *       404:
 *         description: Deal not found
 */
router.post(
  "/:id/activities",
  validateRequest(dealsSchema.addActivity),
  DealsController.addActivity,
);

/**
 * @openapi
 * /deals/{id}/activities/{activityId}/complete:
 *   patch:
 *     summary: Complete a deal activity
 *     description: Marks a planned deal activity as completed and updates linked contact follow-up state.
 *     tags:
 *       - Deals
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
 *         description: Activity completed successfully
 *       404:
 *         description: Deal or activity not found
 */
router.patch(
  "/:id/activities/:activityId/complete",
  DealsController.completeActivity,
);

/**
 * @openapi
 * /deals/{id}/activities/{activityId}:
 *   patch:
 *     summary: Update a deal activity
 *     description: Updates content, due date, duration, category, or custom fields on a deal activity.
 *     tags:
 *       - Deals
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
 *         description: Deal or activity not found
 */
router.patch(
  "/:id/activities/:activityId",
  validateRequest(dealsSchema.updateActivity),
  DealsController.updateActivity,
);

/**
 * @openapi
 * /deals/{id}/activities/{activityId}:
 *   delete:
 *     summary: Delete a deal activity
 *     description: Removes an activity from a deal.
 *     tags:
 *       - Deals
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
 *         description: Deal or activity not found
 */
router.delete("/:id/activities/:activityId", DealsController.deleteActivity);

export default router;

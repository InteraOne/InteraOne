import { Router } from "express";
import {
  authenticate,
  requireRole,
  resolveOrganization,
  validateAiSecret,
  validateRequest,
} from "@shared/security/middleware";
import { CustomActionsController } from "./custom-actions.controller";
import { customActionsSchema } from "./custom-actions.schema";

export const customActionsRouter = Router();

/**
 * @openapi
 * /actions/ai/tools:
 *   post:
 *     summary: List enabled custom action tools for an AI conversation
 *     description: Internal endpoint called by apps/agent to retrieve tenant-scoped custom actions available for the given conversation context.
 *     tags:
 *       - Custom Actions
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
 *     responses:
 *       200:
 *         description: Available custom actions retrieved
 *       401:
 *         description: Unauthorized AI tool request
 */
customActionsRouter.post(
  "/ai/tools",
  validateAiSecret,
  validateRequest(customActionsSchema.agentContext),
  CustomActionsController.agentTools,
);

/**
 * @openapi
 * /actions/ai/execute:
 *   post:
 *     summary: Execute a custom action from AI agent context
 *     description: Internal endpoint called by apps/agent to invoke an enabled custom HTTP action or handle visitor approval confirmation.
 *     tags:
 *       - Custom Actions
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
 *               actionId:
 *                 type: string
 *               arguments:
 *                 type: object
 *     responses:
 *       200:
 *         description: Custom action execution result returned
 *       401:
 *         description: Unauthorized AI tool request
 */
customActionsRouter.post(
  "/ai/execute",
  validateAiSecret,
  validateRequest(customActionsSchema.agentExecute),
  CustomActionsController.agentExecute,
);

customActionsRouter.use(authenticate, resolveOrganization, requireRole("admin"));

/**
 * @openapi
 * /actions/import:
 *   post:
 *     summary: Import custom actions from an OpenAPI specification
 *     description: Parses an OpenAPI 3.x or Swagger 2.0 JSON/YAML specification and previews or imports actions for the organization.
 *     tags:
 *       - Custom Actions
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
 *         description: OpenAPI specification imported successfully
 *       400:
 *         description: Invalid OpenAPI specification
 */
customActionsRouter.post(
  "/import",
  validateRequest(customActionsSchema.import),
  CustomActionsController.import,
);

/**
 * @openapi
 * /actions:
 *   get:
 *     summary: List custom actions
 *     description: Retrieves all configured custom HTTP actions for the active organization.
 *     tags:
 *       - Custom Actions
 *     security:
 *       - BearerAuth: []
 *     responses:
 *       200:
 *         description: Custom actions retrieved successfully
 */
customActionsRouter.get("/", CustomActionsController.list);

/**
 * @openapi
 * /actions:
 *   post:
 *     summary: Create a custom action
 *     description: Creates a new custom HTTP action with encrypted credentials and parameter schema.
 *     tags:
 *       - Custom Actions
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
 *         description: Custom action created successfully
 *       400:
 *         description: Validation error
 */
customActionsRouter.post(
  "/",
  validateRequest(customActionsSchema.create),
  CustomActionsController.create,
);

/**
 * @openapi
 * /actions/bulk/status:
 *   put:
 *     summary: Bulk enable or disable custom actions
 *     description: Updates the enabled status of multiple custom actions in the active organization.
 *     tags:
 *       - Custom Actions
 *     security:
 *       - BearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - actionIds
 *               - enabled
 *             properties:
 *               actionIds:
 *                 type: array
 *                 items:
 *                   type: string
 *               enabled:
 *                 type: boolean
 *     responses:
 *       200:
 *         description: Custom actions status updated successfully
 */
customActionsRouter.put(
  "/bulk/status",
  validateRequest(customActionsSchema.bulkStatus),
  CustomActionsController.bulkStatus,
);

/**
 * @openapi
 * /actions/bulk:
 *   delete:
 *     summary: Bulk delete custom actions
 *     description: Permanently deletes multiple custom actions by ID in the active organization.
 *     tags:
 *       - Custom Actions
 *     security:
 *       - BearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - actionIds
 *             properties:
 *               actionIds:
 *                 type: array
 *                 items:
 *                   type: string
 *     responses:
 *       200:
 *         description: Custom actions deleted successfully
 */
customActionsRouter.delete(
  "/bulk",
  validateRequest(customActionsSchema.bulkDelete),
  CustomActionsController.bulkRemove,
);

/**
 * @openapi
 * /actions/{actionId}:
 *   get:
 *     summary: Get a custom action by ID
 *     description: Retrieves configuration details (with redacted credentials) for a custom action.
 *     tags:
 *       - Custom Actions
 *     security:
 *       - BearerAuth: []
 *     parameters:
 *       - in: path
 *         name: actionId
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Custom action retrieved successfully
 *       404:
 *         description: Custom action not found
 */
customActionsRouter.get(
  "/:actionId",
  validateRequest(customActionsSchema.params, "params"),
  CustomActionsController.get,
);

/**
 * @openapi
 * /actions/{actionId}:
 *   put:
 *     summary: Update a custom action
 *     description: Updates configuration, parameters, audience, or credentials for a custom action.
 *     tags:
 *       - Custom Actions
 *     security:
 *       - BearerAuth: []
 *     parameters:
 *       - in: path
 *         name: actionId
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
 *         description: Custom action updated successfully
 *       404:
 *         description: Custom action not found
 */
customActionsRouter.put(
  "/:actionId",
  validateRequest(customActionsSchema.params, "params"),
  validateRequest(customActionsSchema.update),
  CustomActionsController.update,
);

/**
 * @openapi
 * /actions/{actionId}:
 *   delete:
 *     summary: Delete a custom action
 *     description: Permanently removes a custom action from the active organization.
 *     tags:
 *       - Custom Actions
 *     security:
 *       - BearerAuth: []
 *     parameters:
 *       - in: path
 *         name: actionId
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Custom action deleted successfully
 *       404:
 *         description: Custom action not found
 */
customActionsRouter.delete(
  "/:actionId",
  validateRequest(customActionsSchema.params, "params"),
  CustomActionsController.remove,
);

/**
 * @openapi
 * /actions/{actionId}/test:
 *   post:
 *     summary: Test-execute a custom action
 *     description: Runs a sandboxed test invocation of a custom action using supplied test arguments.
 *     tags:
 *       - Custom Actions
 *     security:
 *       - BearerAuth: []
 *     parameters:
 *       - in: path
 *         name: actionId
 *         required: true
 *         schema:
 *           type: string
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               arguments:
 *                 type: object
 *     responses:
 *       200:
 *         description: Test execution result returned
 *       404:
 *         description: Custom action not found
 */
customActionsRouter.post(
  "/:actionId/test",
  validateRequest(customActionsSchema.params, "params"),
  validateRequest(customActionsSchema.test),
  CustomActionsController.test,
);

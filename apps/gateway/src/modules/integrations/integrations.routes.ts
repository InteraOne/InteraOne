import { Router } from "express";
import {
  authenticate,
  requireRole,
  resolveOrganization,
  validateAiSecret,
  validateRequest,
} from "@shared/security/middleware";
import { IntegrationsController } from "./integrations.controller";
import { integrationsSchema } from "./integrations.schema";

export const integrationsRouter = Router();

/**
 * @openapi
 * /integrations/ai/session:
 *   post:
 *     summary: Create or reuse a tenant-scoped Composio AI tool session
 *     description: Internal endpoint called by apps/agent to obtain native Composio tool definitions scoped to the organization's enabled integrations and policies.
 *     tags:
 *       - Integrations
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
 *               channel:
 *                 type: string
 *     responses:
 *       200:
 *         description: Composio tool session returned
 *       401:
 *         description: Unauthorized AI tool request
 */
integrationsRouter.post(
  "/ai/session",
  validateAiSecret,
  validateRequest(integrationsSchema.agentSession),
  IntegrationsController.agentSession,
);

/**
 * @openapi
 * /integrations/ai/session/execute:
 *   post:
 *     summary: Execute a Composio integration tool within an AI session
 *     description: Internal endpoint called by apps/agent to execute a policy-checked Composio tool or resolve a pending approval.
 *     tags:
 *       - Integrations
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
 *               - sessionId
 *               - toolSlug
 *             properties:
 *               organizationId:
 *                 type: string
 *               sessionId:
 *                 type: string
 *               toolSlug:
 *                 type: string
 *               arguments:
 *                 type: object
 *     responses:
 *       200:
 *         description: Integration tool execution result returned
 *       401:
 *         description: Unauthorized AI tool request
 */
integrationsRouter.post(
  "/ai/session/execute",
  validateAiSecret,
  validateRequest(integrationsSchema.agentExecute),
  IntegrationsController.agentExecute,
);

integrationsRouter.use(authenticate, resolveOrganization, requireRole("admin"));

/**
 * @openapi
 * /integrations/catalog:
 *   get:
 *     summary: List available integration toolkits
 *     description: Retrieves the catalog of supported third-party toolkits with connection and policy status for the active organization.
 *     tags:
 *       - Integrations
 *     security:
 *       - BearerAuth: []
 *     parameters:
 *       - in: query
 *         name: search
 *         schema:
 *           type: string
 *       - in: query
 *         name: category
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Integration catalog retrieved successfully
 */
integrationsRouter.get(
  "/catalog",
  validateRequest(integrationsSchema.catalogQuery, "query"),
  IntegrationsController.catalog,
);

/**
 * @openapi
 * /integrations/catalog/{toolkit}:
 *   get:
 *     summary: Get integration toolkit details
 *     description: Retrieves available tools, risk classifications, and active policy for a specific toolkit slug.
 *     tags:
 *       - Integrations
 *     security:
 *       - BearerAuth: []
 *     parameters:
 *       - in: path
 *         name: toolkit
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Toolkit details retrieved successfully
 *       404:
 *         description: Toolkit not found
 */
integrationsRouter.get(
  "/catalog/:toolkit",
  validateRequest(integrationsSchema.toolkitParams, "params"),
  IntegrationsController.toolkit,
);

/**
 * @openapi
 * /integrations/{toolkit}/policy:
 *   put:
 *     summary: Update tool execution policy for a toolkit
 *     description: Configures enabled status, allowed tools, and approval requirements for a connected toolkit.
 *     tags:
 *       - Integrations
 *     security:
 *       - BearerAuth: []
 *     parameters:
 *       - in: path
 *         name: toolkit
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
 *         description: Toolkit policy updated successfully
 */
integrationsRouter.put(
  "/:toolkit/policy",
  validateRequest(integrationsSchema.toolkitParams, "params"),
  validateRequest(integrationsSchema.updatePolicy),
  IntegrationsController.updatePolicy,
);

/**
 * @openapi
 * /integrations/connections:
 *   get:
 *     summary: List active integration connections
 *     description: Retrieves all connected third-party accounts for the active organization.
 *     tags:
 *       - Integrations
 *     security:
 *       - BearerAuth: []
 *     responses:
 *       200:
 *         description: Integration connections retrieved successfully
 */
integrationsRouter.get("/connections", IntegrationsController.listConnections);

/**
 * @openapi
 * /integrations/{toolkit}/connect:
 *   post:
 *     summary: Create an authorization link for a toolkit
 *     description: Initiates an OAuth/Composio connection flow and returns the redirect URL for the requested toolkit.
 *     tags:
 *       - Integrations
 *     security:
 *       - BearerAuth: []
 *     parameters:
 *       - in: path
 *         name: toolkit
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Authorization URL created successfully
 */
integrationsRouter.post(
  "/:toolkit/connect",
  validateRequest(integrationsSchema.toolkitParams, "params"),
  IntegrationsController.connect,
);

/**
 * @openapi
 * /integrations/{toolkit}/connection-status:
 *   get:
 *     summary: Check toolkit connection status
 *     description: Polls and synchronizes the OAuth connection status for the specified toolkit.
 *     tags:
 *       - Integrations
 *     security:
 *       - BearerAuth: []
 *     parameters:
 *       - in: path
 *         name: toolkit
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Connection status retrieved successfully
 */
integrationsRouter.get(
  "/:toolkit/connection-status",
  validateRequest(integrationsSchema.toolkitParams, "params"),
  IntegrationsController.status,
);

/**
 * @openapi
 * /integrations/connections/{connectionId}:
 *   delete:
 *     summary: Disconnect an integration connection
 *     description: Revokes and removes a connected third-party integration account from the active organization.
 *     tags:
 *       - Integrations
 *     security:
 *       - BearerAuth: []
 *     parameters:
 *       - in: path
 *         name: connectionId
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Integration disconnected successfully
 *       404:
 *         description: Connection not found
 */
integrationsRouter.delete(
  "/connections/:connectionId",
  validateRequest(integrationsSchema.connectionParams, "params"),
  IntegrationsController.disconnect,
);

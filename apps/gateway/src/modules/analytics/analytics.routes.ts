import { Router } from "express";
import { AnalyticsController } from "./analytics.controller";
import { authenticate, resolveOrganization, requireRole } from "@shared/security/middleware";

const analyticsRouter = Router();

// Ensure user is authenticated and belongs to the organization
analyticsRouter.use(authenticate, resolveOrganization);

/**
 * @openapi
 * /analytics/summary:
 *   get:
 *     summary: Retrieve organization analytics summary
 *     description: Returns high-level conversation, message, and resolution metrics for the active organization.
 *     tags:
 *       - Analytics
 *     security:
 *       - BearerAuth: []
 *     parameters:
 *       - in: query
 *         name: days
 *         schema:
 *           type: integer
 *     responses:
 *       200:
 *         description: Analytics summary retrieved successfully
 *       401:
 *         description: Unauthorized
 */
analyticsRouter.get("/summary", requireRole("agent"), AnalyticsController.getSummary);

/**
 * @openapi
 * /analytics/trends:
 *   get:
 *     summary: Retrieve organization analytics trends
 *     description: Returns time-series conversation and message volume trends for the active organization.
 *     tags:
 *       - Analytics
 *     security:
 *       - BearerAuth: []
 *     parameters:
 *       - in: query
 *         name: days
 *         schema:
 *           type: integer
 *     responses:
 *       200:
 *         description: Analytics trends retrieved successfully
 *       401:
 *         description: Unauthorized
 */
analyticsRouter.get("/trends", requireRole("agent"), AnalyticsController.getTrends);

/**
 * @openapi
 * /analytics/agent/stats:
 *   get:
 *     summary: Retrieve performance stats for the authenticated agent
 *     description: Returns assigned conversation counts, waiting counts, daily activity, and response time metrics for the current agent.
 *     tags:
 *       - Analytics
 *     security:
 *       - BearerAuth: []
 *     responses:
 *       200:
 *         description: Agent analytics retrieved successfully
 *       401:
 *         description: Unauthorized
 */
analyticsRouter.get("/agent/stats", requireRole("agent"), AnalyticsController.getAgentStats);

/**
 * @openapi
 * /analytics/owner/summary:
 *   get:
 *     summary: Retrieve owner summary analytics dashboard data
 *     tags:
 *       - Analytics
 *     security:
 *       - BearerAuth: []
 *     responses:
 *       200:
 *         description: Analytics summary data retrieved successfully
 *       401:
 *         description: Unauthorized
 */
analyticsRouter.get("/owner/summary", requireRole("admin"), AnalyticsController.getOwnerSummary);

/**
 * @openapi
 * /analytics/owner/trends:
 *   get:
 *     summary: Retrieve owner analytics trend metrics over time
 *     tags:
 *       - Analytics
 *     security:
 *       - BearerAuth: []
 *     responses:
 *       200:
 *         description: Analytics trends metrics data retrieved successfully
 *       401:
 *         description: Unauthorized
 */
analyticsRouter.get("/owner/trends", requireRole("admin"), AnalyticsController.getOwnerTrends);

export { analyticsRouter };

import { timingSafeEqual } from "crypto";
import { Request, Response, NextFunction } from "express";
import config from "@shared/infra/config";
import { sendError } from "@shared/core/response";

function isMatchingSecret(provided: string, expected: string): boolean {
  const a = Buffer.from(provided, "utf8");
  const b = Buffer.from(expected, "utf8");
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

/**
 * Middleware: validates the x-ai-tool-secret header.
 *
 * Used to secure all AI-internal endpoints that are called from apps/agent tools.
 * Set AI_TOOL_SECRET in both apps/gateway and apps/agent .env to the same value.
 */
export const validateAiSecret = (req: Request, res: Response, next: NextFunction): void => {
  const secret = config.security?.aiToolSecret;
  const isDev = (config.app?.env || "development") === "development";

  if (!secret) {
    if (isDev) {
      // In dev, allow through if secret is not configured
      next();
      return;
    }
    sendError(res, 503, "AI tool secret is not configured");
    return;
  }

  const provided = req.headers["x-ai-tool-secret"];
  if (typeof provided !== "string" || !isMatchingSecret(provided, secret)) {
    sendError(res, 401, "Unauthorized AI tool request");
    return;
  }

  next();
};

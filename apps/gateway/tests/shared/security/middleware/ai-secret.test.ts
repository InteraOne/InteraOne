import { describe, it, expect, vi, beforeEach } from "vitest";
import type { Request, Response, NextFunction } from "express";

const mockConfig = vi.hoisted(() => ({
  app: { env: "production" },
  security: { aiToolSecret: "super-secret-token" as string | undefined },
}));

vi.mock("@shared/infra/config", () => ({
  default: mockConfig,
}));

import { validateAiSecret } from "@shared/security/middleware/ai-secret";

describe("validateAiSecret middleware", () => {
  let res: { status: ReturnType<typeof vi.fn>; json: ReturnType<typeof vi.fn> };
  let next: NextFunction;

  beforeEach(() => {
    mockConfig.app.env = "production";
    mockConfig.security.aiToolSecret = "super-secret-token";
    res = {
      status: vi.fn().mockReturnThis(),
      json: vi.fn().mockReturnThis(),
    };
    next = vi.fn();
  });

  it("allows requests with the matching x-ai-tool-secret header", () => {
    const req = {
      headers: { "x-ai-tool-secret": "super-secret-token" },
    } as unknown as Request;

    validateAiSecret(req, res as unknown as Response, next);

    expect(next).toHaveBeenCalledTimes(1);
    expect(res.status).not.toHaveBeenCalled();
  });

  it("rejects missing, wrong-length, or mismatched secrets with 401", () => {
    for (const header of [undefined, "short", "super-secret-tokeX"]) {
      vi.clearAllMocks();
      const req = {
        headers: header !== undefined ? { "x-ai-tool-secret": header } : {},
      } as unknown as Request;

      validateAiSecret(req, res as unknown as Response, next);

      expect(next).not.toHaveBeenCalled();
      expect(res.status).toHaveBeenCalledWith(401);
    }
  });

  it("returns 503 in production when AI_TOOL_SECRET is unset", () => {
    mockConfig.security.aiToolSecret = undefined;
    const req = { headers: {} } as unknown as Request;

    validateAiSecret(req, res as unknown as Response, next);

    expect(next).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(503);
  });

  it("allows through in development when AI_TOOL_SECRET is unset", () => {
    mockConfig.app.env = "development";
    mockConfig.security.aiToolSecret = undefined;
    const req = { headers: {} } as unknown as Request;

    validateAiSecret(req, res as unknown as Response, next);

    expect(next).toHaveBeenCalledTimes(1);
  });
});

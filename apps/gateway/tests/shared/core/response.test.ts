import { describe, it, expect, vi } from "vitest";
import type { Response } from "express";
import { sendResponse, sendSuccess } from "@shared/core/response";

describe("response helpers", () => {
  const createRes = () => {
    const res = {
      status: vi.fn(),
      json: vi.fn(),
    };
    res.status.mockReturnValue(res);
    res.json.mockReturnValue(res);
    return res;
  };

  it("preserves falsy data values (0, false, empty string, null)", () => {
    for (const value of [0, false, "", null]) {
      const res = createRes();
      sendResponse(res as unknown as Response, 200, true, "OK", value);
      expect(res.json).toHaveBeenCalledWith({
        success: true,
        message: "OK",
        data: value,
      });

      const res2 = createRes();
      sendSuccess(res2 as unknown as Response, value, "OK");
      expect(res2.json).toHaveBeenCalledWith({
        success: true,
        message: "OK",
        data: value,
      });
    }
  });

  it("omits data when undefined", () => {
    const res = createRes();
    sendResponse(res as unknown as Response, 200, true, "OK");
    expect(res.json).toHaveBeenCalledWith({
      success: true,
      message: "OK",
    });
  });
});

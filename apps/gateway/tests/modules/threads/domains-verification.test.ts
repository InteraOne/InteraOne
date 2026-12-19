import { afterEach, describe, expect, it, vi } from "vitest";
import { resolveCname, resolveTxt } from "dns/promises";
import config from "@shared/infra/config";
import logger from "@shared/core/logger";
import { ThreadDomain } from "@shared/models";
import {
  checkCnameRouting,
  checkTxtOwnership,
  verifyDomain,
} from "@modules/threads/services/threads-domain.service";

vi.mock("dns/promises", () => ({
  resolveTxt: vi.fn(),
  resolveCname: vi.fn(),
}));

const hostname = "support.example.com";
const name = `_interaone-challenge.${hostname}`;
const token = "interaone-verification=example";
const domainId = "507f1f77bcf86cd799439011";
const originalApiUrl = config.app.apiUrl;

afterEach(() => {
  vi.restoreAllMocks();
  vi.mocked(resolveTxt).mockReset();
  vi.mocked(resolveCname).mockReset();
  config.app.apiUrl = originalApiUrl;
});

async function verifyWithTxt(recordsOrError: string[][] | { code: string }) {
  config.app.apiUrl = "https://portals.interaone.test";
  const save = vi.fn(async () => undefined);
  const domain = {
    hostname,
    verificationToken: token,
    status: "pending_dns",
    tlsStatus: "pending",
    save,
  };
  vi.spyOn(ThreadDomain, "findOne").mockReturnValue(
    Promise.resolve(domain) as any,
  );
  if (Array.isArray(recordsOrError)) {
    vi.mocked(resolveTxt).mockResolvedValue(recordsOrError);
  } else {
    vi.mocked(resolveTxt).mockRejectedValue(
      Object.assign(new Error("DNS lookup failed"), recordsOrError),
    );
  }
  vi.mocked(resolveCname).mockResolvedValue(["portals.interaone.test"]);
  await verifyDomain("507f1f77bcf86cd799439012", domainId);
  expect(resolveTxt).toHaveBeenCalledWith(name);
  expect(save).toHaveBeenCalled();
  return domain as typeof domain & {
    ownershipCheckStatus: string;
    routingCheckStatus: string;
    lastError: string;
  };
}

describe("Threads domain DNS verification", () => {
  it("accepts a token split across one TXT record's strings", async () => {
    expect(
      await checkTxtOwnership(hostname, token, async () => [
        [token.slice(0, 12), token.slice(12)],
      ]),
    ).toBe("verified");
  });

  it("reports a missing TXT record", async () => {
    const domain = await verifyWithTxt({ code: "ENODATA" });
    expect(domain.ownershipCheckStatus).toBe("missing");
    expect(domain.lastError).toBe("Ownership TXT record was not found");
    expect(domain.status).toBe("pending_dns");
  });

  it("treats an empty TXT answer as missing", async () => {
    const domain = await verifyWithTxt([]);
    expect(domain.ownershipCheckStatus).toBe("missing");
    expect(domain.lastError).toBe("Ownership TXT record was not found");
  });

  it("reports a token mismatch when TXT records exist", async () => {
    const domain = await verifyWithTxt([["unrelated=value"]]);
    expect(domain.ownershipCheckStatus).toBe("mismatch");
    expect(domain.lastError).toBe(
      "Ownership TXT record does not match the verification token",
    );
  });

  it("reports DNS timeouts and logs the queried name and code", async () => {
    const warn = vi.spyOn(logger, "warn").mockImplementation(() => logger);
    const domain = await verifyWithTxt({ code: "ETIMEOUT" });
    expect(domain.ownershipCheckStatus).toBe("timeout");
    expect(domain.lastError).toContain("timed out");
    expect(warn).toHaveBeenCalledWith(
      "Threads domain DNS lookup failed",
      expect.objectContaining({
        recordType: "TXT",
        hostname: name,
        dnsErrorCode: "ETIMEOUT",
      }),
    );
  });

  it("reports other resolver failures without calling them missing records", async () => {
    const domain = await verifyWithTxt({ code: "ESERVFAIL" });
    expect(domain.ownershipCheckStatus).toBe("resolver_error");
    expect(domain.lastError).toBe(
      "Ownership TXT lookup failed. Please try again.",
    );
  });

  it("distinguishes CNAME resolver failures too", async () => {
    const warn = vi.spyOn(logger, "warn").mockImplementation(() => logger);
    const result = await checkCnameRouting(
      hostname,
      "portals.interaone.test",
      async () => {
        throw Object.assign(new Error("refused"), { code: "EREFUSED" });
      },
    );
    expect(result).toBe("resolver_error");
    expect(warn).toHaveBeenCalledWith(
      "Threads domain DNS lookup failed",
      expect.objectContaining({
        recordType: "CNAME",
        hostname,
        dnsErrorCode: "EREFUSED",
      }),
    );
  });

  it("keeps a matching TXT record verified when the CNAME lookup times out", async () => {
    config.app.apiUrl = "https://portals.interaone.test";
    const domain = {
      hostname,
      verificationToken: token,
      status: "pending_dns",
      tlsStatus: "pending",
      save: vi.fn(async () => undefined),
    };
    vi.spyOn(ThreadDomain, "findOne").mockReturnValue(
      Promise.resolve(domain) as any,
    );
    vi.mocked(resolveTxt).mockResolvedValue([[token]]);
    vi.mocked(resolveCname).mockRejectedValue(
      Object.assign(new Error("timeout"), { code: "ETIMEOUT" }),
    );
    await verifyDomain("507f1f77bcf86cd799439012", domainId);
    expect(domain).toMatchObject({
      ownershipCheckStatus: "verified",
      routingCheckStatus: "timeout",
      lastError: "CNAME lookup timed out. Please try again.",
      status: "pending_dns",
    });
  });
});

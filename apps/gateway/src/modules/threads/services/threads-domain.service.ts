import { randomBytes } from "crypto";
import { resolveCname, resolveTxt } from "dns/promises";
import { isIP } from "net";
import { connect } from "tls";
import { domainToASCII } from "url";
import config from "@shared/infra/config";
import { AppError } from "@shared/core/errors";
import logger from "@shared/core/logger";
import { Organization, ThreadDomain } from "@shared/models";
import type { ThreadDnsCheckStatus } from "@shared/models/ThreadDomain";
import { parseThreadObjectId } from "../threads.schema";

const RESERVED_HOSTNAMES = new Set(["localhost", "localhost.localdomain"]);

export function normalizeThreadHostname(input: unknown) {
  if (typeof input !== "string")
    throw new AppError("Enter a valid domain", 400);
  let raw = input.trim().toLowerCase();
  if (!raw) throw new AppError("Enter a valid domain", 400);
  if (!raw.includes("://")) raw = "https://" + raw;
  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    throw new AppError("Enter a valid domain", 400);
  }
  const hostname = domainToASCII(parsed.hostname)
    .toLowerCase()
    .replace(/\.$/, "");
  if (
    parsed.username ||
    parsed.password ||
    parsed.port ||
    parsed.pathname !== "/" ||
    parsed.search ||
    parsed.hash ||
    !hostname ||
    hostname.length > 253 ||
    isIP(hostname) ||
    RESERVED_HOSTNAMES.has(hostname) ||
    hostname.endsWith(".localhost") ||
    !hostname.includes(".") ||
    !hostname
      .split(".")
      .every((label) => /^(?!-)[a-z0-9-]{1,63}(?<!-)$/.test(label))
  ) {
    throw new AppError("Enter a public domain without a path or port", 400);
  }
  return hostname;
}

export function hostedPortalUrl(slug: string) {
  return new URL(`/threads/${encodeURIComponent(slug)}`, config.app.clientUrl)
    .href;
}

export function threadDomainTarget() {
  try {
    const hostname = new URL(config.app.apiUrl).hostname
      .toLowerCase()
      .replace(/\.$/, "");
    return hostname && !isIP(hostname) && !RESERVED_HOSTNAMES.has(hostname)
      ? hostname
      : undefined;
  } catch {
    return undefined;
  }
}

export async function portalUrl(organizationId: unknown, slug: string) {
  const domain = await ThreadDomain.findOne({
    organizationId,
    status: "active",
    tlsStatus: "active",
  })
    .sort({ createdAt: 1 })
    .select("hostname")
    .lean();
  return domain ? `https://${domain.hostname}` : hostedPortalUrl(slug);
}

export function domainDto(domain: {
  _id: unknown;
  hostname: string;
  verificationToken: string;
  status: string;
  tlsStatus: string;
  ownershipVerifiedAt?: Date;
  routingVerifiedAt?: Date;
  tlsVerifiedAt?: Date;
  lastCheckedAt?: Date;
  lastError?: string;
  ownershipCheckStatus?: ThreadDnsCheckStatus;
  routingCheckStatus?: ThreadDnsCheckStatus;
}) {
  const target = threadDomainTarget();
  return {
    id: String(domain._id),
    hostname: domain.hostname,
    status: domain.status,
    tlsStatus: domain.tlsStatus,
    ownershipVerifiedAt: domain.ownershipVerifiedAt,
    routingVerifiedAt: domain.routingVerifiedAt,
    tlsVerifiedAt: domain.tlsVerifiedAt,
    lastCheckedAt: domain.lastCheckedAt,
    lastError: domain.lastError,
    ownershipCheckStatus: domain.ownershipCheckStatus,
    routingCheckStatus: domain.routingCheckStatus,
    url:
      domain.status === "active" && domain.tlsStatus === "active"
        ? `https://${domain.hostname}`
        : undefined,
    dnsRecords: [
      {
        type: "TXT" as const,
        name: `_interaone-challenge.${domain.hostname}`,
        value: domain.verificationToken,
        purpose: "Proves ownership of this domain",
      },
      ...(target
        ? [
            {
              type: "CNAME" as const,
              name: domain.hostname,
              value: target,
              purpose: "Routes your support portal to InteraOne",
            },
          ]
        : []),
    ],
  };
}

export async function createDomain(organizationId: string, input: unknown) {
  const target = threadDomainTarget();
  const hostname = normalizeThreadHostname(input);
  if (hostname === target)
    throw new AppError("This hostname is reserved by the deployment", 409);
  try {
    return await ThreadDomain.create({
      organizationId,
      hostname,
      verificationToken:
        "interaone-verification=" + randomBytes(24).toString("hex"),
      tlsStatus:
        config.app.threads.tlsMode === "disabled" ? "disabled" : "pending",
    });
  } catch (error: any) {
    if (error?.code === 11000)
      throw new AppError(
        "This domain is already connected to an organization",
        409,
      );
    throw error;
  }
}

type DnsLookupError = Error & { code?: string };

function dnsFailure(
  recordType: "TXT" | "CNAME",
  hostname: string,
  error: unknown,
): ThreadDnsCheckStatus {
  const code = (error as DnsLookupError)?.code;
  const status: ThreadDnsCheckStatus =
    code === "ENOTFOUND" || code === "ENODATA"
      ? "missing"
      : code === "ETIMEOUT"
        ? "timeout"
        : "resolver_error";
  logger.warn("Threads domain DNS lookup failed", {
    recordType,
    hostname,
    dnsErrorCode: code ?? "UNKNOWN",
    status,
  });
  return status;
}

export async function checkTxtOwnership(
  hostname: string,
  token: string,
  lookup: typeof resolveTxt = resolveTxt,
): Promise<ThreadDnsCheckStatus> {
  const name = `_interaone-challenge.${hostname}`;
  try {
    const records = await lookup(name);
    if (records.length === 0) return "missing";
    return records.some((parts) => parts.join("").trim() === token)
      ? "verified"
      : "mismatch";
  } catch (error) {
    return dnsFailure("TXT", name, error);
  }
}

export async function checkCnameRouting(
  hostname: string,
  target: string,
  lookup: typeof resolveCname = resolveCname,
): Promise<ThreadDnsCheckStatus> {
  try {
    const records = await lookup(hostname);
    if (records.length === 0) return "missing";
    return records.some(
      (record) => record.toLowerCase().replace(/\.$/, "") === target,
    )
      ? "verified"
      : "mismatch";
  } catch (error) {
    return dnsFailure("CNAME", hostname, error);
  }
}

function txtCheckMessage(status: ThreadDnsCheckStatus) {
  switch (status) {
    case "missing":
      return "Ownership TXT record was not found";
    case "mismatch":
      return "Ownership TXT record does not match the verification token";
    case "timeout":
      return "Ownership TXT lookup timed out. Please try again.";
    case "resolver_error":
      return "Ownership TXT lookup failed. Please try again.";
    case "verified":
      return undefined;
  }
}

function cnameCheckMessage(status: ThreadDnsCheckStatus, target: string) {
  switch (status) {
    case "missing":
      return "CNAME record was not found";
    case "mismatch":
      return `CNAME does not point to ${target}`;
    case "timeout":
      return "CNAME lookup timed out. Please try again.";
    case "resolver_error":
      return "CNAME lookup failed. Please try again.";
    case "verified":
      return undefined;
  }
}

async function hasValidTls(hostname: string) {
  return new Promise<boolean>((resolve) => {
    const socket = connect(
      {
        host: hostname,
        port: 443,
        servername: hostname,
        rejectUnauthorized: true,
      },
      () => {
        const certificate = socket.getPeerCertificate();
        const valid = Boolean(certificate?.valid_to);
        socket.end();
        resolve(valid);
      },
    );
    socket.setTimeout(7000);
    socket.once("timeout", () => {
      socket.destroy();
      resolve(false);
    });
    socket.once("error", () => resolve(false));
  });
}

export async function verifyDomain(organizationId: string, domainId: unknown) {
  const domain = await ThreadDomain.findOne({
    _id: parseThreadObjectId(domainId),
    organizationId,
  });
  if (!domain) throw new AppError("Domain not found", 404);
  const target = threadDomainTarget();

  domain.lastCheckedAt = new Date();
  domain.lastError = undefined;
  const [ownershipCheckStatus, routingCheckStatus] = await Promise.all([
    checkTxtOwnership(domain.hostname, domain.verificationToken),
    target
      ? checkCnameRouting(domain.hostname, target)
      : Promise.resolve(undefined),
  ]);
  domain.ownershipCheckStatus = ownershipCheckStatus;
  domain.routingCheckStatus = routingCheckStatus;
  const owned = ownershipCheckStatus === "verified";
  const routed = routingCheckStatus === "verified";
  if (owned) domain.ownershipVerifiedAt ||= new Date();
  if (!owned || !routed) {
    domain.status = "pending_dns";
    domain.lastError = !owned
      ? txtCheckMessage(ownershipCheckStatus)
      : target
        ? cnameCheckMessage(routingCheckStatus!, target)
        : "Ownership verified. Portal routing is awaiting deployment configuration.";
    await domain.save();
    return domain;
  }

  domain.ownershipVerifiedAt ||= new Date();
  domain.routingVerifiedAt ||= new Date();
  domain.status = "verified";
  if (config.app.threads.tlsMode === "disabled") {
    domain.tlsStatus = "disabled";
    domain.lastError =
      "DNS is verified, but automatic TLS is disabled for this deployment";
    await domain.save();
    return domain;
  }

  domain.status = "provisioning";
  domain.tlsStatus = "provisioning";
  await domain.save();
  if (await hasValidTls(domain.hostname)) {
    domain.status = "active";
    domain.tlsStatus = "active";
    domain.tlsVerifiedAt = new Date();
  } else {
    domain.lastError =
      "DNS is verified. TLS is still provisioning; check again shortly.";
  }
  await domain.save();
  return domain;
}

export async function deleteDomain(organizationId: string, domainId: unknown) {
  const removed = await ThreadDomain.deleteOne({
    _id: parseThreadObjectId(domainId),
    organizationId,
  });
  if (!removed.deletedCount) throw new AppError("Domain not found", 404);
}

export async function resolvePortalOrganization(
  hostHeader: string | undefined,
) {
  const hostname = normalizeThreadHostname(hostHeader?.split(":")[0] || "");
  const custom = await ThreadDomain.findOne({
    hostname,
    status: "active",
    tlsStatus: "active",
  }).lean();
  if (custom)
    return Organization.findOne({
      _id: custom.organizationId,
      isActive: true,
      threadsEnabled: true,
    });

  return null;
}

export async function isDomainAllowedForTls(
  domainParam: unknown,
): Promise<boolean> {
  if (config.app.threads.tlsMode !== "on-demand") {
    return false;
  }
  let hostname: string;
  try {
    hostname = normalizeThreadHostname(domainParam);
  } catch {
    return false;
  }

  const allowed = await ThreadDomain.findOne({
    hostname,
    ownershipVerifiedAt: { $exists: true },
    status: { $in: ["verified", "provisioning", "active"] },
  })
    .select("organizationId")
    .lean();

  const organization = allowed
    ? await Organization.exists({
        _id: allowed.organizationId,
        isActive: true,
        threadsEnabled: true,
      })
    : await resolvePortalOrganization(hostname).catch(() => null);

  return Boolean(organization);
}

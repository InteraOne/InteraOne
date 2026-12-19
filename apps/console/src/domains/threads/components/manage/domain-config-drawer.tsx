import { useState } from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { formatDistanceToNow } from "date-fns";
import {
  ArrowUpRight,
  Check,
  ChevronDown,
  CircleAlert,
  Copy,
  HelpCircle,
  RefreshCw,
  Trash2,
  X,
} from "lucide-react";
import { Button } from "@/shared/ui/button";
import type {
  ThreadDnsRecord,
  ThreadDomain,
  ThreadManagement,
} from "../../types/types";
import { DomainStateText } from "./manage-shared";

interface DomainConfigDrawerProps {
  domain: ThreadDomain | null;
  domainConfiguration: ThreadManagement["domainConfiguration"];
  busy: boolean;
  verifying: boolean;
  onClose: () => void;
  onCopy: (value: string, label?: string) => Promise<void>;
  onVerify: (id: string) => void;
  onRequestRemove: (domain: ThreadDomain) => void;
}

type CheckTone = "complete" | "active" | "warning" | "pending";

function getDiagnosticHint(
  domain: ThreadDomain,
  target?: string,
  tlsMode?: string,
): string | null {
  if (!domain.lastError) return null;
  if (domain.ownershipCheckStatus === "mismatch") {
    return "A TXT record exists at this host, but its value differs from the token shown below. Copy the current token exactly.";
  }
  if (domain.ownershipCheckStatus === "timeout") {
    return "The TXT lookup timed out. Try the check again shortly. If it continues, check the DNS resolver used by the Gateway.";
  }
  if (domain.ownershipCheckStatus === "resolver_error") {
    return "The Gateway could not complete its TXT lookup. Try again or check the Gateway DNS resolver.";
  }
  if (
    domain.ownershipCheckStatus === "verified" &&
    domain.routingCheckStatus === "timeout"
  ) {
    return "The CNAME lookup timed out. Try the check again shortly. If it continues, check the DNS resolver used by the Gateway.";
  }
  if (
    domain.ownershipCheckStatus === "verified" &&
    domain.routingCheckStatus === "resolver_error"
  ) {
    return "The Gateway could not complete its CNAME lookup. Try again or check the Gateway DNS resolver.";
  }
  const msg = domain.lastError.toLowerCase();
  if (msg.includes("txt")) {
    return "Verify the TXT host name at your DNS provider. Some registrars append your root domain automatically—if so, enter only the subdomain prefix before your root domain.";
  }
  if (msg.includes("cname")) {
    return target
      ? `Point the CNAME record directly to ${target}. If you use Cloudflare, set the proxy status to DNS only (gray cloud) while verifying.`
      : "Ensure your CNAME record matches the configured routing target and DNS proxying is disabled.";
  }
  if (msg.includes("tls") && msg.includes("disabled")) {
    return "Automatic certificate issuance is disabled for this deployment. Terminate HTTPS at your reverse proxy or load balancer, or enable on-demand TLS.";
  }
  if (msg.includes("tls") || msg.includes("provisioning")) {
    return tlsMode === "external"
      ? "DNS is verified. Confirm your external reverse proxy or CDN is serving a valid HTTPS certificate for this hostname, then re-check."
      : "DNS is verified and TLS provisioning is underway. Certificate issuance usually completes within 1–2 minutes—run the check again shortly.";
  }
  return "DNS records can take a few minutes to propagate depending on your provider TTL. Run a fresh check after confirming your DNS entries.";
}

function StatusRow({
  label,
  detail,
  meta,
  tone,
}: {
  label: string;
  detail: string;
  meta?: React.ReactNode;
  tone: CheckTone;
}) {
  return (
    <div className="flex items-start justify-between gap-4 px-4 py-3">
      <div className="flex min-w-0 items-start gap-2.5">
        <span
          className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${
            tone === "complete"
              ? "border-emerald-500 bg-emerald-500 text-white"
              : tone === "warning"
                ? "border-amber-500 bg-amber-500/15"
                : tone === "active"
                  ? "border-sky-500 bg-sky-500/15"
                  : "border-border bg-card"
          }`}
          aria-hidden="true"
        >
          {tone === "complete" && <Check className="h-2.5 w-2.5" />}
          {tone === "active" && (
            <span className="h-1.5 w-1.5 rounded-full bg-sky-500" />
          )}
          {tone === "warning" && (
            <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
          )}
        </span>
        <div className="min-w-0">
          <p className="text-xs font-medium text-foreground">{label}</p>
          <p className="mt-0.5 text-xs text-muted-foreground">{detail}</p>
        </div>
      </div>
      {meta && <div className="shrink-0">{meta}</div>}
    </div>
  );
}

function DnsRecordCard({
  record,
  verified,
  onCopy,
}: {
  record: ThreadDnsRecord;
  verified: boolean;
  onCopy: (value: string, label?: string) => Promise<void>;
}) {
  return (
    <div className="rounded-lg border border-border/60 bg-background/50 p-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="rounded bg-muted px-1.5 py-0.5 font-mono text-[11px] font-semibold text-foreground">
            {record.type}
          </span>
          <span className="text-xs text-muted-foreground">
            {record.purpose}
          </span>
        </div>
        <span
          className={`inline-flex items-center gap-1.5 text-[11px] font-medium ${
            verified
              ? "text-emerald-700 dark:text-emerald-400"
              : "text-amber-700 dark:text-amber-400"
          }`}
        >
          <span
            className={`h-1.5 w-1.5 rounded-full ${
              verified ? "bg-emerald-500" : "bg-amber-500"
            }`}
            aria-hidden="true"
          />
          {verified ? "Verified" : "Pending"}
        </span>
      </div>

      <dl className="mt-3 space-y-2.5 text-xs">
        <div>
          <dt className="text-[11px] font-medium text-muted-foreground">
            Host / Name
          </dt>
          <dd className="mt-1 flex items-center justify-between gap-2 rounded-md border border-border/60 bg-card px-2.5 py-1.5">
            <code className="min-w-0 break-all font-mono text-xs text-foreground">
              {record.name}
            </code>
            <Button
              type="button"
              size="icon-xs"
              variant="ghost"
              aria-label={`Copy ${record.type} host`}
              onClick={() =>
                void onCopy(record.name, `${record.type} host copied`)
              }
              className="shrink-0 cursor-pointer text-muted-foreground hover:text-foreground"
            >
              <Copy className="h-3 w-3" />
            </Button>
          </dd>
        </div>

        <div>
          <dt className="text-[11px] font-medium text-muted-foreground">
            Value / Target
          </dt>
          <dd className="mt-1 flex items-center justify-between gap-2 rounded-md border border-border/60 bg-card px-2.5 py-1.5">
            <code className="min-w-0 break-all font-mono text-xs text-foreground">
              {record.value}
            </code>
            <Button
              type="button"
              size="icon-xs"
              variant="ghost"
              aria-label={`Copy ${record.type} value`}
              onClick={() =>
                void onCopy(record.value, `${record.type} value copied`)
              }
              className="shrink-0 cursor-pointer text-muted-foreground hover:text-foreground"
            >
              <Copy className="h-3 w-3" />
            </Button>
          </dd>
        </div>
      </dl>
    </div>
  );
}

export function DomainConfigDrawer({
  domain,
  domainConfiguration,
  busy,
  verifying,
  onClose,
  onCopy,
  onVerify,
  onRequestRemove,
}: DomainConfigDrawerProps) {
  const [troubleshootingOpen, setTroubleshootingOpen] = useState(false);

  const isActive = Boolean(
    domain && domain.status === "active" && domain.tlsStatus === "active",
  );
  const ownershipVerified = domain?.ownershipCheckStatus
    ? domain.ownershipCheckStatus === "verified"
    : Boolean(domain?.ownershipVerifiedAt);
  const routingVerified = domain?.routingCheckStatus
    ? domain.routingCheckStatus === "verified"
    : Boolean(domain?.routingVerifiedAt);
  const tlsActive = domain?.tlsStatus === "active";

  const diagnosticHint = domain
    ? getDiagnosticHint(
        domain,
        domainConfiguration.target,
        domainConfiguration.tlsMode,
      )
    : null;

  const tlsDetail = !domain
    ? ""
    : tlsActive
      ? domain.tlsVerifiedAt
        ? `Certificate active · verified ${formatDistanceToNow(
            new Date(domain.tlsVerifiedAt),
            { addSuffix: true },
          )}`
        : "Certificate active"
      : domain.tlsStatus === "provisioning"
        ? "Issuing HTTPS certificate"
        : domain.tlsStatus === "disabled"
          ? "Automatic TLS is disabled on this server"
          : domain.tlsStatus === "error"
            ? "Certificate check failed"
            : "Waiting for DNS verification";

  const tlsTone: CheckTone = tlsActive
    ? "complete"
    : domain?.tlsStatus === "provisioning"
      ? "active"
      : domain?.tlsStatus === "disabled" || domain?.tlsStatus === "error"
        ? "warning"
        : "pending";

  return (
    <DialogPrimitive.Root
      open={Boolean(domain)}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-sidebar/50 data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0" />
        <DialogPrimitive.Content
          aria-describedby="domain-config-drawer-description"
          className="fixed inset-y-0 right-0 z-50 flex w-full max-w-xl flex-col border-l border-border bg-card shadow-xl outline-none duration-200 data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:slide-out-to-right data-[state=open]:slide-in-from-right"
        >
          {domain && (
            <>
              {/* Header */}
              <div className="flex items-start justify-between gap-4 border-b border-border/60 px-6 py-4">
                <div className="min-w-0 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <DialogPrimitive.Title className="truncate font-mono text-base font-semibold text-foreground">
                      {domain.hostname}
                    </DialogPrimitive.Title>
                    <DomainStateText domain={domain} />
                  </div>
                  <DialogPrimitive.Description
                    id="domain-config-drawer-description"
                    className="text-xs text-muted-foreground"
                  >
                    {domain.lastCheckedAt
                      ? `Last checked ${formatDistanceToNow(
                          new Date(domain.lastCheckedAt),
                          { addSuffix: true },
                        )}`
                      : "Configure DNS records at your provider, then run verification."}
                  </DialogPrimitive.Description>
                </div>

                <DialogPrimitive.Close asChild>
                  <Button
                    type="button"
                    size="icon-sm"
                    variant="ghost"
                    aria-label="Close domain configuration"
                    className="shrink-0 cursor-pointer text-muted-foreground hover:text-foreground"
                  >
                    <X className="h-4 w-4" />
                  </Button>
                </DialogPrimitive.Close>
              </div>

              {/* Scrollable Body */}
              <div className="flex-1 space-y-6 overflow-y-auto px-6 py-6">
                {/* Verification Error */}
                {domain.lastError && (
                  <div
                    role="alert"
                    className="flex items-start gap-2.5 rounded-lg border border-amber-500/25 bg-amber-500/5 px-4 py-3 text-xs"
                  >
                    <CircleAlert
                      className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400"
                      aria-hidden="true"
                    />
                    <div className="space-y-1">
                      <p className="font-medium text-foreground">
                        {domain.lastError}
                      </p>
                      {diagnosticHint && (
                        <p className="leading-relaxed text-muted-foreground">
                          {diagnosticHint}
                        </p>
                      )}
                    </div>
                  </div>
                )}

                {/* Verification & Routing Status */}
                <section className="space-y-2.5">
                  <h3 className="text-xs font-semibold uppercase tracking-[0.06em] text-muted-foreground">
                    Verification status
                  </h3>
                  <div className="divide-y divide-border/50 rounded-lg border border-border/60 bg-background/40">
                    <StatusRow
                      label="Ownership (TXT)"
                      detail={
                        ownershipVerified && domain.ownershipVerifiedAt
                          ? `Verified ${formatDistanceToNow(
                              new Date(domain.ownershipVerifiedAt),
                              { addSuffix: true },
                            )}`
                          : domain.ownershipCheckStatus === "mismatch"
                            ? "TXT record found, but the token does not match"
                            : domain.ownershipCheckStatus === "timeout"
                              ? "TXT lookup timed out"
                              : domain.ownershipCheckStatus === "resolver_error"
                                ? "TXT lookup failed"
                                : "Add the TXT verification record below"
                      }
                      tone={
                        ownershipVerified
                          ? "complete"
                          : domain.ownershipCheckStatus
                            ? "warning"
                            : "pending"
                      }
                    />
                    <StatusRow
                      label="CNAME routing"
                      detail={
                        routingVerified
                          ? domain.routingVerifiedAt
                            ? `Pointing to target · verified ${formatDistanceToNow(
                                new Date(domain.routingVerifiedAt),
                                { addSuffix: true },
                              )}`
                            : "Pointing to routing target"
                          : domain.routingCheckStatus === "timeout"
                            ? "CNAME lookup timed out"
                            : domain.routingCheckStatus === "resolver_error"
                              ? "CNAME lookup failed"
                              : domain.routingCheckStatus === "mismatch"
                                ? "CNAME points to a different target"
                                : domainConfiguration.available
                                  ? "Point CNAME to the routing target below"
                                  : "Server routing target is not configured"
                      }
                      meta={
                        domainConfiguration.target ? (
                          <button
                            type="button"
                            onClick={() =>
                              void onCopy(
                                domainConfiguration.target!,
                                "Routing target copied",
                              )
                            }
                            className="inline-flex cursor-pointer items-center gap-1 rounded border border-border/60 bg-card px-2 py-1 font-mono text-[11px] text-muted-foreground transition-colors hover:text-foreground"
                            title="Copy routing target"
                          >
                            <span className="max-w-[150px] truncate">
                              {domainConfiguration.target}
                            </span>
                            <Copy className="h-3 w-3 shrink-0" />
                          </button>
                        ) : undefined
                      }
                      tone={
                        routingVerified
                          ? "complete"
                          : !domainConfiguration.available
                            ? "warning"
                            : domain.routingCheckStatus
                              ? "warning"
                              : "pending"
                      }
                    />
                    <StatusRow
                      label="HTTPS / TLS"
                      detail={tlsDetail}
                      meta={
                        <span className="rounded bg-muted px-2 py-0.5 text-[11px] font-medium capitalize text-muted-foreground">
                          {domainConfiguration.tlsMode.replace("-", " ")} ·{" "}
                          {domainConfiguration.mode}
                        </span>
                      }
                      tone={tlsTone}
                    />
                  </div>
                </section>

                {/* DNS Records */}
                <section className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-xs font-semibold uppercase tracking-[0.06em] text-muted-foreground">
                      DNS records
                    </h3>
                    <span className="text-[11px] text-muted-foreground">
                      Add{" "}
                      {domain.dnsRecords.length === 1
                        ? "this record"
                        : "these records"}{" "}
                      at your DNS provider
                    </span>
                  </div>

                  <div className="space-y-3">
                    {domain.dnsRecords.map((record) => (
                      <DnsRecordCard
                        key={`${record.type}-${record.name}`}
                        record={record}
                        verified={
                          record.type === "TXT"
                            ? ownershipVerified
                            : routingVerified
                        }
                        onCopy={onCopy}
                      />
                    ))}
                  </div>
                </section>

                {/* Collapsible Troubleshooting */}
                <section className="overflow-hidden rounded-lg border border-border/60 bg-background/40">
                  <button
                    type="button"
                    aria-expanded={troubleshootingOpen}
                    onClick={() => setTroubleshootingOpen((prev) => !prev)}
                    className="flex w-full cursor-pointer items-center justify-between gap-3 px-4 py-3 text-left text-xs font-medium text-muted-foreground transition-colors hover:bg-muted/30 hover:text-foreground"
                  >
                    <span className="inline-flex items-center gap-2">
                      <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" />
                      Troubleshooting DNS &amp; HTTPS
                    </span>
                    <ChevronDown
                      className={`h-3.5 w-3.5 transition-transform ${
                        troubleshootingOpen ? "rotate-180" : ""
                      }`}
                      aria-hidden="true"
                    />
                  </button>

                  {troubleshootingOpen && (
                    <div className="space-y-3.5 border-t border-border/50 px-4 py-4 text-xs">
                      <div className="space-y-0.5">
                        <p className="font-medium text-foreground">
                          Provider host suffixing
                        </p>
                        <p className="leading-relaxed text-muted-foreground">
                          Some DNS providers automatically append your root
                          domain. If your provider appends{" "}
                          <code className="font-mono">.company.com</code>, enter
                          only{" "}
                          <code className="font-mono">
                            _interaone-challenge.support
                          </code>{" "}
                          as the TXT host.
                        </p>
                      </div>
                      <div className="space-y-0.5">
                        <p className="font-medium text-foreground">
                          Cloudflare proxy mode
                        </p>
                        <p className="leading-relaxed text-muted-foreground">
                          Set the CNAME record to{" "}
                          <strong>DNS only (gray cloud)</strong> so CNAME lookup
                          succeeds and HTTPS certificates can be issued cleanly.
                        </p>
                      </div>
                      <div className="space-y-0.5">
                        <p className="font-medium text-foreground">
                          Propagation &amp; caching
                        </p>
                        <p className="leading-relaxed text-muted-foreground">
                          New DNS records typically resolve in 2–15 minutes.
                          Existing records with high TTLs may take longer before
                          checks reflect the update.
                        </p>
                      </div>
                      <div className="space-y-0.5">
                        <p className="font-medium text-foreground">
                          HTTPS provisioning
                        </p>
                        <p className="leading-relaxed text-muted-foreground">
                          {domainConfiguration.tlsMode === "on-demand"
                            ? "This deployment uses on-demand TLS. Certificates are issued automatically once TXT and CNAME records verify."
                            : domainConfiguration.tlsMode === "external"
                              ? "This deployment uses external TLS. Ensure your reverse proxy or CDN serves a valid certificate for your hostname."
                              : "Automatic TLS is currently disabled on this deployment. Enable on-demand or external TLS in deployment configuration."}
                        </p>
                      </div>
                    </div>
                  )}
                </section>
              </div>

              {/* Sticky Footer */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border/60 bg-card px-6 py-4">
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  disabled={busy}
                  onClick={() => onRequestRemove(domain)}
                  className="cursor-pointer text-xs text-muted-foreground hover:text-destructive"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Remove domain
                </Button>

                <div className="flex items-center gap-2">
                  {isActive && domain.url && (
                    <Button
                      size="sm"
                      variant="outline"
                      asChild
                      className="h-8 rounded-lg text-xs cursor-pointer"
                    >
                      <a href={domain.url} target="_blank" rel="noreferrer">
                        Visit portal
                        <ArrowUpRight className="h-3.5 w-3.5" />
                      </a>
                    </Button>
                  )}
                  <Button
                    type="button"
                    size="sm"
                    disabled={busy}
                    onClick={() => onVerify(domain.id)}
                    className="h-8 rounded-lg bg-brand text-xs text-white hover:bg-brand/90 cursor-pointer"
                  >
                    <RefreshCw
                      className={`h-3.5 w-3.5 ${verifying ? "animate-spin" : ""}`}
                    />
                    {verifying ? "Verifying…" : "Verify DNS & TLS"}
                  </Button>
                </div>
              </div>
            </>
          )}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}

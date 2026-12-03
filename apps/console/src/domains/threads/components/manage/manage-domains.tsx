import { formatDistanceToNow } from "date-fns";
import {
  CheckCircle2,
  CircleAlert,
  Copy,
  ExternalLink,
  Globe2,
  Plus,
  RefreshCw,
  Trash2,
} from "lucide-react";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import type {
  ThreadDnsRecord as DnsRecord,
  ThreadManagement,
} from "../../types/types";
import {
  DomainStateText,
  EmptyState,
  PortalStateText,
} from "./manage-shared";

interface ManageDomainsProps {
  portal: ThreadManagement;
  value: string;
  setValue: (value: string) => void;
  busy: boolean;
  onCopy: (value: string, label?: string) => Promise<void>;
  onAdd: () => void;
  onVerify: (id: string) => void;
  onRemove: (id: string) => void;
}

function StepItem({
  label,
  complete,
  detail,
}: {
  label: string;
  complete: boolean;
  detail: string;
}) {
  return (
    <div className="flex items-center gap-2 text-xs">
      <span
        className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${complete
          ? "border-emerald-500 bg-emerald-500 text-white"
          : "border-border bg-background"
          }`}
      >
        {complete && <CheckCircle2 className="h-3 w-3" />}
      </span>
      <span className="font-medium text-foreground">{label}</span>
      <span className="text-muted-foreground">· {detail}</span>
    </div>
  );
}

function DnsTableRow({
  record,
  onCopy,
}: {
  record: DnsRecord;
  onCopy: (value: string, label?: string) => Promise<void>;
}) {
  return (
    <tr className="border-t border-border/60 text-xs">
      <td className="whitespace-nowrap py-2.5 pr-4 font-mono font-semibold text-foreground">
        {record.type}
      </td>
      <td className="py-2.5 pr-4">
        <div className="flex items-center gap-1.5">
          <code className="break-all font-mono text-foreground">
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
            className="cursor-pointer shrink-0"
          >
            <Copy className="h-3 w-3" />
          </Button>
        </div>
      </td>
      <td className="py-2.5">
        <div className="flex items-center gap-1.5">
          <code className="break-all font-mono text-foreground">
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
            className="cursor-pointer shrink-0"
          >
            <Copy className="h-3 w-3" />
          </Button>
        </div>
      </td>
    </tr>
  );
}

export function ManageDomains({
  portal,
  value,
  setValue,
  busy,
  onCopy,
  onAdd,
  onVerify,
  onRemove,
}: ManageDomainsProps) {
  const activeDomains = portal.domains.filter(
    (domain) => domain.status === "active" && domain.tlsStatus === "active",
  ).length;
  const routingReady =
    portal.domainConfiguration.available &&
    portal.domainConfiguration.tlsMode !== "disabled";

  return (
    <section className="mt-6 border border-border bg-card">
      {/* Header + Inline Add Domain */}
      <div className="flex flex-col gap-4 border-b border-border px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-[15px] font-semibold text-foreground">
            Custom domains
          </h2>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Serve your Threads portal on a dedicated subdomain like{" "}
            <span className="font-mono">support.company.com</span>.
          </p>
        </div>

        <form
          className="flex w-full items-center gap-2 sm:w-auto"
          onSubmit={(event) => {
            event.preventDefault();
            onAdd();
          }}
        >
          <Input
            id="threads-domain-input"
            aria-label="Custom domain hostname"
            required
            placeholder="support.company.com"
            value={value}
            onChange={(event) => setValue(event.target.value)}
            className="h-9 w-full bg-background shadow-none sm:w-64"
          />
          <Button
            type="submit"
            size="sm"
            disabled={busy || !value.trim()}
            className="h-9 shrink-0 cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            Add domain
          </Button>
        </form>
      </div>

      {/* Unified status & infrastructure bar (replaces loud yellow warning banners) */}
      <div className="grid divide-y divide-border border-b border-border sm:grid-cols-2 lg:grid-cols-4 lg:divide-x lg:divide-y-0">
        <div className="px-5 py-3.5">
          <p className="text-xs font-medium text-muted-foreground">
            Connected domains
          </p>
          <p className="mt-1 text-xl font-semibold tabular-nums text-foreground">
            {portal.domains.length}
          </p>
        </div>
        <div className="px-5 py-3.5">
          <p className="text-xs font-medium text-muted-foreground">
            Active &amp; HTTPS
          </p>
          <p className="mt-1 text-xl font-semibold tabular-nums text-foreground">
            {activeDomains}
          </p>
        </div>
        <div className="px-5 py-3.5">
          <p className="text-xs font-medium text-muted-foreground">
            Routing target
          </p>
          <p className="mt-1.5 truncate font-mono text-xs font-medium text-foreground">
            {portal.domainConfiguration.target || "Not configured"}
          </p>
        </div>
        <div className="px-5 py-3.5">
          <p className="text-xs font-medium text-muted-foreground">
            TLS provisioning
          </p>
          <div className="mt-1.5 flex items-center gap-2">
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                routingReady ? "bg-emerald-500" : "bg-muted-foreground/60"
              }`}
            />
            <span className="text-xs font-medium capitalize text-foreground">
              {portal.domainConfiguration.tlsMode.replace("-", " ")}
            </span>
            {!routingReady && (
              <span className="text-xs text-muted-foreground">
                · DNS check still available
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Domains List */}
      <div className="divide-y divide-border">
        {portal.domains.map((domain) => (
          <div key={domain.id} className="space-y-4 px-5 py-5">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex flex-wrap items-center gap-3">
                <span className="text-sm font-semibold text-foreground">
                  {domain.hostname}
                </span>
                <DomainStateText domain={domain} />
              </div>

              <div className="flex items-center gap-2">
                {domain.status === "active" && domain.url && (
                  <Button
                    size="sm"
                    variant="outline"
                    asChild
                    className="cursor-pointer"
                  >
                    <a href={domain.url} target="_blank" rel="noreferrer">
                      Open
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  </Button>
                )}
                {domain.status !== "active" && (
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={busy}
                    onClick={() => onVerify(domain.id)}
                    className="cursor-pointer"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    Check DNS &amp; TLS
                  </Button>
                )}
                <Button
                  size="icon-sm"
                  variant="ghost"
                  disabled={busy}
                  aria-label={`Remove ${domain.hostname}`}
                  onClick={() => onRemove(domain.id)}
                  className="cursor-pointer text-muted-foreground hover:text-destructive"
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            </div>

            <div className="flex flex-wrap gap-x-6 gap-y-2">
              <StepItem label="Added" complete detail="Saved" />
              <StepItem
                label="DNS"
                complete={Boolean(
                  domain.status !== "pending_dns" &&
                  domain.status !== "error",
                )}
                detail={
                  domain.status === "pending_dns" ? "Required" : "Verified"
                }
              />
              <StepItem
                label="HTTPS"
                complete={domain.tlsStatus === "active"}
                detail={
                  domain.tlsStatus === "active"
                    ? "Active"
                    : domain.tlsStatus === "disabled"
                      ? "Disabled"
                      : "Pending"
                }
              />
            </div>

            {domain.status !== "active" && (
              <div className="space-y-2 border-t border-border/60 pt-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-medium text-foreground">
                    Required DNS records
                  </p>
                  {domain.lastCheckedAt && (
                    <span className="text-xs text-muted-foreground">
                      Last checked{" "}
                      {formatDistanceToNow(new Date(domain.lastCheckedAt), {
                        addSuffix: true,
                      })}
                    </span>
                  )}
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full min-w-[540px] border-collapse text-left">
                    <thead>
                      <tr className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                        <th className="py-1.5 pr-4 font-medium">Type</th>
                        <th className="py-1.5 pr-4 font-medium">Host / Name</th>
                        <th className="py-1.5 font-medium">Value / Target</th>
                      </tr>
                    </thead>
                    <tbody>
                      {domain.dnsRecords.map((record) => (
                        <DnsTableRow
                          key={`${record.type}-${record.name}`}
                          record={record}
                          onCopy={onCopy}
                        />
                      ))}
                    </tbody>
                  </table>
                </div>

                {domain.lastError && (
                  <div className="flex items-start gap-2 pt-1 text-xs text-amber-700 dark:text-amber-300">
                    <CircleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    <span>{domain.lastError}</span>
                  </div>
                )}
              </div>
            )}
          </div>
        ))}

        {portal.domains.length === 0 && (
          <EmptyState
            icon={Globe2}
            title="No custom domains yet"
            text="Add a subdomain above to map your own address to your Threads portal."
          />
        )}
      </div>

      {/* Footer: Default Hosted URL */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-t border-border bg-muted/20 px-5 py-3.5 text-xs text-muted-foreground">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className="font-medium text-foreground">Default URL:</span>
          <code className="font-mono text-foreground">{portal.hostedUrl}</code>
          <PortalStateText enabled={portal.enabled} />
        </div>

        <button
          type="button"
          onClick={() => void onCopy(portal.hostedUrl, "Portal URL copied")}
          className="inline-flex cursor-pointer items-center gap-1 font-medium text-primary-emphasis hover:underline"
        >
          <Copy className="h-3 w-3" />
          Copy default URL
        </button>
      </div>
    </section>
  );
}

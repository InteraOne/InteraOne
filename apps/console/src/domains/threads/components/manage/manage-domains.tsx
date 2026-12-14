import { useState, type FormEvent } from "react";
import { DropdownMenu } from "radix-ui";
import {
  ArrowUpRight,
  Copy,
  Globe,
  MoreHorizontal,
  Plus,
  RefreshCw,
  SlidersHorizontal,
  Trash2,
} from "lucide-react";
import { Button } from "@/shared/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/shared/ui/dialog";
import { Input } from "@/shared/ui/input";
import { DeleteConfirmDialog } from "@/shared/components/delete-confirm-dialog";
import type { ThreadDomain, ThreadManagement } from "../../types/types";
import { DomainConfigDrawer } from "./domain-config-drawer";
import { DomainStateText, PortalStateText } from "./manage-shared";

interface ManageDomainsProps {
  portal: ThreadManagement;
  busy: boolean;
  verifyingId: string | null;
  onCopy: (value: string, label?: string) => Promise<void>;
  onAdd: (hostname: string, done: (createdId?: string) => void) => void;
  onVerify: (id: string) => void;
  onRemove: (id: string, done: () => void) => void;
}

export function ManageDomains({
  portal,
  busy,
  verifyingId,
  onCopy,
  onAdd,
  onVerify,
  onRemove,
}: ManageDomainsProps) {
  const [addOpen, setAddOpen] = useState(false);
  const [hostname, setHostname] = useState("");
  const [selectedDomainId, setSelectedDomainId] = useState<string | null>(null);
  const [removingDomain, setRemovingDomain] = useState<ThreadDomain | null>(
    null,
  );

  const selectedDomain = selectedDomainId
    ? (portal.domains.find((d) => d.id === selectedDomainId) ?? null)
    : null;

  const defaultDisplayHost = portal.hostedUrl.replace(/^https?:\/\//, "");

  const handleAddSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const cleaned = hostname.trim();
    if (!cleaned) return;
    onAdd(cleaned, (createdId) => {
      setAddOpen(false);
      setHostname("");
      if (createdId) setSelectedDomainId(createdId);
    });
  };

  return (
    <div className="mt-6 space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-0">
          <h2 className="text-base font-semibold tracking-[-0.015em] text-foreground">
            Domains
          </h2>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Manage the default hosted address and custom domains serving your
            Threads portal.
          </p>
        </div>

        <Button
          type="button"
          size="sm"
          onClick={() => setAddOpen(true)}
          className="h-9 shrink-0 rounded-lg bg-brand text-white hover:bg-brand/90 cursor-pointer"
        >
          <Plus className="h-3.5 w-3.5" />
          Add domain
        </Button>
      </div>

      {/* Unified Domain Management List */}
      <div className="overflow-hidden rounded-xl border border-border/60 bg-card shadow-2xs">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] border-collapse text-left">
            <thead>
              <tr className="border-b border-border/60 bg-muted/25 text-[11px] font-medium uppercase tracking-[0.06em] text-muted-foreground">
                <th className="px-5 py-3 font-medium">Domain</th>
                <th className="px-4 py-3 font-medium">Type</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-5 py-3 text-right font-medium">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/50 text-sm">
              {/* Default Hosted Domain Row */}
              <tr className="transition-colors hover:bg-muted/20">
                <td className="px-5 py-3.5">
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-muted/70 text-muted-foreground"
                      aria-hidden="true"
                    >
                      <Globe className="h-4 w-4" strokeWidth={1.75} />
                    </span>
                    <div className="min-w-0">
                      <p className="truncate font-mono text-xs font-medium text-foreground">
                        {defaultDisplayHost}
                      </p>
                      <p className="mt-0.5 text-[11px] text-muted-foreground">
                        Hosted InteraOne portal address
                      </p>
                    </div>
                  </div>
                </td>
                <td className="whitespace-nowrap px-4 py-3.5">
                  <span className="inline-flex items-center rounded-md border border-border/70 bg-muted/40 px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
                    Default
                  </span>
                </td>
                <td className="whitespace-nowrap px-4 py-3.5">
                  <PortalStateText enabled={portal.enabled} />
                </td>
                <td className="whitespace-nowrap px-5 py-3.5 text-right">
                  <div className="inline-flex items-center justify-end gap-1.5">
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() =>
                        void onCopy(portal.hostedUrl, "Portal URL copied")
                      }
                      className="h-8 rounded-lg px-2.5 text-xs text-muted-foreground hover:text-foreground cursor-pointer"
                    >
                      <Copy className="h-3.5 w-3.5" />
                      Copy URL
                    </Button>
                    {portal.enabled && (
                      <Button
                        size="sm"
                        variant="outline"
                        asChild
                        className="h-8 rounded-lg border-border/70 px-2.5 text-xs cursor-pointer"
                      >
                        <a
                          href={portal.hostedUrl}
                          target="_blank"
                          rel="noreferrer"
                        >
                          Visit portal
                          <ArrowUpRight className="h-3.5 w-3.5" />
                        </a>
                      </Button>
                    )}
                  </div>
                </td>
              </tr>

              {/* Custom Domain Rows */}
              {portal.domains.map((domain) => {
                const isActive =
                  domain.status === "active" && domain.tlsStatus === "active";
                const isVerifying = verifyingId === domain.id;
                const domainUrl = domain.url || `https://${domain.hostname}`;

                return (
                  <tr
                    key={domain.id}
                    onClick={() => setSelectedDomainId(domain.id)}
                    className="cursor-pointer transition-colors hover:bg-muted/25"
                  >
                    <td className="px-5 py-3.5">
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                            isActive
                              ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                              : "bg-muted/70 text-muted-foreground"
                          }`}
                          aria-hidden="true"
                        >
                          <Globe className="h-4 w-4" strokeWidth={1.75} />
                        </span>
                        <div className="min-w-0">
                          <p className="truncate font-mono text-xs font-medium text-foreground">
                            {domain.hostname}
                          </p>
                          <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
                            {domain.lastError
                              ? domain.lastError
                              : isActive
                                ? "HTTPS active · DNS verified"
                                : "Click Configure to view DNS records"}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3.5">
                      <span className="inline-flex items-center rounded-md border border-border/70 bg-background px-2 py-0.5 text-[11px] font-medium text-foreground">
                        Custom
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3.5">
                      <DomainStateText domain={domain} />
                    </td>
                    <td
                      className="whitespace-nowrap px-5 py-3.5 text-right"
                      onClick={(event) => event.stopPropagation()}
                    >
                      <div className="inline-flex items-center justify-end gap-1.5">
                        {!isActive && (
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            disabled={busy}
                            onClick={() => onVerify(domain.id)}
                            className="h-8 rounded-lg px-2.5 text-xs text-muted-foreground hover:text-foreground cursor-pointer"
                          >
                            <RefreshCw
                              className={`h-3.5 w-3.5 ${
                                isVerifying ? "animate-spin" : ""
                              }`}
                            />
                            {isVerifying ? "Verifying…" : "Verify"}
                          </Button>
                        )}
                        {isActive && domain.url && (
                          <Button
                            size="sm"
                            variant="ghost"
                            asChild
                            className="h-8 rounded-lg px-2.5 text-xs text-muted-foreground hover:text-foreground cursor-pointer"
                          >
                            <a
                              href={domain.url}
                              target="_blank"
                              rel="noreferrer"
                            >
                              Visit portal
                              <ArrowUpRight className="h-3.5 w-3.5" />
                            </a>
                          </Button>
                        )}
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => setSelectedDomainId(domain.id)}
                          className="h-8 rounded-lg border-border/70 px-2.5 text-xs cursor-pointer"
                        >
                          Configure
                        </Button>

                        <DropdownMenu.Root>
                          <DropdownMenu.Trigger asChild>
                            <Button
                              type="button"
                              size="icon-sm"
                              variant="ghost"
                              aria-label={`More actions for ${domain.hostname}`}
                              className="h-8 w-8 rounded-lg text-muted-foreground hover:text-foreground cursor-pointer"
                            >
                              <MoreHorizontal className="h-4 w-4" />
                            </Button>
                          </DropdownMenu.Trigger>
                          <DropdownMenu.Portal>
                            <DropdownMenu.Content
                              align="end"
                              sideOffset={6}
                              className="z-50 min-w-[176px] rounded-lg border border-border bg-popover p-1 text-popover-foreground shadow-md"
                            >
                              <DropdownMenu.Item
                                onSelect={() => setSelectedDomainId(domain.id)}
                                className="flex cursor-pointer items-center gap-2 rounded-md px-2.5 py-1.5 text-xs outline-none hover:bg-muted focus:bg-muted"
                              >
                                <SlidersHorizontal className="h-3.5 w-3.5 text-muted-foreground" />
                                Configure DNS &amp; TLS
                              </DropdownMenu.Item>
                              <DropdownMenu.Item
                                disabled={busy}
                                onSelect={() => onVerify(domain.id)}
                                className="flex cursor-pointer items-center gap-2 rounded-md px-2.5 py-1.5 text-xs outline-none hover:bg-muted focus:bg-muted data-[disabled]:pointer-events-none data-[disabled]:opacity-50"
                              >
                                <RefreshCw className="h-3.5 w-3.5 text-muted-foreground" />
                                Verify DNS &amp; TLS
                              </DropdownMenu.Item>
                              <DropdownMenu.Item
                                onSelect={() =>
                                  void onCopy(domainUrl, "Domain URL copied")
                                }
                                className="flex cursor-pointer items-center gap-2 rounded-md px-2.5 py-1.5 text-xs outline-none hover:bg-muted focus:bg-muted"
                              >
                                <Copy className="h-3.5 w-3.5 text-muted-foreground" />
                                Copy URL
                              </DropdownMenu.Item>
                              {isActive && domain.url && (
                                <DropdownMenu.Item
                                  asChild
                                  className="flex cursor-pointer items-center gap-2 rounded-md px-2.5 py-1.5 text-xs outline-none hover:bg-muted focus:bg-muted"
                                >
                                  <a
                                    href={domain.url}
                                    target="_blank"
                                    rel="noreferrer"
                                  >
                                    <ArrowUpRight className="h-3.5 w-3.5 text-muted-foreground" />
                                    Visit portal
                                  </a>
                                </DropdownMenu.Item>
                              )}
                              <DropdownMenu.Separator className="my-1 h-px bg-border/60" />
                              <DropdownMenu.Item
                                disabled={busy}
                                onSelect={() => setRemovingDomain(domain)}
                                className="flex cursor-pointer items-center gap-2 rounded-md px-2.5 py-1.5 text-xs text-destructive outline-none hover:bg-destructive/10 focus:bg-destructive/10 data-[disabled]:pointer-events-none data-[disabled]:opacity-50"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                                Remove domain
                              </DropdownMenu.Item>
                            </DropdownMenu.Content>
                          </DropdownMenu.Portal>
                        </DropdownMenu.Root>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {portal.domains.length === 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border/50 bg-muted/15 px-5 py-3 text-xs text-muted-foreground">
            <span>
              No custom domains connected yet. Serve your portal on a subdomain
              like{" "}
              <code className="font-mono text-foreground">
                support.company.com
              </code>
              .
            </span>
            <button
              type="button"
              onClick={() => setAddOpen(true)}
              className="cursor-pointer font-medium text-brand hover:underline"
            >
              Add custom domain
            </button>
          </div>
        )}
      </div>

      {/* Add Domain Dialog */}
      <Dialog
        open={addOpen}
        onOpenChange={(open) => {
          setAddOpen(open);
          if (!open) setHostname("");
        }}
      >
        <DialogContent className="sm:max-w-md">
          <form onSubmit={handleAddSubmit}>
            <DialogHeader>
              <DialogTitle>Add custom domain</DialogTitle>
              <DialogDescription>
                Enter a subdomain where customers will access your Threads
                portal. We will generate DNS verification records next.
              </DialogDescription>
            </DialogHeader>

            <div className="py-5">
              <label
                htmlFor="threads-add-domain-hostname"
                className="mb-1.5 block text-xs font-medium text-foreground"
              >
                Hostname
              </label>
              <Input
                id="threads-add-domain-hostname"
                autoFocus
                required
                placeholder="support.company.com"
                value={hostname}
                onChange={(event) => setHostname(event.target.value)}
                className="h-9 rounded-lg border-border/70 bg-background font-mono text-xs shadow-none"
              />
              <p className="mt-1.5 text-[11px] text-muted-foreground">
                Use a dedicated subdomain such as{" "}
                <code className="font-mono text-foreground">
                  support.company.com
                </code>{" "}
                or{" "}
                <code className="font-mono text-foreground">
                  community.company.com
                </code>
                .
              </p>
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setAddOpen(false)}
                className="h-9 rounded-lg cursor-pointer"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                size="sm"
                disabled={busy || !hostname.trim()}
                className="h-9 rounded-lg bg-brand text-white hover:bg-brand/90 cursor-pointer"
              >
                {busy ? "Adding…" : "Add domain"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Right-Side Configuration Drawer */}
      <DomainConfigDrawer
        domain={selectedDomain}
        domainConfiguration={portal.domainConfiguration}
        busy={busy}
        verifying={Boolean(selectedDomain && verifyingId === selectedDomain.id)}
        onClose={() => setSelectedDomainId(null)}
        onCopy={onCopy}
        onVerify={onVerify}
        onRequestRemove={(domain) => setRemovingDomain(domain)}
      />

      {/* Delete Confirmation */}
      <DeleteConfirmDialog
        isOpen={Boolean(removingDomain)}
        onClose={() => setRemovingDomain(null)}
        onConfirm={() => {
          if (!removingDomain) return;
          const targetId = removingDomain.id;
          onRemove(targetId, () => {
            setRemovingDomain(null);
            setSelectedDomainId((current) =>
              current === targetId ? null : current,
            );
          });
        }}
        title="Remove custom domain"
        itemName={removingDomain?.hostname}
        description={
          removingDomain
            ? `Are you sure you want to disconnect "${removingDomain.hostname}"? Customers visiting this hostname will no longer reach your Threads portal.`
            : undefined
        }
        isDeleting={busy}
      />
    </div>
  );
}

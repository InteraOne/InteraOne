import { useMemo, useState } from "react";
import { DropdownMenu } from "radix-ui";
import { format, formatDistanceToNow } from "date-fns";
import {
  Globe,
  Link2,
  MoreHorizontal,
  Pencil,
  Plus,
  ScrollText,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { Button } from "@/shared/ui/button";
import { FilterSelect } from "@/shared/ui/filter-select";
import { Input } from "@/shared/ui/input";
import { DeleteConfirmDialog } from "@/shared/components/delete-confirm-dialog";
import type { ThreadManagement, ThreadRelease } from "../../types/types";
import { ChangelogEditorDialog } from "./changelog-editor-dialog";
import { RELEASE_KIND_LABELS } from "./manage-constants";
import { EmptyState } from "./manage-shared";

interface ManageChangelogProps {
  portal: ThreadManagement;
  token: string;
  busy: boolean;
  onSave: (
    path: string,
    body: unknown,
    method: "POST" | "PATCH",
    done: () => void,
  ) => void;
  onDelete: (id: string, done: () => void) => void;
}

type StatusFilter = "all" | "published" | "draft";

export function ManageChangelog({
  portal,
  token,
  busy,
  onSave,
  onDelete,
}: ManageChangelogProps) {
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<ThreadRelease | null>(null);
  const [deleting, setDeleting] = useState<ThreadRelease | null>(null);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [kindFilter, setKindFilter] = useState("");
  const [search, setSearch] = useState("");

  const publishedCount = portal.releases.filter((r) =>
    Boolean(r.publishedAt),
  ).length;
  const draftCount = portal.releases.length - publishedCount;

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return portal.releases.filter((release) => {
      if (statusFilter === "published" && !release.publishedAt) return false;
      if (statusFilter === "draft" && release.publishedAt) return false;
      if (kindFilter && release.kind !== kindFilter) return false;
      if (
        query &&
        !release.title.toLowerCase().includes(query) &&
        !release.description.toLowerCase().includes(query)
      ) {
        return false;
      }
      return true;
    });
  }, [portal.releases, statusFilter, kindFilter, search]);

  const hasFilters = Boolean(
    statusFilter !== "all" || kindFilter || search.trim(),
  );

  const openEditor = (release: ThreadRelease | null) => {
    setEditing(release);
    setDialogOpen(true);
  };

  const togglePublishState = (release: ThreadRelease) => {
    onSave(
      `/releases/${release.id}`,
      {
        title: release.title,
        description: release.description,
        kind: release.kind,
        linkedThreadIds: release.linkedThreads.map((item) => item.id),
        published: !release.publishedAt,
      },
      "PATCH",
      () => undefined,
    );
  };

  return (
    <div className="mt-6 space-y-5">
      {/* Status Tabs + Primary Action */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div
          role="tablist"
          aria-label="Changelog filter"
          className="inline-flex flex-wrap items-center gap-0.5 rounded-xl border border-border/60 bg-card p-1 shadow-2xs"
        >
          {(
            [
              { id: "all", label: "All entries", count: portal.releases.length },
              { id: "published", label: "Published", count: publishedCount },
              { id: "draft", label: "Drafts", count: draftCount },
            ] as const
          ).map((tab) => {
            const active = statusFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setStatusFilter(tab.id)}
                className={`cursor-pointer rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                  active
                    ? "bg-muted text-foreground"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {tab.label}
                <span className="ml-1.5 tabular-nums text-muted-foreground">
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>

        <Button
          size="sm"
          onClick={() => openEditor(null)}
          className="cursor-pointer"
        >
          <Plus className="h-3.5 w-3.5" />
          New entry
        </Button>
      </div>

      {/* Search & Category Filter */}
      {portal.releases.length > 0 && (
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative min-w-0 flex-1 sm:max-w-sm">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              className="h-9 rounded-lg border-border/60 bg-card pl-8.5 pr-8 text-xs shadow-2xs"
              placeholder="Search changelog entries…"
              aria-label="Search changelog entries"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
            {search && (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => setSearch("")}
                className="absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer rounded p-0.5 text-muted-foreground hover:text-foreground"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <FilterSelect
              ariaLabel="Release category"
              value={kindFilter}
              onValueChange={setKindFilter}
              className="h-9 rounded-lg border-border/60 bg-card text-xs shadow-2xs"
              options={[
                { value: "", label: "All categories" },
                { value: "release", label: "Release" },
                { value: "improvement", label: "Improvement" },
                { value: "fix", label: "Bug fix" },
              ]}
            />
            {hasFilters && (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => {
                  setStatusFilter("all");
                  setKindFilter("");
                  setSearch("");
                }}
                className="h-9 cursor-pointer text-xs text-muted-foreground hover:text-foreground"
              >
                Reset
              </Button>
            )}
          </div>
        </div>
      )}

      {/* Release Table Surface */}
      <div className="overflow-hidden rounded-xl border border-border/60 bg-card shadow-2xs">
        {filtered.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[700px] border-collapse text-left">
              <thead>
                <tr className="border-b border-border/60 bg-muted/30 text-[11px] font-medium uppercase tracking-[0.06em] text-muted-foreground">
                  <th className="px-4 py-2.5 font-medium">Entry</th>
                  <th className="px-3 py-2.5 font-medium">Category</th>
                  <th className="px-3 py-2.5 font-medium">Status</th>
                  <th className="px-3 py-2.5 font-medium">Date</th>
                  <th className="px-3 py-2.5 font-medium">Linked</th>
                  <th className="px-4 py-2.5 text-right font-medium">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/50 text-sm">
                {filtered.map((release) => (
                  <tr
                    key={release.id}
                    onClick={() => openEditor(release)}
                    className="cursor-pointer transition-colors hover:bg-muted/30"
                  >
                    <td className="max-w-lg px-4 py-3.5">
                      <p className="truncate font-medium text-foreground">
                        {release.title}
                      </p>
                      <p className="mt-0.5 line-clamp-1 text-xs text-muted-foreground">
                        {release.description}
                      </p>
                      {release.linkedThreads.length > 0 && (
                        <div className="mt-1.5 flex flex-wrap gap-1.5">
                          {release.linkedThreads.slice(0, 3).map((thread) => (
                            <span
                              key={thread.id}
                              className="inline-flex items-center gap-1 rounded border border-border/70 bg-muted/40 px-1.5 py-0.5 text-[11px] text-muted-foreground"
                            >
                              <Link2
                                className="h-2.5 w-2.5"
                                aria-hidden="true"
                              />
                              <span className="max-w-[160px] truncate">
                                {thread.title}
                              </span>
                            </span>
                          ))}
                          {release.linkedThreads.length > 3 && (
                            <span className="text-[11px] text-muted-foreground">
                              +{release.linkedThreads.length - 3} more
                            </span>
                          )}
                        </div>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-3 py-3.5 text-xs text-muted-foreground">
                      {RELEASE_KIND_LABELS[release.kind]}
                    </td>
                    <td className="whitespace-nowrap px-3 py-3.5">
                      <span
                        className={`inline-flex items-center gap-1.5 text-xs font-medium ${
                          release.publishedAt
                            ? "text-emerald-700 dark:text-emerald-400"
                            : "text-muted-foreground"
                        }`}
                      >
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${
                            release.publishedAt
                              ? "bg-emerald-500"
                              : "bg-muted-foreground/60"
                          }`}
                          aria-hidden="true"
                        />
                        {release.publishedAt ? "Published" : "Draft"}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-3 py-3.5 text-xs tabular-nums text-muted-foreground">
                      {release.publishedAt
                        ? format(new Date(release.publishedAt), "MMM d, yyyy")
                        : release.updatedAt
                          ? `Edited ${formatDistanceToNow(
                              new Date(release.updatedAt),
                              { addSuffix: true },
                            )}`
                          : "Draft"}
                    </td>
                    <td className="whitespace-nowrap px-3 py-3.5 text-xs tabular-nums text-muted-foreground">
                      {release.linkedThreads.length > 0
                        ? `${release.linkedThreads.length} ${
                            release.linkedThreads.length === 1
                              ? "feature"
                              : "features"
                          }`
                        : "—"}
                    </td>
                    <td
                      className="whitespace-nowrap px-4 py-3.5 text-right"
                      onClick={(event) => event.stopPropagation()}
                    >
                      <div className="inline-flex items-center justify-end gap-1">
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => openEditor(release)}
                          className="cursor-pointer text-xs"
                        >
                          Edit
                        </Button>
                        <DropdownMenu.Root>
                          <DropdownMenu.Trigger asChild>
                            <Button
                              size="icon-sm"
                              variant="ghost"
                              aria-label={`Actions for ${release.title}`}
                              className="cursor-pointer text-muted-foreground hover:text-foreground"
                            >
                              <MoreHorizontal className="h-4 w-4" />
                            </Button>
                          </DropdownMenu.Trigger>
                          <DropdownMenu.Portal>
                            <DropdownMenu.Content
                              align="end"
                              sideOffset={4}
                              className="z-50 min-w-40 rounded-lg border border-border bg-popover p-1 text-popover-foreground shadow-lg outline-none"
                            >
                              <DropdownMenu.Item
                                onSelect={() => openEditor(release)}
                                className="flex cursor-pointer items-center gap-2 rounded-md px-2.5 py-1.5 text-xs outline-none data-[highlighted]:bg-accent data-[highlighted]:text-accent-foreground"
                              >
                                <Pencil className="h-3.5 w-3.5 text-muted-foreground" />
                                Edit entry
                              </DropdownMenu.Item>
                              <DropdownMenu.Item
                                disabled={busy}
                                onSelect={() => togglePublishState(release)}
                                className="flex cursor-pointer items-center gap-2 rounded-md px-2.5 py-1.5 text-xs outline-none data-[highlighted]:bg-accent data-[highlighted]:text-accent-foreground data-[disabled]:opacity-50"
                              >
                                <Globe className="h-3.5 w-3.5 text-muted-foreground" />
                                {release.publishedAt
                                  ? "Revert to draft"
                                  : "Publish now"}
                              </DropdownMenu.Item>
                              <DropdownMenu.Separator className="my-1 h-px bg-border/60" />
                              <DropdownMenu.Item
                                disabled={busy}
                                onSelect={() => setDeleting(release)}
                                className="flex cursor-pointer items-center gap-2 rounded-md px-2.5 py-1.5 text-xs text-destructive outline-none data-[highlighted]:bg-destructive/10 data-[disabled]:opacity-50"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                                Delete entry
                              </DropdownMenu.Item>
                            </DropdownMenu.Content>
                          </DropdownMenu.Portal>
                        </DropdownMenu.Root>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState
            icon={ScrollText}
            title={
              hasFilters
                ? "No matching changelog entries"
                : "No changelog entries yet"
            }
            text={
              hasFilters
                ? "Adjust your search or filter to view other releases."
                : "Publish releases, improvements, and bug fixes. Linked feature request followers are automatically notified on publish."
            }
            action={
              hasFilters ? (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setStatusFilter("all");
                    setKindFilter("");
                    setSearch("");
                  }}
                  className="cursor-pointer"
                >
                  Reset filters
                </Button>
              ) : (
                <Button
                  size="sm"
                  onClick={() => openEditor(null)}
                  className="cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Create first entry
                </Button>
              )
            }
          />
        )}
      </div>

      <ChangelogEditorDialog
        key={`${editing?.id ?? "new"}-${dialogOpen ? "open" : "closed"}`}
        open={dialogOpen}
        editing={editing}
        portal={portal}
        token={token}
        busy={busy}
        onOpenChange={(open) => {
          setDialogOpen(open);
          if (!open) setEditing(null);
        }}
        onSave={onSave}
      />

      <DeleteConfirmDialog
        isOpen={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        onConfirm={() => {
          if (!deleting) return;
          onDelete(deleting.id, () => setDeleting(null));
        }}
        title="Delete changelog entry"
        itemName={deleting?.title}
        description={
          deleting?.publishedAt
            ? `Are you sure you want to delete "${deleting.title}"? It will be removed from your public customer portal immediately.`
            : undefined
        }
        isDeleting={busy}
      />
    </div>
  );
}

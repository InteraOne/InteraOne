import { useState } from "react";
import { Link } from "react-router";
import { formatDistanceToNow } from "date-fns";
import {
  ArrowDown,
  ArrowUp,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  Megaphone,
  MessageSquare,
  Search,
  ShieldCheck,
  Star,
  X,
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
import { FilterSelect } from "@/shared/ui/filter-select";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/shared/ui/select";
import { Textarea } from "@/shared/ui/textarea";
import type {
  ManageThreadsSection,
  Thread,
  ThreadManagement,
  ThreadProgress,
} from "../../types/types";
import {
  EmptyState,
  THREAD_CATEGORY_LABELS,
  ThreadStatusText,
  VisibilityText,
} from "./manage-shared";

type ThreadScope = "discussions" | "moderation" | "featured";

interface ManageThreadsTableProps {
  mode: ThreadScope;
  portal: ThreadManagement;
  page: number;
  search: string;
  category: string;
  status: string;
  visibility: string;
  busy: boolean;
  onModeChange: (mode: ManageThreadsSection) => void;
  setPage: (value: number) => void;
  setSearch: (value: string) => void;
  setCategory: (value: string) => void;
  setStatus: (value: string) => void;
  setVisibility: (value: string) => void;
  onClearFilters: () => void;
  onUpdate: (
    thread: Thread,
    body: {
      public?: boolean;
      featured?: boolean;
      featuredKind?: Thread["featuredKind"];
      status?: string;
      progress?: ThreadProgress;
    },
  ) => void;
  onReorder: (thread: Thread, direction: "up" | "down") => void;
  onPublishAnnouncement: (title: string, text: string, done: () => void) => void;
}

const SCOPE_TABS: Array<{
  id: ThreadScope;
  label: string;
}> = [
  { id: "discussions", label: "All threads" },
  { id: "moderation", label: "Moderation" },
  { id: "featured", label: "Featured" },
];

export function ManageThreadsTable({
  mode,
  portal,
  page,
  search,
  category,
  status,
  visibility,
  busy,
  onModeChange,
  setPage,
  setSearch,
  setCategory,
  setStatus,
  setVisibility,
  onClearFilters,
  onUpdate,
  onReorder,
  onPublishAnnouncement,
}: ManageThreadsTableProps) {
  const [composerOpen, setComposerOpen] = useState(false);
  const [announcementTitle, setAnnouncementTitle] = useState("");
  const [announcementText, setAnnouncementText] = useState("");

  const start = portal.resultCount ? page * 30 + 1 : 0;
  const end = Math.min((page + 1) * 30, portal.resultCount);
  const hasFilters = Boolean(search || category || status || visibility);

  return (
    <section className="mt-6 border border-border bg-card">
      {/* Top Bar: Scope Switcher + Action */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border px-5 py-3.5">
        <div
          role="tablist"
          aria-label="Threads view"
          className="inline-flex flex-wrap items-center gap-1 rounded-md border border-border bg-muted/30 p-0.5"
        >
          {SCOPE_TABS.map((tab) => {
            const active = mode === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => onModeChange(tab.id)}
                className={`cursor-pointer rounded px-3 py-1.5 text-xs font-medium transition-colors ${
                  active
                    ? "bg-card text-foreground shadow-xs"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {tab.label}
                {tab.id === "moderation" && portal.overview.hidden > 0 && (
                  <span className="ml-1.5 text-amber-600 dark:text-amber-400">
                    ({portal.overview.hidden})
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-3">
          <span className="text-xs tabular-nums text-muted-foreground">
            {portal.resultCount}{" "}
            {portal.resultCount === 1 ? "thread" : "threads"}
          </span>
          {mode === "featured" && (
            <Button
              size="sm"
              onClick={() => setComposerOpen(true)}
              className="cursor-pointer"
            >
              <Megaphone className="h-3.5 w-3.5" />
              New announcement
            </Button>
          )}
        </div>
      </div>

      {/* Moderation Summary Strip */}
      {mode === "moderation" && (
        <div className="grid divide-y divide-border border-b border-border sm:grid-cols-3 sm:divide-x sm:divide-y-0">
          {[
            { label: "Published posts", value: portal.overview.communityActivity },
            { label: "Hidden posts", value: portal.overview.hidden },
            { label: "Feature votes", value: portal.overview.featureVotes },
          ].map((item) => (
            <div key={item.label} className="px-5 py-3.5">
              <p className="text-xs font-medium text-muted-foreground">
                {item.label}
              </p>
              <p className="mt-1 text-xl font-semibold tabular-nums text-foreground">
                {item.value}
              </p>
            </div>
          ))}
        </div>
      )}

      {/* Search & Filters */}
      <div className="flex flex-col gap-3 border-b border-border px-5 py-3.5 lg:flex-row lg:items-center lg:justify-between">
        <div className="relative min-w-0 flex-1 lg:max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            className="h-9 bg-background pl-9 pr-8 shadow-none"
            placeholder="Search by thread title…"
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
            ariaLabel="Category"
            value={category}
            onValueChange={setCategory}
            className="h-9 bg-background"
            options={[
              { value: "", label: "All categories" },
              ...(mode === "discussions"
                ? [{ value: "support", label: "Private support" }]
                : []),
              { value: "discussion", label: "Discussions" },
              { value: "question", label: "Questions" },
              { value: "bug", label: "Bug reports" },
              { value: "feature", label: "Feature requests" },
            ]}
          />
          <FilterSelect
            ariaLabel="Status"
            value={status}
            onValueChange={setStatus}
            className="h-9 bg-background"
            options={[
              { value: "", label: "All statuses" },
              { value: "open", label: "Open" },
              { value: "resolved", label: "Resolved" },
              { value: "closed", label: "Closed" },
            ]}
          />
          <FilterSelect
            ariaLabel="Visibility"
            value={visibility}
            onValueChange={setVisibility}
            className="h-9 bg-background"
            options={[
              { value: "", label: "All visibility" },
              { value: "public", label: "Public" },
              { value: "private", label: "Private" },
            ]}
          />
          {hasFilters && (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={onClearFilters}
              className="cursor-pointer text-xs text-muted-foreground"
            >
              Clear
            </Button>
          )}
        </div>
      </div>

      {/* Table */}
      {portal.threads.length > 0 ? (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] border-collapse text-left">
            <thead>
              <tr className="border-b border-border bg-muted/25 text-xs font-medium text-muted-foreground">
                <th className="px-5 py-2.5 font-medium">Thread</th>
                <th className="px-3 py-2.5 font-medium">Category</th>
                <th className="px-3 py-2.5 font-medium">Status</th>
                <th className="px-3 py-2.5 font-medium">Roadmap</th>
                <th className="px-3 py-2.5 font-medium">Visibility</th>
                <th className="px-3 py-2.5 font-medium">Updated</th>
                <th className="px-5 py-2.5 text-right font-medium">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/70 text-sm">
              {portal.threads.map((thread, index) => (
                <tr
                  key={thread.id}
                  className="transition-colors hover:bg-muted/20"
                >
                  <td className="max-w-xs px-5 py-3.5">
                    <Link
                      className="block truncate font-medium text-foreground hover:text-primary-emphasis hover:underline"
                      to={`/dashboard/conversations/inbox/chat/${thread.id}`}
                      title={thread.title}
                    >
                      {thread.title}
                    </Link>
                    {thread.featured && mode !== "discussions" && (
                      <div className="mt-1.5 max-w-[180px]">
                        <Select
                          value={thread.featuredKind || "featured"}
                          disabled={busy}
                          onValueChange={(value) =>
                            onUpdate(thread, {
                              featuredKind: value as Thread["featuredKind"],
                            })
                          }
                        >
                          <SelectTrigger
                            aria-label={`Featured placement for ${thread.title}`}
                            className="h-7 bg-background px-2 text-xs shadow-none"
                          >
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="featured">Featured</SelectItem>
                            <SelectItem value="pinned">Pinned</SelectItem>
                            {thread.official && (
                              <SelectItem value="announcement">
                                Official announcement
                              </SelectItem>
                            )}
                          </SelectContent>
                        </Select>
                      </div>
                    )}
                  </td>

                  <td className="whitespace-nowrap px-3 py-3.5 text-xs text-muted-foreground">
                    {THREAD_CATEGORY_LABELS[thread.category]}
                  </td>

                  <td className="whitespace-nowrap px-3 py-3.5">
                    <ThreadStatusText value={thread.status} />
                  </td>

                  <td className="w-[148px] px-3 py-3.5">
                    {thread.category === "feature" ? (
                      <Select
                        value={thread.progress || "under_review"}
                        disabled={busy}
                        onValueChange={(value) =>
                          onUpdate(thread, {
                            progress: value as ThreadProgress,
                          })
                        }
                      >
                        <SelectTrigger
                          aria-label={`Roadmap status for ${thread.title}`}
                          className="h-8 bg-background px-2.5 text-xs shadow-none"
                        >
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="under_review">
                            Under review
                          </SelectItem>
                          <SelectItem value="planned">Planned</SelectItem>
                          <SelectItem value="in_progress">
                            In progress
                          </SelectItem>
                          <SelectItem value="shipped">Shipped</SelectItem>
                        </SelectContent>
                      </Select>
                    ) : (
                      <span className="text-xs text-muted-foreground">—</span>
                    )}
                  </td>

                  <td className="whitespace-nowrap px-3 py-3.5">
                    <VisibilityText isPublic={thread.public} />
                  </td>

                  <td className="whitespace-nowrap px-3 py-3.5 text-xs text-muted-foreground">
                    {formatDistanceToNow(new Date(thread.updatedAt), {
                      addSuffix: true,
                    })}
                  </td>

                  <td className="whitespace-nowrap px-5 py-3.5 text-right">
                    <div className="inline-flex items-center justify-end gap-1">
                      {mode === "featured" ? (
                        <>
                          <Button
                            size="icon-sm"
                            variant="ghost"
                            disabled={busy || (page === 0 && index === 0)}
                            aria-label={`Move ${thread.title} up`}
                            onClick={() => onReorder(thread, "up")}
                            className="cursor-pointer"
                          >
                            <ArrowUp className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            size="icon-sm"
                            variant="ghost"
                            disabled={
                              busy ||
                              (index === portal.threads.length - 1 &&
                                (page + 1) * 30 >= portal.resultCount)
                            }
                            aria-label={`Move ${thread.title} down`}
                            onClick={() => onReorder(thread, "down")}
                            className="cursor-pointer"
                          >
                            <ArrowDown className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            disabled={busy}
                            onClick={() =>
                              onUpdate(thread, { featured: false })
                            }
                            className="cursor-pointer text-muted-foreground hover:text-foreground"
                          >
                            Unfeature
                          </Button>
                        </>
                      ) : mode === "moderation" ? (
                        <>
                          <Button
                            size="sm"
                            variant="ghost"
                            disabled={busy || !thread.public}
                            onClick={() =>
                              onUpdate(thread, { featured: !thread.featured })
                            }
                            className="cursor-pointer"
                          >
                            <Star
                              className={`h-3.5 w-3.5 ${
                                thread.featured
                                  ? "fill-amber-500 text-amber-500"
                                  : ""
                              }`}
                            />
                            {thread.featured ? "Featured" : "Feature"}
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            disabled={busy}
                            onClick={() =>
                              onUpdate(thread, { public: !thread.public })
                            }
                            className="cursor-pointer"
                          >
                            {thread.public ? (
                              <EyeOff className="h-3.5 w-3.5" />
                            ) : (
                              <Eye className="h-3.5 w-3.5" />
                            )}
                            {thread.public ? "Hide" : "Publish"}
                          </Button>
                        </>
                      ) : (
                        <>
                          <Button
                            size="sm"
                            variant="ghost"
                            disabled={busy || thread.status === "closed"}
                            onClick={() =>
                              onUpdate(thread, {
                                status:
                                  thread.status === "open"
                                    ? "resolved"
                                    : "open",
                              })
                            }
                            className="cursor-pointer"
                          >
                            {thread.status === "open" ? "Resolve" : "Reopen"}
                          </Button>
                          <Button
                            size="icon-sm"
                            variant="ghost"
                            asChild
                            className="cursor-pointer"
                          >
                            <Link
                              aria-label="Open thread"
                              to={`/dashboard/conversations/inbox/chat/${thread.id}`}
                            >
                              <ChevronRight className="h-4 w-4" />
                            </Link>
                          </Button>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <EmptyState
          icon={mode === "moderation" ? ShieldCheck : MessageSquare}
          title="No threads found"
          text={
            hasFilters
              ? "Try adjusting your search or active filters."
              : mode === "featured"
                ? "Feature a public thread from Moderation or publish an announcement."
                : "New Threads activity will appear here."
          }
        />
      )}

      {/* Pagination Footer */}
      <div className="flex items-center justify-between border-t border-border px-5 py-3">
        <p className="text-xs text-muted-foreground">
          {portal.resultCount
            ? `Showing ${start}–${end} of ${portal.resultCount}`
            : "0 results"}
        </p>
        <div className="flex items-center gap-1">
          <Button
            size="icon-sm"
            variant="ghost"
            disabled={!page}
            onClick={() => setPage(page - 1)}
            aria-label="Previous page"
            className="cursor-pointer"
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <Button
            size="icon-sm"
            variant="ghost"
            disabled={end >= portal.resultCount}
            onClick={() => setPage(page + 1)}
            aria-label="Next page"
            className="cursor-pointer"
          >
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
      </div>

      {/* Announcement Dialog */}
      <Dialog open={composerOpen} onOpenChange={setComposerOpen}>
        <DialogContent className="gap-0 p-0 sm:max-w-lg">
          <DialogHeader className="border-b border-border/60 px-6 py-4">
            <DialogTitle>Publish announcement</DialogTitle>
            <DialogDescription>
              Official announcements appear in your portal&apos;s Featured tab.
            </DialogDescription>
          </DialogHeader>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              if (!announcementTitle.trim() || !announcementText.trim()) return;
              onPublishAnnouncement(
                announcementTitle.trim(),
                announcementText.trim(),
                () => {
                  setAnnouncementTitle("");
                  setAnnouncementText("");
                  setComposerOpen(false);
                },
              );
            }}
          >
            <div className="space-y-4 px-6 py-5">
              <div className="space-y-1.5">
                <Label htmlFor="announcement-title">Title</Label>
                <Input
                  id="announcement-title"
                  placeholder="Announcement headline"
                  value={announcementTitle}
                  maxLength={180}
                  onChange={(event) => setAnnouncementTitle(event.target.value)}
                  required
                  className="h-9 bg-background shadow-none"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="announcement-body">Message</Label>
                <Textarea
                  id="announcement-body"
                  placeholder="What should customers know?"
                  value={announcementText}
                  maxLength={12000}
                  onChange={(event) => setAnnouncementText(event.target.value)}
                  className="min-h-28 bg-background shadow-none"
                  required
                />
              </div>
            </div>
            <DialogFooter className="border-t border-border/60 bg-muted/20 px-6 py-3.5">
              <Button
                type="button"
                variant="outline"
                onClick={() => setComposerOpen(false)}
                className="cursor-pointer"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={
                  busy || !announcementTitle.trim() || !announcementText.trim()
                }
                className="cursor-pointer"
              >
                Publish announcement
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </section>
  );
}

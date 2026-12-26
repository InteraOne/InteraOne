import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router";
import { DropdownMenu } from "radix-ui";
import { formatDistanceToNow } from "date-fns";
import { toast } from "sonner";
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  Flag,
  Inbox,
  Megaphone,
  MessageSquare,
  MoreHorizontal,
  PanelRight,
  RotateCcw,
  Search,
  ShieldCheck,
  Star,
  Trash2,
  X,
} from "lucide-react";
import { threadsApi } from "../../api/threads.api";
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
import { THREAD_CATEGORY_LABELS } from "./manage-constants";
import {
  EmptyState,
  ThreadStatusText,
  VisibilityText,
} from "./manage-shared";
import type { ThreadUpdatePatch } from "./thread-detail-drawer";

type ThreadScope = "discussions" | "moderation" | "featured";

const PAGE_SIZE = 30;

interface ManageThreadsTableProps {
  mode: ThreadScope;
  portal: ThreadManagement;
  page: number;
  search: string;
  category: string;
  status: string;
  visibility: string;
  progress: string;
  escalated: boolean;
  busy: boolean;
  fetching: boolean;
  onModeChange: (mode: ManageThreadsSection) => void;
  setPage: (value: number) => void;
  setSearch: (value: string) => void;
  setCategory: (value: string) => void;
  setStatus: (value: string) => void;
  setVisibility: (value: string) => void;
  setProgress: (value: string) => void;
  setEscalated: (value: boolean) => void;
  onClearFilters: () => void;
  onInspectThread: (thread: Thread) => void;
  onUpdate: (thread: Thread, body: ThreadUpdatePatch) => void;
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
  progress,
  escalated,
  busy,
  fetching,
  onModeChange,
  setPage,
  setSearch,
  setCategory,
  setStatus,
  setVisibility,
  setProgress,
  setEscalated,
  onClearFilters,
  onInspectThread,
  onUpdate,
  onReorder,
  onPublishAnnouncement,
}: ManageThreadsTableProps) {
  const [searchInput, setSearchInput] = useState(search);
  const [composerOpen, setComposerOpen] = useState(false);
  const [announcementTitle, setAnnouncementTitle] = useState("");
  const [announcementText, setAnnouncementText] = useState("");

  useEffect(() => {
    setSearchInput(search);
  }, [search]);

  useEffect(() => {
    if (searchInput === search) return;
    const timer = window.setTimeout(() => {
      setSearch(searchInput);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [searchInput, search, setSearch]);

  const totalPages = Math.max(1, Math.ceil(portal.resultCount / PAGE_SIZE));
  const start = portal.resultCount ? page * PAGE_SIZE + 1 : 0;
  const end = Math.min((page + 1) * PAGE_SIZE, portal.resultCount);
  const hasFilters = Boolean(
    search || category || status || visibility || progress || escalated,
  );
  const featuredCount = portal.overview.featured ?? 0;

  const queryClient = useQueryClient();
  const token = localStorage.getItem("token") || "";
  const [resolvingReportId, setResolvingReportId] = useState<string | null>(
    null,
  );
  const reportedRepliesQuery = useQuery({
    queryKey: ["threads-reported-replies", token],
    queryFn: () => threadsApi.listReportedReplies(token),
    enabled: Boolean(token) && mode === "moderation",
  });

  const handleResolveReport = async (
    messageId: string,
    action: "dismiss" | "remove",
  ) => {
    setResolvingReportId(messageId);
    try {
      await threadsApi.resolveReportedReply(token, messageId, action);
      toast.success(
        action === "remove"
          ? "Reply removed from thread"
          : "Report dismissed",
      );
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: ["threads-reported-replies"],
        }),
        queryClient.invalidateQueries({ queryKey: ["threads-manage"] }),
      ]);
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Could not update report",
      );
    } finally {
      setResolvingReportId(null);
    }
  };

  return (
    <div className="mt-6 space-y-5">
      {/* Scope Switcher + Primary Action */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div
          role="tablist"
          aria-label="Threads view"
          className="inline-flex flex-wrap items-center gap-0.5 rounded-xl border border-border/60 bg-card p-1 shadow-2xs"
        >
          {SCOPE_TABS.map((tab) => {
            const active = mode === tab.id;
            const moderationCount =
              (portal.overview.hidden || 0) +
              (portal.overview.reportedReplies || 0);
            const badge =
              tab.id === "moderation" && moderationCount > 0
                ? moderationCount
                : tab.id === "featured" && featuredCount > 0
                  ? featuredCount
                  : null;

            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => onModeChange(tab.id)}
                className={`cursor-pointer rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                  active
                    ? "bg-muted text-foreground"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {tab.label}
                {badge !== null && (
                  <span
                    className={`ml-1.5 tabular-nums ${
                      tab.id === "moderation"
                        ? "text-amber-700 dark:text-amber-400"
                        : "text-muted-foreground"
                    }`}
                  >
                    {badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-3">
          <span className="text-xs tabular-nums text-muted-foreground">
            {portal.resultCount.toLocaleString()}{" "}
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

      {/* Moderation Summary Cards */}
      {mode === "moderation" && (
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-4">
            {[
              {
                label: "Reported replies",
                value: portal.overview.reportedReplies ?? 0,
                onClick: () => void reportedRepliesQuery.refetch(),
              },
              {
                label: "Published posts",
                value: portal.overview.communityActivity,
                onClick: () => setVisibility("public"),
              },
              {
                label: "Hidden posts",
                value: portal.overview.hidden,
                onClick: () => setVisibility("private"),
              },
              {
                label: "Feature votes",
                value: portal.overview.featureVotes,
                onClick: () => setCategory("feature"),
              },
            ].map((item) => (
              <button
                key={item.label}
                type="button"
                onClick={item.onClick}
                className="cursor-pointer rounded-xl border border-border/60 bg-card px-5 py-4 text-left shadow-2xs transition-all hover:border-border hover:shadow-xs"
              >
                <p className="text-xs font-medium text-muted-foreground">
                  {item.label}
                </p>
                <p className="mt-2 text-2xl font-semibold tabular-nums text-foreground">
                  {item.value.toLocaleString()}
                </p>
              </button>
            ))}
          </div>

          {reportedRepliesQuery.data && reportedRepliesQuery.data.length > 0 && (
            <div className="overflow-hidden rounded-xl border border-amber-500/30 bg-card shadow-2xs">
              <div className="flex items-center justify-between border-b border-border/70 bg-amber-500/5 px-4 py-3">
                <div className="flex items-center gap-2 text-xs font-semibold text-foreground">
                  <Flag className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
                  Reported replies ({reportedRepliesQuery.data.length})
                </div>
                <span className="text-[11px] text-muted-foreground">
                  Review flagged community replies
                </span>
              </div>
              <div className="divide-y divide-border/70">
                {reportedRepliesQuery.data.map((report) => {
                  const isBusy = resolvingReportId === report.id;
                  return (
                    <div
                      key={report.id}
                      className="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-start sm:justify-between"
                    >
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className="font-semibold text-foreground">
                            {report.author}
                          </span>
                          <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-amber-700 dark:text-amber-300">
                            {report.reportCount}{" "}
                            {report.reportCount === 1 ? "report" : "reports"}
                          </span>
                          <span className="text-muted-foreground">in</span>
                          <Link
                            to={`/dashboard/conversations/inbox/chat/${report.threadId}`}
                            className="truncate font-medium text-primary hover:underline"
                          >
                            {report.threadTitle}
                          </Link>
                          <span className="text-muted-foreground">
                            ·{" "}
                            {formatDistanceToNow(new Date(report.createdAt), {
                              addSuffix: true,
                            })}
                          </span>
                        </div>
                        <p className="line-clamp-3 whitespace-pre-wrap break-words text-xs leading-relaxed text-foreground/90">
                          {report.content || "(Attachment only)"}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <Button
                          type="button"
                          size="xs"
                          variant="outline"
                          disabled={isBusy}
                          onClick={() =>
                            void handleResolveReport(report.id, "dismiss")
                          }
                          className="cursor-pointer"
                        >
                          Dismiss
                        </Button>
                        <Button
                          type="button"
                          size="xs"
                          variant="destructive"
                          disabled={isBusy}
                          onClick={() =>
                            void handleResolveReport(report.id, "remove")
                          }
                          className="cursor-pointer"
                        >
                          <Trash2 className="h-3 w-3" />
                          Remove reply
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Search & Filters */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="relative min-w-0 flex-1 lg:max-w-sm">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            className="h-9 rounded-lg border-border/60 bg-card pl-8.5 pr-8 text-xs shadow-2xs"
            placeholder="Search by thread title…"
            aria-label="Search threads"
            value={searchInput}
            onChange={(event) => setSearchInput(event.target.value)}
          />
          {searchInput && (
            <button
              type="button"
              aria-label="Clear search"
              onClick={() => {
                setSearchInput("");
                setSearch("");
              }}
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
            onValueChange={(next) => {
              setCategory(next);
              if (next && next !== "feature" && progress) setProgress("");
            }}
            className="h-9 rounded-lg border-border/60 bg-card text-xs shadow-2xs"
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
            className="h-9 rounded-lg border-border/60 bg-card text-xs shadow-2xs"
            options={[
              { value: "", label: "All statuses" },
              { value: "open", label: "Open" },
              { value: "resolved", label: "Resolved" },
              { value: "closed", label: "Closed" },
            ]}
          />
          {(!category || category === "feature") && (
            <FilterSelect
              ariaLabel="Roadmap stage"
              value={progress}
              onValueChange={setProgress}
              className="h-9 rounded-lg border-border/60 bg-card text-xs shadow-2xs"
              options={[
                { value: "", label: "All roadmap" },
                { value: "under_review", label: "Under review" },
                { value: "planned", label: "Planned" },
                { value: "in_progress", label: "In progress" },
                { value: "shipped", label: "Shipped" },
              ]}
            />
          )}
          {mode !== "featured" && (
            <FilterSelect
              ariaLabel="Visibility"
              value={visibility}
              onValueChange={setVisibility}
              className="h-9 rounded-lg border-border/60 bg-card text-xs shadow-2xs"
              options={[
                { value: "", label: "All visibility" },
                { value: "public", label: "Public" },
                { value: "private", label: "Private" },
              ]}
            />
          )}
          {mode === "discussions" &&
            (portal.overview.escalations > 0 || escalated) && (
              <button
                type="button"
                aria-pressed={escalated}
                onClick={() => setEscalated(!escalated)}
                className={`inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium shadow-2xs transition-colors ${
                  escalated
                    ? "border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-300"
                    : "border-border/60 bg-card text-muted-foreground hover:text-foreground"
                }`}
              >
                <AlertCircle className="h-3.5 w-3.5" aria-hidden="true" />
                Escalated
                {portal.overview.escalations > 0 && (
                  <span className="tabular-nums">
                    ({portal.overview.escalations})
                  </span>
                )}
              </button>
            )}
          {hasFilters && (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => {
                setSearchInput("");
                onClearFilters();
              }}
              className="h-9 cursor-pointer text-xs text-muted-foreground hover:text-foreground"
            >
              Reset
            </Button>
          )}
        </div>
      </div>

      {/* Table Surface */}
      <div
        className={`overflow-hidden rounded-xl border border-border/60 bg-card shadow-2xs transition-opacity ${
          fetching ? "opacity-60" : "opacity-100"
        }`}
      >
        {portal.threads.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] border-collapse text-left">
              <thead>
                <tr className="border-b border-border/60 bg-muted/30 text-[11px] font-medium uppercase tracking-[0.06em] text-muted-foreground">
                  <th className="px-4 py-2.5 font-medium">Thread</th>
                  <th className="px-3 py-2.5 font-medium">Category</th>
                  <th className="px-3 py-2.5 font-medium">Status</th>
                  <th className="px-3 py-2.5 font-medium">Roadmap</th>
                  <th className="px-3 py-2.5 font-medium">Activity</th>
                  <th className="px-3 py-2.5 font-medium">Visibility</th>
                  <th className="px-3 py-2.5 font-medium">Updated</th>
                  <th className="px-4 py-2.5 text-right font-medium">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/50 text-sm">
                {portal.threads.map((thread, index) => {
                  const isCommunity = thread.category !== "support";
                  return (
                    <tr
                      key={thread.id}
                      onClick={() => onInspectThread(thread)}
                      className="cursor-pointer transition-colors hover:bg-muted/30"
                    >
                      <td className="max-w-xs px-4 py-3.5">
                        <div className="flex items-center gap-2">
                          <span
                            className="truncate font-medium text-foreground"
                            title={thread.title}
                          >
                            {thread.title}
                          </span>
                          {thread.humanSupport && (
                            <span className="shrink-0 rounded border border-amber-500/30 bg-amber-500/10 px-1.5 py-0.5 text-[10px] font-medium text-amber-700 dark:text-amber-400">
                              Escalated
                            </span>
                          )}
                          {thread.official && (
                            <span className="shrink-0 rounded border border-border/70 bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
                              Team
                            </span>
                          )}
                          {thread.featured && mode !== "featured" && (
                            <Star
                              className="h-3 w-3 shrink-0 fill-amber-500 text-amber-500"
                              aria-label="Featured"
                            />
                          )}
                        </div>
                        {thread.featured && mode === "featured" && (
                          <div
                            className="mt-1.5 max-w-[168px]"
                            onClick={(event) => event.stopPropagation()}
                          >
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
                                className="h-7 rounded-md border-border/70 bg-background px-2 text-xs shadow-none"
                              >
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="featured">
                                  Featured
                                </SelectItem>
                                <SelectItem value="pinned">Pinned</SelectItem>
                                {thread.official && (
                                  <SelectItem value="announcement">
                                    Announcement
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

                      <td
                        className="w-[144px] px-3 py-3.5"
                        onClick={(event) => event.stopPropagation()}
                      >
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
                              className="h-7.5 rounded-md border-border/70 bg-background px-2 text-xs shadow-none"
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
                          <span className="text-xs text-muted-foreground">
                            —
                          </span>
                        )}
                      </td>

                      <td className="whitespace-nowrap px-3 py-3.5 text-xs tabular-nums text-muted-foreground">
                        <div className="inline-flex items-center gap-3">
                          <span
                            className="inline-flex items-center gap-1"
                            title="Replies"
                          >
                            <MessageSquare
                              className="h-3 w-3"
                              aria-hidden="true"
                            />
                            {thread.replyCount ?? 0}
                          </span>
                          {thread.category === "feature" && (
                            <span
                              className="inline-flex items-center gap-0.5"
                              title="Upvotes"
                            >
                              <ArrowUp className="h-3 w-3" aria-hidden="true" />
                              {thread.votes ?? 0}
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="whitespace-nowrap px-3 py-3.5">
                        <VisibilityText isPublic={thread.public} />
                      </td>

                      <td className="whitespace-nowrap px-3 py-3.5 text-xs tabular-nums text-muted-foreground">
                        {formatDistanceToNow(new Date(thread.updatedAt), {
                          addSuffix: true,
                        })}
                      </td>

                      <td
                        className="whitespace-nowrap px-4 py-3.5 text-right"
                        onClick={(event) => event.stopPropagation()}
                      >
                        <div className="inline-flex items-center justify-end gap-1">
                          {mode === "featured" && (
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
                                    (page + 1) * PAGE_SIZE >=
                                      portal.resultCount)
                                }
                                aria-label={`Move ${thread.title} down`}
                                onClick={() => onReorder(thread, "down")}
                                className="cursor-pointer"
                              >
                                <ArrowDown className="h-3.5 w-3.5" />
                              </Button>
                            </>
                          )}

                          {mode === "moderation" && (
                            <Button
                              size="sm"
                              variant="ghost"
                              disabled={busy}
                              onClick={() =>
                                onUpdate(thread, { public: !thread.public })
                              }
                              className="cursor-pointer text-xs"
                            >
                              {thread.public ? (
                                <EyeOff className="h-3.5 w-3.5" />
                              ) : (
                                <Eye className="h-3.5 w-3.5" />
                              )}
                              {thread.public ? "Hide" : "Publish"}
                            </Button>
                          )}

                          <DropdownMenu.Root>
                            <DropdownMenu.Trigger asChild>
                              <Button
                                size="icon-sm"
                                variant="ghost"
                                aria-label={`Actions for ${thread.title}`}
                                className="cursor-pointer text-muted-foreground hover:text-foreground"
                              >
                                <MoreHorizontal className="h-4 w-4" />
                              </Button>
                            </DropdownMenu.Trigger>
                            <DropdownMenu.Portal>
                              <DropdownMenu.Content
                                align="end"
                                sideOffset={4}
                                className="z-50 min-w-44 rounded-lg border border-border bg-popover p-1 text-popover-foreground shadow-lg outline-none"
                              >
                                <DropdownMenu.Item
                                  onSelect={() => onInspectThread(thread)}
                                  className="flex cursor-pointer items-center gap-2 rounded-md px-2.5 py-1.5 text-xs outline-none data-[highlighted]:bg-accent data-[highlighted]:text-accent-foreground"
                                >
                                  <PanelRight className="h-3.5 w-3.5 text-muted-foreground" />
                                  Inspect details
                                </DropdownMenu.Item>
                                <DropdownMenu.Item asChild>
                                  <Link
                                    to={`/dashboard/conversations/inbox/chat/${thread.id}`}
                                    className="flex cursor-pointer items-center gap-2 rounded-md px-2.5 py-1.5 text-xs outline-none data-[highlighted]:bg-accent data-[highlighted]:text-accent-foreground"
                                  >
                                    <Inbox className="h-3.5 w-3.5 text-muted-foreground" />
                                    Open in inbox
                                  </Link>
                                </DropdownMenu.Item>

                                <DropdownMenu.Separator className="my-1 h-px bg-border/60" />

                                {thread.status !== "closed" && (
                                  <DropdownMenu.Item
                                    disabled={busy}
                                    onSelect={() =>
                                      onUpdate(thread, {
                                        status:
                                          thread.status === "open"
                                            ? "resolved"
                                            : "open",
                                      })
                                    }
                                    className="flex cursor-pointer items-center gap-2 rounded-md px-2.5 py-1.5 text-xs outline-none data-[highlighted]:bg-accent data-[highlighted]:text-accent-foreground data-[disabled]:opacity-50"
                                  >
                                    {thread.status === "open" ? (
                                      <CheckCircle2 className="h-3.5 w-3.5 text-muted-foreground" />
                                    ) : (
                                      <RotateCcw className="h-3.5 w-3.5 text-muted-foreground" />
                                    )}
                                    {thread.status === "open"
                                      ? "Mark resolved"
                                      : "Reopen thread"}
                                  </DropdownMenu.Item>
                                )}

                                {isCommunity && (
                                  <>
                                    <DropdownMenu.Item
                                      disabled={busy}
                                      onSelect={() =>
                                        onUpdate(thread, {
                                          public: !thread.public,
                                        })
                                      }
                                      className="flex cursor-pointer items-center gap-2 rounded-md px-2.5 py-1.5 text-xs outline-none data-[highlighted]:bg-accent data-[highlighted]:text-accent-foreground data-[disabled]:opacity-50"
                                    >
                                      {thread.public ? (
                                        <EyeOff className="h-3.5 w-3.5 text-muted-foreground" />
                                      ) : (
                                        <Eye className="h-3.5 w-3.5 text-muted-foreground" />
                                      )}
                                      {thread.public
                                        ? "Hide from portal"
                                        : "Publish to portal"}
                                    </DropdownMenu.Item>

                                    <DropdownMenu.Item
                                      disabled={busy || !thread.public}
                                      onSelect={() =>
                                        onUpdate(thread, {
                                          featured: !thread.featured,
                                        })
                                      }
                                      className="flex cursor-pointer items-center gap-2 rounded-md px-2.5 py-1.5 text-xs outline-none data-[highlighted]:bg-accent data-[highlighted]:text-accent-foreground data-[disabled]:opacity-50"
                                    >
                                      <Star
                                        className={`h-3.5 w-3.5 ${
                                          thread.featured
                                            ? "fill-amber-500 text-amber-500"
                                            : "text-muted-foreground"
                                        }`}
                                      />
                                      {thread.featured
                                        ? "Remove from featured"
                                        : "Feature on portal"}
                                    </DropdownMenu.Item>
                                  </>
                                )}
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
        ) : (
          <EmptyState
            icon={mode === "moderation" ? ShieldCheck : MessageSquare}
            title={
              hasFilters
                ? "No matching threads"
                : mode === "featured"
                  ? "No featured threads yet"
                  : mode === "moderation"
                    ? "No community posts to moderate"
                    : "No threads yet"
            }
            text={
              hasFilters
                ? "Adjust your search query or clear active filters to see more threads."
                : mode === "featured"
                  ? "Publish an official team announcement or feature a public discussion from Moderation."
                  : mode === "moderation"
                    ? "Public questions, discussions, bug reports, and feature requests will appear here."
                    : "Customer support requests and community discussions will appear here as they arrive."
            }
            action={
              hasFilters ? (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setSearchInput("");
                    onClearFilters();
                  }}
                  className="cursor-pointer"
                >
                  Reset filters
                </Button>
              ) : mode === "featured" ? (
                <>
                  <Button
                    size="sm"
                    onClick={() => setComposerOpen(true)}
                    className="cursor-pointer"
                  >
                    <Megaphone className="h-3.5 w-3.5" />
                    New announcement
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => onModeChange("moderation")}
                    className="cursor-pointer"
                  >
                    Browse moderation
                  </Button>
                </>
              ) : !portal.enabled ? (
                <Button
                  size="sm"
                  onClick={() => onModeChange("branding")}
                  className="cursor-pointer"
                >
                  Publish portal
                </Button>
              ) : undefined
            }
          />
        )}
      </div>

      {/* Pagination */}
      {portal.resultCount > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <p className="text-xs tabular-nums text-muted-foreground">
            Showing {start.toLocaleString()}–{end.toLocaleString()} of{" "}
            {portal.resultCount.toLocaleString()}
          </p>

          <div className="flex items-center gap-2">
            <span className="text-xs tabular-nums text-muted-foreground">
              Page {page + 1} of {totalPages}
            </span>
            <div className="flex items-center gap-1">
              <Button
                size="icon-sm"
                variant="outline"
                disabled={page === 0 || fetching}
                onClick={() => setPage(page - 1)}
                aria-label="Previous page"
                className="cursor-pointer"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </Button>
              <Button
                size="icon-sm"
                variant="outline"
                disabled={end >= portal.resultCount || fetching}
                onClick={() => setPage(page + 1)}
                aria-label="Next page"
                className="cursor-pointer"
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Announcement Dialog */}
      <Dialog open={composerOpen} onOpenChange={setComposerOpen}>
        <DialogContent className="gap-0 p-0 sm:max-w-lg">
          <DialogHeader className="border-b border-border px-6 py-4">
            <DialogTitle>Publish announcement</DialogTitle>
            <DialogDescription>
              Official announcements are published immediately and pinned in
              your portal&apos;s Featured tab.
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
                <div className="flex items-center justify-between">
                  <Label htmlFor="announcement-title">Headline</Label>
                  <span className="text-[11px] tabular-nums text-muted-foreground">
                    {announcementTitle.length}/180
                  </span>
                </div>
                <Input
                  id="announcement-title"
                  placeholder="e.g. Scheduled maintenance this Sunday"
                  value={announcementTitle}
                  maxLength={180}
                  onChange={(event) => setAnnouncementTitle(event.target.value)}
                  required
                  className="h-9 bg-background shadow-none"
                />
              </div>
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label htmlFor="announcement-body">Message</Label>
                  <span className="text-[11px] tabular-nums text-muted-foreground">
                    {announcementText.length.toLocaleString()}/12,000
                  </span>
                </div>
                <Textarea
                  id="announcement-body"
                  placeholder="Share details customers should know…"
                  value={announcementText}
                  maxLength={12000}
                  onChange={(event) => setAnnouncementText(event.target.value)}
                  className="min-h-32 bg-background shadow-none"
                  required
                />
              </div>
            </div>
            <DialogFooter className="border-t border-border bg-muted/20 px-6 py-3.5">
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
                {busy ? "Publishing…" : "Publish announcement"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

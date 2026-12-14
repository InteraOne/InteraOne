import { format, formatDistanceToNow } from "date-fns";
import {
  ArrowUp,
  ArrowUpRight,
  Bell,
  ChevronLeft,
  ChevronRight,
  CircleCheckBig,
  LockKeyhole,
  Map,
  Megaphone,
  MessageCircle,
  Pin,
  Plus,
  ScrollText,
  Search,
  Sparkles,
  X,
} from "lucide-react";
import { Link } from "react-router";
import { cn } from "@/shared/lib/utils";
import { FilterSelect } from "@/shared/ui/filter-select";
import type {
  PortalView,
  Thread,
  ThreadProgress,
  ThreadRelease,
  ThreadUpdateEvent,
} from "../types/types";
import {
  PORTAL_PROGRESS_LABELS,
  portalInputClass,
  portalPrimaryBtnClass,
  portalSecondaryBtnClass,
} from "./portal-constants";
import {
  CategoryPill,
  StatusDot,
  StatusPill,
  ThreadListSkeleton,
} from "./portal-ui";
import { WorkspaceHeading, WorkspaceTabs } from "./workspace-structure";
import { RichText } from "./rich-text";

type PortalHomeProps = {
  threads: Thread[];
  updates: ThreadUpdateEvent[];
  releases: ThreadRelease[];
  view: PortalView;
  signedIn: boolean;
  loading: boolean;
  votingId?: string;
  q: string;
  category: string;
  sort: string;
  status: string;
  page: number;
  hasNextPage: boolean;
  totalCount: number;
  currentPath: string;
  threadPath: (id: string) => string;
  onSearchChange: (value: string) => void;
  onCategoryChange: (value: string) => void;
  onSortChange: (value: string) => void;
  onStatusChange: (value: string) => void;
  onPageChange: (page: number) => void;
  onVote: (thread: Thread) => void;
  onViewChange: (view: PortalView) => void;
  onNewThread: () => void;
  onMarkRead: (threadId: string) => void;
};

const copy: Record<PortalView, { title: string; description: string }> = {
  community: {
    title: "Community",
    description:
      "Discussions, questions, bug reports, and ideas from the community.",
  },
  feature: {
    title: "Featured",
    description: "Highlighted announcements and conversations selected by the team.",
  },
  roadmap: {
    title: "Roadmap",
    description: "Vote on ideas and follow feature requests from review to delivery.",
  },
  changelog: {
    title: "Changelog",
    description: "Official product releases, improvements, and fixes.",
  },
  mine: {
    title: "My threads",
    description: "Conversations you started, follow, or upvoted.",
  },
  upvoted: {
    title: "My threads",
    description: "Feature requests you upvoted.",
  },
  following: {
    title: "My threads",
    description: "Threads you are following for updates.",
  },
  updates: {
    title: "Updates",
    description: "New replies, solutions, and status changes in your threads.",
  },
};

const ROADMAP_STAGES: readonly ThreadProgress[] = [
  "under_review",
  "planned",
  "in_progress",
  "shipped",
];

const RELEASE_KIND_STYLES: Record<
  ThreadRelease["kind"],
  { label: string; className: string }
> = {
  release: {
    label: "Release",
    className:
      "border-emerald-500/25 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400",
  },
  improvement: {
    label: "Improvement",
    className:
      "border-sky-500/25 bg-sky-500/10 text-sky-700 dark:text-sky-400",
  },
  fix: {
    label: "Fix",
    className:
      "border-amber-500/25 bg-amber-500/10 text-amber-700 dark:text-amber-400",
  },
};

export function PortalHome({
  threads,
  updates,
  releases,
  view,
  signedIn,
  loading,
  votingId,
  q,
  category,
  sort,
  status,
  page,
  hasNextPage,
  totalCount,
  currentPath,
  threadPath,
  onSearchChange,
  onCategoryChange,
  onSortChange,
  onStatusChange,
  onPageChange,
  onVote,
  onViewChange,
  onNewThread,
  onMarkRead,
}: PortalHomeProps) {
  const isMine = ["mine", "upvoted", "following"].includes(view);
  const showFilters = view !== "updates" && view !== "changelog";
  const filters: Array<readonly [string, string]> =
    view === "roadmap"
      ? [
          ["", "All ideas"],
          ["under_review", "Under review"],
          ["planned", "Planned"],
          ["in_progress", "In progress"],
          ["shipped", "Shipped"],
        ]
      : view === "community" || view === "feature"
        ? [
            ["", "All"],
            ["discussion", "Discussions"],
            ["question", "Questions"],
            ["bug", "Bug reports"],
            ["feature", "Feature requests"],
          ]
        : [
            ["", "All"],
            ["support", "Private support"],
            ["discussion", "Discussions"],
            ["question", "Questions"],
            ["bug", "Bug reports"],
            ["feature", "Feature requests"],
          ];

  const hasActiveFilter = Boolean(q || category || status);
  const showRoadmapBoard = view === "roadmap" && !category && !q && threads.length > 0;

  return (
    <section className="w-full" aria-labelledby="threads-page-title">
      <WorkspaceHeading
        title={copy[view].title}
        description={copy[view].description}
        action={
          showFilters && (
            <button
              type="button"
              className={portalPrimaryBtnClass}
              onClick={onNewThread}
            >
              <Plus className="size-4" />
              {view === "roadmap" ? "Suggest idea" : "New thread"}
            </button>
          )
        }
      />

      {isMine && (
        <WorkspaceTabs
          variant="navigation"
          label="My threads views"
          className="mb-4"
          items={[
            ["mine", "Started by me"],
            ["following", "Following"],
            ["upvoted", "Upvoted"],
          ]}
          value={view}
          onChange={(next) => onViewChange(next as PortalView)}
        />
      )}

      {showFilters && (
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
          <WorkspaceTabs
            label="Filter threads"
            items={filters}
            value={category}
            onChange={onCategoryChange}
          />

          <div className="flex flex-wrap items-center gap-2.5 max-[640px]:w-full">
            <div className="relative flex-1 sm:w-64 sm:flex-initial">
              <Search
                className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <input
                type="search"
                value={q}
                onChange={(event) => onSearchChange(event.target.value)}
                placeholder="Search threads…"
                aria-label="Search threads"
                className={cn(
                  portalInputClass,
                  "h-10 pl-10 pr-8 text-[14px] [&::-webkit-search-cancel-button]:hidden",
                )}
              />
              {q && (
                <button
                  type="button"
                  onClick={() => onSearchChange("")}
                  aria-label="Clear search"
                  className="absolute right-2.5 top-1/2 grid size-5 -translate-y-1/2 place-items-center rounded-[4px] text-muted-foreground hover:bg-muted hover:text-foreground cursor-pointer"
                >
                  <X className="size-3.5" />
                </button>
              )}
            </div>

            {view !== "feature" && (
              <FilterSelect
                value={sort}
                onValueChange={onSortChange}
                ariaLabel="Sort threads"
                options={
                  view === "roadmap"
                    ? [
                        { value: "trending", label: "Most voted" },
                        { value: "latest", label: "Recent activity" },
                      ]
                    : [
                        { value: "latest", label: "Recent" },
                        { value: "trending", label: "Popular" },
                        { value: "unanswered", label: "Unanswered" },
                        { value: "solved", label: "Resolved" },
                      ]
                }
                className="h-10 rounded-[9px] border-border bg-background/80 px-3.5 text-[13.5px] font-medium text-foreground dark:border-white/[0.14] dark:bg-white/[0.04]"
              />
            )}

            {view !== "roadmap" && (
              <FilterSelect
                value={status}
                onValueChange={onStatusChange}
                ariaLabel="Filter threads by status"
                options={[
                  { value: "", label: "All statuses" },
                  { value: "open", label: "Open" },
                  { value: "resolved", label: "Resolved" },
                  { value: "closed", label: "Closed" },
                ]}
                className="h-10 rounded-[9px] border-border bg-background/80 px-3.5 text-[13.5px] font-medium text-foreground dark:border-white/[0.14] dark:bg-white/[0.04]"
              />
            )}
          </div>
        </div>
      )}

      <div aria-busy={loading}>
        {loading && <ThreadListSkeleton />}

        {!loading && view === "changelog" && releases.length > 0 && (
          <div className="divide-y divide-border/80">
            {releases.map((release) => {
              const kindMeta =
                RELEASE_KIND_STYLES[release.kind] ??
                RELEASE_KIND_STYLES.release;
              return (
                <article
                  key={release.id}
                  className="grid grid-cols-1 gap-4 py-7 first:pt-2 md:grid-cols-[168px_minmax(0,1fr)] md:gap-8"
                >
                  <div className="flex items-center gap-2.5 md:flex-col md:items-start md:gap-2">
                    {release.publishedAt && (
                      <time
                        dateTime={release.publishedAt}
                        className="text-[13px] font-medium tabular-nums text-muted-foreground"
                      >
                        {format(new Date(release.publishedAt), "MMM d, yyyy")}
                      </time>
                    )}
                    <span
                      className={cn(
                        "inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-medium",
                        kindMeta.className,
                      )}
                    >
                      {kindMeta.label}
                    </span>
                  </div>
                  <div className="min-w-0 max-w-[78ch]">
                    <h2 className="text-[20px] font-semibold leading-snug tracking-[-0.015em] text-foreground sm:text-[22px]">
                      {release.title}
                    </h2>
                    <div className="mt-3 text-[15px] leading-relaxed text-foreground">
                      <RichText text={release.description} />
                    </div>
                    {release.linkedThreads.length > 0 && (
                      <div className="mt-4 flex flex-wrap gap-2">
                        {release.linkedThreads.map((thread) => (
                          <Link
                            key={thread.id}
                            to={threadPath(thread.id)}
                            state={{ from: currentPath }}
                            className="inline-flex max-w-full items-center gap-1.5 rounded-[6px] border border-border bg-muted/35 px-2.5 py-1 text-[12px] font-medium text-foreground no-underline transition-colors hover:border-[var(--portal-accent-border)] hover:bg-[var(--portal-accent-soft)] hover:text-[var(--portal-accent-text)]"
                          >
                            <span className="truncate">{thread.title}</span>
                            <ArrowUpRight className="size-3 shrink-0 opacity-70" />
                          </Link>
                        ))}
                      </div>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}

        {!loading && view === "updates" && updates.length > 0 && (
          <div className="overflow-hidden rounded-[8px] border border-border bg-card divide-y divide-border/70">
            {updates.map((event) => (
              <UpdateRow
                key={event.id}
                event={event}
                to={threadPath(event.thread.id)}
                currentPath={currentPath}
                onMarkRead={() => onMarkRead(event.thread.id)}
              />
            ))}
          </div>
        )}

        {!loading && showRoadmapBoard && (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
            {ROADMAP_STAGES.map((stage) => {
              const stageThreads = threads.filter(
                (thread) => (thread.progress || "under_review") === stage,
              );
              return (
                <section
                  key={stage}
                  aria-label={PORTAL_PROGRESS_LABELS[stage]}
                  className="flex min-h-[280px] flex-col rounded-[10px] border border-border bg-muted/25"
                >
                  <header className="flex items-center justify-between gap-2 border-b border-border/80 px-4 py-3">
                    <div className="flex items-center gap-2">
                      <StatusDot status={stage} />
                      <h2 className="text-[14px] font-semibold text-foreground">
                        {PORTAL_PROGRESS_LABELS[stage]}
                      </h2>
                    </div>
                    <span className="rounded-full bg-muted px-2 py-0.5 text-[12px] font-medium tabular-nums text-muted-foreground">
                      {stageThreads.length}
                    </span>
                  </header>
                  <div className="flex flex-1 flex-col gap-2.5 p-3">
                    {stageThreads.length === 0 ? (
                      <div className="grid flex-1 place-items-center rounded-[6px] border border-dashed border-border/70 px-3 py-8 text-center text-xs text-muted-foreground">
                        No ideas yet
                      </div>
                    ) : (
                      stageThreads.map((thread) => (
                        <RoadmapCard
                          key={thread.id}
                          thread={thread}
                          to={threadPath(thread.id)}
                          currentPath={currentPath}
                          signedIn={signedIn}
                          voting={votingId === thread.id}
                          onVote={() => onVote(thread)}
                        />
                      ))
                    )}
                  </div>
                </section>
              );
            })}
          </div>
        )}

        {!loading &&
          !showRoadmapBoard &&
          showFilters &&
          threads.length > 0 && (
            <div className="divide-y divide-border/75">
              {threads.map((thread) => (
                <ThreadRow
                  key={thread.id}
                  thread={thread}
                  to={threadPath(thread.id)}
                  currentPath={currentPath}
                  signedIn={signedIn}
                  voting={votingId === thread.id}
                  hideCategory={view === "roadmap"}
                  onVote={() => onVote(thread)}
                />
              ))}
            </div>
          )}

        {!loading &&
          (view === "updates"
            ? updates.length === 0
            : view === "changelog"
              ? releases.length === 0
              : threads.length === 0) && (
            <div className="flex min-h-[280px] flex-col items-center justify-center rounded-[8px] border border-dashed border-border bg-muted/15 px-6 py-12 text-center">
              <div className="mb-3 grid size-10 place-items-center rounded-[8px] border border-border bg-card text-muted-foreground shadow-2xs">
                {view === "updates" ? (
                  <Bell className="size-4" />
                ) : view === "changelog" ? (
                  <ScrollText className="size-4" />
                ) : view === "roadmap" ? (
                  <Map className="size-4" />
                ) : q ? (
                  <Search className="size-4" />
                ) : isMine ? (
                  <LockKeyhole className="size-4" />
                ) : (
                  <MessageCircle className="size-4" />
                )}
              </div>
              <h3 className="text-[15px] font-semibold text-foreground">
                {q
                  ? "No matching threads"
                  : view === "updates"
                    ? "You're all caught up"
                    : view === "changelog"
                      ? "No releases published yet"
                      : view === "feature"
                        ? "No featured threads yet"
                        : view === "roadmap"
                          ? "No feature requests yet"
                          : isMine
                            ? "Nothing here yet"
                            : "No threads yet"}
              </h3>
              <p className="mt-1 max-w-sm text-[13px] leading-relaxed text-muted-foreground">
                {q || hasActiveFilter
                  ? "Try adjusting your search query or clearing active filters."
                  : view === "updates"
                    ? "New replies, accepted solutions, and roadmap updates will appear here."
                    : view === "changelog"
                      ? "Official product releases and improvements will appear here once published."
                      : view === "feature"
                        ? "The team hasn't highlighted any conversations yet."
                        : view === "roadmap"
                          ? "Share the first product idea to help shape what gets built next."
                          : isMine
                            ? "Threads you start, follow, or upvote will appear here."
                            : "Start the first conversation in this community."}
              </p>
              <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                {hasActiveFilter && showFilters && (
                  <button
                    type="button"
                    onClick={() => {
                      onSearchChange("");
                      onCategoryChange("");
                      onStatusChange("");
                    }}
                    className={portalSecondaryBtnClass}
                  >
                    Clear filters
                  </button>
                )}
                {!q && !["updates", "changelog", "feature"].includes(view) && (
                  <button
                    type="button"
                    onClick={onNewThread}
                    className={portalPrimaryBtnClass}
                  >
                    <Plus className="size-4" />
                    {view === "roadmap" ? "Suggest idea" : "Start a thread"}
                  </button>
                )}
              </div>
            </div>
          )}
      </div>

      {showFilters && !loading && (page > 0 || hasNextPage) && (
        <footer className="mt-6 flex items-center justify-between gap-3 border-t border-border pt-4 text-[13px] text-muted-foreground">
          <button
            type="button"
            disabled={page === 0}
            onClick={() => onPageChange(page - 1)}
            className={cn(portalSecondaryBtnClass, "h-8 px-2.5 text-[12px]")}
          >
            <ChevronLeft className="size-3.5" />
            Previous
          </button>
          <span className="text-xs tabular-nums">
            Page {page + 1}
            {totalCount > 0 ? ` · ${totalCount} total` : ""}
          </span>
          <button
            type="button"
            disabled={!hasNextPage}
            onClick={() => onPageChange(page + 1)}
            className={cn(portalSecondaryBtnClass, "h-8 px-2.5 text-[12px]")}
          >
            Next
            <ChevronRight className="size-3.5" />
          </button>
        </footer>
      )}
    </section>
  );
}

function RoadmapCard({
  thread,
  to,
  currentPath,
  signedIn,
  voting,
  onVote,
}: {
  thread: Thread;
  to: string;
  currentPath: string;
  signedIn: boolean;
  voting: boolean;
  onVote: () => void;
}) {
  return (
    <article className="group flex flex-col gap-3 rounded-[8px] border border-border bg-card p-4 shadow-2xs transition-colors hover:border-foreground/25">
      <Link
        to={to}
        state={{ from: currentPath }}
        className="block min-w-0 text-[14.5px] font-medium leading-snug text-foreground no-underline transition-colors group-hover:text-[var(--portal-accent-text)]"
      >
        <span className="line-clamp-3">{thread.title}</span>
      </Link>
      <div className="mt-auto flex items-center justify-between gap-2 pt-1">
        <span
          className="inline-flex items-center gap-1.5 text-[13px] tabular-nums text-muted-foreground"
          aria-label={`${thread.replyCount ?? 0} replies`}
        >
          <MessageCircle className="size-4" />
          {thread.replyCount ?? 0}
        </span>
        <button
          type="button"
          className={cn(
            "inline-flex h-8 items-center gap-1.5 rounded-[7px] border px-2.5 text-[13px] font-semibold tabular-nums transition-colors cursor-pointer disabled:opacity-50",
            thread.voted
              ? "border-[var(--portal-accent-border)] bg-[var(--portal-accent-soft)] text-[var(--portal-accent-text)]"
              : "border-border bg-background text-muted-foreground hover:border-[var(--portal-accent-border)] hover:text-foreground",
          )}
          aria-label={`${thread.voted ? "Remove upvote from" : "Upvote"} ${thread.title}`}
          aria-pressed={thread.voted}
          title={signedIn ? "Vote for this idea" : "Sign in to vote"}
          disabled={voting}
          onClick={onVote}
        >
          <ArrowUp className="size-3.5" />
          {thread.votes ?? 0}
        </button>
      </div>
    </article>
  );
}

function UpdateRow({
  event,
  to,
  currentPath,
  onMarkRead,
}: {
  event: ThreadUpdateEvent;
  to: string;
  currentPath: string;
  onMarkRead: () => void;
}) {
  const description =
    event.type === "reply"
      ? `New reply${event.author ? ` from ${event.author}` : ""}`
      : event.type === "solution"
        ? "Answer accepted as solution"
        : event.type === "release"
          ? `Released: ${event.releaseTitle || "linked feature"}`
          : event.type === "roadmap"
            ? `Roadmap moved to ${PORTAL_PROGRESS_LABELS[event.progress || "under_review"]}`
            : `Status changed to ${event.status || "updated"}`;

  const Icon =
    event.type === "reply"
      ? MessageCircle
      : event.type === "solution"
        ? CircleCheckBig
        : event.type === "roadmap"
          ? Map
          : event.type === "release"
            ? Sparkles
            : Bell;

  return (
    <div
      className={cn(
        "group flex items-center gap-3 px-4 py-3.5 transition-colors hover:bg-muted/35",
        !event.read && "bg-[var(--portal-accent-soft)]/50",
      )}
    >
      <span
        className={cn(
          "size-1.5 shrink-0 rounded-full",
          event.read ? "bg-transparent" : "bg-[var(--portal-accent,var(--primary))]",
        )}
        aria-label={event.read ? undefined : "Unread"}
      />
      <Link
        to={to + (event.messageId ? `#reply-${event.messageId}` : "")}
        state={{ from: currentPath }}
        className="flex min-w-0 flex-1 items-center gap-3 text-inherit no-underline"
      >
        <span
          className={cn(
            "grid size-8 shrink-0 place-items-center rounded-[6px] border",
            event.read
              ? "border-border bg-muted/40 text-muted-foreground"
              : "border-[var(--portal-accent-border)] bg-[var(--portal-accent-soft)] text-[var(--portal-accent-text)]",
          )}
        >
          <Icon className="size-4" />
        </span>
        <span className="min-w-0 flex-1">
          <strong
            className={cn(
              "block truncate text-[14px] leading-snug group-hover:text-[var(--portal-accent-text)]",
              event.read
                ? "font-medium text-foreground"
                : "font-semibold text-foreground",
            )}
          >
            {event.thread.title}
          </strong>
          <span className="mt-0.5 block truncate text-[12px] text-muted-foreground">
            {description}
          </span>
        </span>
        <time
          dateTime={event.at}
          className="hidden shrink-0 text-[12px] tabular-nums text-muted-foreground sm:block"
        >
          {formatDistanceToNow(new Date(event.at), { addSuffix: true })}
        </time>
      </Link>
      {!event.read && (
        <button
          type="button"
          onClick={onMarkRead}
          className="shrink-0 rounded-[5px] px-2 py-1 text-[12px] font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground cursor-pointer"
        >
          Mark read
        </button>
      )}
    </div>
  );
}

function ThreadRow({
  thread,
  to,
  currentPath,
  signedIn,
  voting,
  hideCategory = false,
  onVote,
}: {
  thread: Thread;
  to: string;
  currentPath: string;
  signedIn: boolean;
  voting: boolean;
  hideCategory?: boolean;
  onVote: () => void;
}) {
  const statusKey =
    thread.category === "feature"
      ? thread.progress || "under_review"
      : thread.status;
  const lastActivity = formatDistanceToNow(new Date(thread.updatedAt), {
    addSuffix: true,
  });
  const isAnnouncement =
    thread.featuredKind === "announcement" && (thread.featured || thread.official);
  const isPinned = thread.featured && thread.featuredKind === "pinned";
  const isFeatured =
    thread.featured && !isAnnouncement && !isPinned;

  return (
    <article className="group flex items-center justify-between gap-5 rounded-[10px] px-3 py-4.5 transition-colors hover:bg-muted/40 sm:px-4">
      <Link
        to={to}
        state={{ from: currentPath }}
        className="min-w-0 flex-1 no-underline"
      >
        <div className="flex items-start gap-2.5">
          <h3 className="line-clamp-2 text-[16px] font-semibold leading-snug tracking-[-0.012em] text-foreground transition-colors group-hover:text-[var(--portal-accent-text)]">
            {thread.title}
          </h3>
          {!!thread.unreadCount && (
            <span className="mt-0.5 shrink-0 rounded-full bg-[var(--portal-accent-soft)] px-2 py-0.5 text-[11.5px] font-semibold tabular-nums text-[var(--portal-accent-text)]">
              {thread.unreadCount} new
            </span>
          )}
        </div>

        <div className="mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-[13px] text-muted-foreground">
          {!hideCategory && <CategoryPill category={thread.category} />}
          {!thread.public && thread.category !== "support" && (
            <span className="inline-flex items-center gap-1 rounded-[5px] border border-border/80 bg-muted/45 px-1.5 py-0.5 text-[11px] font-medium text-muted-foreground">
              <LockKeyhole className="size-3" /> Private
            </span>
          )}
          {isAnnouncement && (
            <span className="inline-flex items-center gap-1 rounded-[5px] bg-[var(--portal-accent-soft)] px-1.5 py-0.5 text-[11px] font-medium text-[var(--portal-accent-text)]">
              <Megaphone className="size-3" /> Announcement
            </span>
          )}
          {isPinned && (
            <span className="inline-flex items-center gap-1 rounded-[5px] bg-muted px-1.5 py-0.5 text-[11px] font-medium text-foreground/80">
              <Pin className="size-3" /> Pinned
            </span>
          )}
          {isFeatured && (
            <span className="inline-flex items-center gap-1 rounded-[5px] bg-[var(--portal-accent-soft)] px-1.5 py-0.5 text-[11px] font-medium text-[var(--portal-accent-text)]">
              <Sparkles className="size-3" /> Featured
            </span>
          )}
          {thread.humanSupport && (
            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--portal-accent-text)]">
              · Support team
            </span>
          )}
          <span className="inline-flex items-center gap-1 tabular-nums sm:hidden">
            · <MessageCircle className="size-3" /> {thread.replyCount ?? 0}
          </span>
          <time
            dateTime={thread.updatedAt}
            className="whitespace-nowrap text-[12px] text-muted-foreground"
          >
            · {lastActivity}
          </time>
        </div>
      </Link>

      <div className="flex shrink-0 items-center gap-3.5">
        <StatusPill status={statusKey} className="hidden sm:inline-flex" />

        <div
          className="hidden w-12 items-center justify-end gap-1.5 text-[13.5px] tabular-nums text-muted-foreground sm:flex"
          aria-label={`${thread.replyCount ?? 0} replies`}
        >
          <MessageCircle className="size-4" />
          <span>{thread.replyCount ?? 0}</span>
        </div>

        {thread.category === "feature" && thread.public && (
          <button
            type="button"
            className={cn(
              "inline-flex h-10 min-w-[56px] items-center justify-center gap-1.5 rounded-[8px] border px-2.5 text-[13.5px] font-semibold tabular-nums transition-colors cursor-pointer disabled:opacity-50",
              thread.voted
                ? "border-[var(--portal-accent-border)] bg-[var(--portal-accent-soft)] text-[var(--portal-accent-text)]"
                : "border-border bg-card text-foreground hover:border-[var(--portal-accent-border)] hover:bg-[var(--portal-accent-soft)]/50",
            )}
            aria-label={`${thread.voted ? "Remove upvote from" : "Upvote"} ${thread.title}`}
            aria-pressed={thread.voted}
            title={signedIn ? "Vote for this request" : "Sign in to vote"}
            disabled={voting}
            onClick={onVote}
          >
            <ArrowUp className="size-3.5" />
            <span>{thread.votes ?? 0}</span>
          </button>
        )}
      </div>
    </article>
  );
}

import { useState } from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router";
import { formatDistanceToNow } from "date-fns";
import { toast } from "sonner";
import {
  ArrowUp,
  ArrowUpRight,
  BookOpen,
  CheckCircle2,
  Eye,
  EyeOff,
  GitMerge,
  Inbox,
  MessageSquare,
  RefreshCw,
  Star,
  Users,
  X,
} from "lucide-react";
import { Button } from "@/shared/ui/button";
import { Loader } from "@/shared/ui/loader";
import { threadsApi } from "../../api/threads.api";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/shared/ui/select";
import { useConversationDetail } from "@/domains/conversation/hooks/useConversationDetail";
import type {
  Thread,
  ThreadManagement,
  ThreadProgress,
  ThreadStatus,
} from "../../types/types";
import {
  getPrimaryPortalUrl,
  THREAD_CATEGORY_LABELS,
} from "./manage-constants";
import { ThreadStatusText } from "./manage-shared";

export type ThreadUpdatePatch = {
  public?: boolean;
  featured?: boolean;
  featuredKind?: Thread["featuredKind"];
  status?: ThreadStatus;
  progress?: ThreadProgress;
};

interface ThreadDetailDrawerProps {
  thread: Thread | null;
  portal: ThreadManagement;
  busy: boolean;
  onClose: () => void;
  onUpdate: (thread: Thread, body: ThreadUpdatePatch) => void;
}

function getMessageAuthorRole(source?: string) {
  if (source === "ai") return "AI";
  if (source === "web") return "Team";
  if (source === "system") return "System";
  return "Customer";
}

export function ThreadDetailDrawer({
  thread,
  portal,
  busy,
  onClose,
  onUpdate,
}: ThreadDetailDrawerProps) {
  const queryClient = useQueryClient();
  const token = localStorage.getItem("token") || "";
  const [promotingKb, setPromotingKb] = useState(false);
  const [merging, setMerging] = useState(false);
  const [mergeTargetId, setMergeTargetId] = useState("");
  const detailQuery = useConversationDetail(thread?.id || "");
  const messages = detailQuery.data?.data?.messages ?? [];
  const isCommunity = thread ? thread.category !== "support" : false;
  const mergeCandidates = thread
    ? portal.threads.filter(
        (candidate) =>
          candidate.id !== thread.id &&
          candidate.category !== "support" &&
          !candidate.mergedIntoId,
      )
    : [];

  const handlePromoteToKb = async () => {
    if (!thread) return;
    setPromotingKb(true);
    try {
      const res = await threadsApi.promoteToKnowledge(token, thread.id);
      toast.success(`Added "${res.title}" to Knowledge Base`);
      await queryClient.invalidateQueries({ queryKey: ["threads-manage"] });
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "Could not promote thread to Knowledge Base",
      );
    } finally {
      setPromotingKb(false);
    }
  };

  const handleMergeThread = async () => {
    if (!thread || !mergeTargetId) return;
    setMerging(true);
    try {
      await threadsApi.mergeThread(token, thread.id, mergeTargetId);
      toast.success("Thread merged and votes/followers transferred");
      setMergeTargetId("");
      await queryClient.invalidateQueries({ queryKey: ["threads-manage"] });
      onClose();
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Could not merge thread",
      );
    } finally {
      setMerging(false);
    }
  };
  const publicPortalUrl =
    thread && thread.public && portal.enabled
      ? `${getPrimaryPortalUrl(portal).replace(/\/$/, "")}/thread/${encodeURIComponent(thread.id)}`
      : null;

  return (
    <DialogPrimitive.Root
      open={Boolean(thread)}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-sidebar/50 data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0" />
        <DialogPrimitive.Content
          aria-describedby="thread-drawer-description"
          className="fixed inset-y-0 right-0 z-50 flex w-full max-w-xl flex-col border-l border-border bg-card shadow-xl outline-none data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:slide-out-to-right data-[state=open]:slide-in-from-right duration-200"
        >
          {thread && (
            <>
              {/* Header */}
              <div className="flex items-start justify-between gap-4 border-b border-border px-6 py-4">
                <div className="min-w-0 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                    <span>{THREAD_CATEGORY_LABELS[thread.category]}</span>
                    {thread.humanSupport && (
                      <span className="border border-amber-500/30 bg-amber-500/10 px-1.5 py-0.5 text-[10px] font-medium text-amber-700 dark:text-amber-300">
                        Escalated
                      </span>
                    )}
                    {thread.official && (
                      <span className="border border-border bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
                        Team
                      </span>
                    )}
                    {thread.featured && (
                      <span className="border border-border bg-muted px-1.5 py-0.5 text-[10px] font-medium text-foreground">
                        {thread.featuredKind === "announcement"
                          ? "Announcement"
                          : thread.featuredKind === "pinned"
                            ? "Pinned"
                            : "Featured"}
                      </span>
                    )}
                  </div>
                  <DialogPrimitive.Title className="text-base font-semibold leading-snug text-foreground">
                    {thread.title}
                  </DialogPrimitive.Title>
                  <DialogPrimitive.Description
                    id="thread-drawer-description"
                    className="text-xs text-muted-foreground"
                  >
                    Updated{" "}
                    {formatDistanceToNow(new Date(thread.updatedAt), {
                      addSuffix: true,
                    })}
                  </DialogPrimitive.Description>
                </div>

                <DialogPrimitive.Close
                  className="shrink-0 cursor-pointer rounded p-1.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  aria-label="Close thread details"
                >
                  <X className="h-4 w-4" />
                </DialogPrimitive.Close>
              </div>

              {/* Engagement summary strip */}
              <div className="grid grid-cols-3 divide-x divide-border border-b border-border bg-muted/20 text-xs">
                <div className="px-4 py-2.5">
                  <span className="text-muted-foreground">Replies</span>
                  <p className="mt-0.5 flex items-center gap-1.5 font-semibold tabular-nums text-foreground">
                    <MessageSquare
                      className="h-3.5 w-3.5 text-muted-foreground"
                      aria-hidden="true"
                    />
                    {thread.replyCount ?? 0}
                  </p>
                </div>
                <div className="px-4 py-2.5">
                  <span className="text-muted-foreground">Participants</span>
                  <p className="mt-0.5 flex items-center gap-1.5 font-semibold tabular-nums text-foreground">
                    <Users
                      className="h-3.5 w-3.5 text-muted-foreground"
                      aria-hidden="true"
                    />
                    {thread.participantCount ?? 0}
                  </p>
                </div>
                <div className="px-4 py-2.5">
                  <span className="text-muted-foreground">
                    {thread.category === "feature" ? "Upvotes" : "Resolution"}
                  </span>
                  <p className="mt-0.5 flex items-center gap-1.5 font-semibold tabular-nums text-foreground">
                    {thread.category === "feature" ? (
                      <>
                        <ArrowUp
                          className="h-3.5 w-3.5 text-muted-foreground"
                          aria-hidden="true"
                        />
                        {thread.votes ?? 0}
                      </>
                    ) : thread.acceptedReplyId ? (
                      <>
                        <CheckCircle2
                          className="h-3.5 w-3.5 text-emerald-500"
                          aria-hidden="true"
                        />
                        Accepted
                      </>
                    ) : (
                      <ThreadStatusText value={thread.status} />
                    )}
                  </p>
                </div>
              </div>

              {/* Controls section */}
              <div className="space-y-3 border-b border-border px-6 py-4">
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1">
                    <label
                      htmlFor="drawer-thread-status"
                      className="text-[11px] font-medium uppercase tracking-[0.06em] text-muted-foreground"
                    >
                      Status
                    </label>
                    <Select
                      value={thread.status}
                      disabled={busy}
                      onValueChange={(value) =>
                        onUpdate(thread, { status: value as ThreadStatus })
                      }
                    >
                      <SelectTrigger
                        id="drawer-thread-status"
                        className="h-8 bg-background text-xs shadow-none"
                      >
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="open">Open</SelectItem>
                        <SelectItem value="resolved">Resolved</SelectItem>
                        <SelectItem value="closed">Closed</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  {thread.category === "feature" ? (
                    <div className="space-y-1">
                      <label
                        htmlFor="drawer-thread-progress"
                        className="text-[11px] font-medium uppercase tracking-[0.06em] text-muted-foreground"
                      >
                        Roadmap status
                      </label>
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
                          id="drawer-thread-progress"
                          className="h-8 bg-background text-xs shadow-none"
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
                    </div>
                  ) : (
                    <div className="space-y-1">
                      <span className="block text-[11px] font-medium uppercase tracking-[0.06em] text-muted-foreground">
                        Visibility
                      </span>
                      <div className="flex h-8 items-center text-xs text-muted-foreground">
                        {isCommunity
                          ? thread.public
                            ? "Visible on public portal"
                            : "Hidden from public portal"
                          : "Private support (always private)"}
                      </div>
                    </div>
                  )}
                </div>

                {isCommunity && (
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={busy}
                      onClick={() =>
                        onUpdate(thread, { public: !thread.public })
                      }
                      className="h-8 cursor-pointer text-xs"
                    >
                      {thread.public ? (
                        <EyeOff className="h-3.5 w-3.5" />
                      ) : (
                        <Eye className="h-3.5 w-3.5" />
                      )}
                      {thread.public ? "Hide from portal" : "Publish to portal"}
                    </Button>

                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={busy || !thread.public}
                      onClick={() =>
                        onUpdate(thread, { featured: !thread.featured })
                      }
                      className="h-8 cursor-pointer text-xs"
                    >
                      <Star
                        className={`h-3.5 w-3.5 ${
                          thread.featured
                            ? "fill-amber-500 text-amber-500"
                            : ""
                        }`}
                      />
                      {thread.featured ? "Unfeature" : "Feature"}
                    </Button>

                    {thread.featured && thread.public && (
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
                          aria-label="Featured placement"
                          className="h-8 w-40 bg-background text-xs shadow-none"
                        >
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="featured">Featured</SelectItem>
                          <SelectItem value="pinned">Pinned</SelectItem>
                          {thread.official && (
                            <SelectItem value="announcement">
                              Announcement
                            </SelectItem>
                          )}
                        </SelectContent>
                      </Select>
                    )}
                  </div>
                )}

                {/* Promote to Knowledge Base & Merge Duplicate */}
                <div className="flex flex-wrap items-center gap-2 border-t border-border/60 pt-3">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={busy || promotingKb}
                    onClick={() => void handlePromoteToKb()}
                    className="h-8 cursor-pointer text-xs"
                  >
                    <BookOpen className="h-3.5 w-3.5" />
                    {promotingKb
                      ? "Adding to KB…"
                      : thread.promotedKnowledgeId
                        ? "Update in Knowledge Base"
                        : "Promote to Knowledge Base"}
                  </Button>

                  {isCommunity &&
                    !thread.mergedIntoId &&
                    mergeCandidates.length > 0 && (
                      <div className="flex items-center gap-1.5">
                        <Select
                          value={mergeTargetId}
                          disabled={busy || merging}
                          onValueChange={setMergeTargetId}
                        >
                          <SelectTrigger
                            aria-label="Merge into thread"
                            className="h-8 w-48 bg-background text-xs shadow-none"
                          >
                            <SelectValue placeholder="Merge duplicate into…" />
                          </SelectTrigger>
                          <SelectContent>
                            {mergeCandidates.map((candidate) => (
                              <SelectItem
                                key={candidate.id}
                                value={candidate.id}
                              >
                                {candidate.title}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        {mergeTargetId && (
                          <Button
                            type="button"
                            size="sm"
                            variant="secondary"
                            disabled={busy || merging}
                            onClick={() => void handleMergeThread()}
                            className="h-8 cursor-pointer text-xs"
                          >
                            <GitMerge className="h-3.5 w-3.5" />
                            {merging ? "Merging…" : "Merge"}
                          </Button>
                        )}
                      </div>
                    )}

                  {thread.mergedIntoId && (
                    <span className="inline-flex items-center gap-1 rounded border border-border bg-muted px-2 py-1 text-[11px] font-medium text-muted-foreground">
                      <GitMerge className="h-3 w-3" />
                      Merged into {thread.mergedIntoTitle || "another thread"}
                    </span>
                  )}
                </div>
              </div>

              {/* Conversation preview */}
              <div className="flex-1 overflow-y-auto px-6 py-4">
                <div className="mb-3 flex items-center justify-between gap-2">
                  <h3 className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
                    Conversation
                  </h3>
                  {messages.length > 0 && (
                    <span className="text-xs tabular-nums text-muted-foreground">
                      {messages.length}{" "}
                      {messages.length === 1 ? "message" : "messages"}
                    </span>
                  )}
                </div>

                {detailQuery.isPending && (
                  <div
                    className="grid min-h-[200px] place-items-center"
                    role="status"
                    aria-label="Loading conversation"
                  >
                    <Loader size="md" />
                  </div>
                )}

                {detailQuery.error && (
                  <div className="border border-destructive/30 bg-destructive/5 p-4 text-xs text-destructive">
                    <p className="font-medium">
                      Could not load conversation messages
                    </p>
                    <p className="mt-1 opacity-90">
                      {detailQuery.error instanceof Error
                        ? detailQuery.error.message
                        : "Please try again."}
                    </p>
                    <Button
                      type="button"
                      size="xs"
                      variant="outline"
                      onClick={() => void detailQuery.refetch()}
                      className="mt-3 cursor-pointer"
                    >
                      <RefreshCw className="h-3 w-3" />
                      Retry
                    </Button>
                  </div>
                )}

                {!detailQuery.isPending &&
                  !detailQuery.error &&
                  messages.length === 0 && (
                    <p className="py-8 text-center text-xs text-muted-foreground">
                      No messages recorded in this thread yet.
                    </p>
                  )}

                {!detailQuery.isPending &&
                  !detailQuery.error &&
                  messages.length > 0 && (
                    <div className="divide-y divide-border/70 border border-border">
                      {messages.map((message) => {
                        const role = getMessageAuthorRole(
                          message.metadata?.source,
                        );
                        const authorName =
                          message.metadata?.senderName ||
                          (role === "AI"
                            ? "AI assistant"
                            : role === "Team"
                              ? "Support team"
                              : "Customer");
                        return (
                          <article key={message._id} className="px-4 py-3">
                            <div className="flex items-center justify-between gap-2 text-xs">
                              <div className="flex items-center gap-2 min-w-0">
                                <span className="truncate font-medium text-foreground">
                                  {authorName}
                                </span>
                                <span className="shrink-0 border border-border bg-muted/50 px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
                                  {role}
                                </span>
                              </div>
                              <time
                                dateTime={message.createdAt}
                                className="shrink-0 text-[11px] tabular-nums text-muted-foreground"
                              >
                                {formatDistanceToNow(
                                  new Date(message.createdAt),
                                  { addSuffix: true },
                                )}
                              </time>
                            </div>
                            <p className="mt-2 whitespace-pre-wrap break-words text-xs leading-relaxed text-foreground/90">
                              {message.content}
                            </p>
                          </article>
                        );
                      })}
                    </div>
                  )}
              </div>

              {/* Footer */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border bg-muted/20 px-6 py-3.5">
                {publicPortalUrl ? (
                  <Button
                    size="sm"
                    variant="outline"
                    asChild
                    className="cursor-pointer"
                  >
                    <a href={publicPortalUrl} target="_blank" rel="noreferrer">
                      View on portal
                      <ArrowUpRight className="h-3.5 w-3.5" />
                    </a>
                  </Button>
                ) : (
                  <span className="text-xs text-muted-foreground">
                    {thread.public
                      ? "Portal is unpublished"
                      : "Private thread"}
                  </span>
                )}

                <Button size="sm" asChild className="cursor-pointer">
                  <Link to={`/dashboard/conversations/inbox/chat/${thread.id}`}>
                    <Inbox className="h-3.5 w-3.5" />
                    Open in inbox
                  </Link>
                </Button>
              </div>
            </>
          )}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}

import { Composer } from "../components/composer";
import { RichText } from "../components/rich-text";
import { formatDistanceToNow } from "date-fns";
import { useEffect, useState } from "react";
import type { CSSProperties, FormEvent } from "react";
import {
  Navigate,
  useLocation,
  useNavigate,
  useParams,
  useSearchParams,
} from "react-router";
import { toast } from "sonner";
import io from "socket.io-client";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { DropdownMenu } from "radix-ui";
import {
  AlertCircle,
  ArrowLeft,
  ArrowUp,
  Bell,
  Check,
  CircleCheckBig,
  CornerDownRight,
  ExternalLink,
  GitMerge,
  Info,
  Link2,
  LockKeyhole,
  MoreHorizontal,
  Paperclip,
  Pencil,
  Reply as ReplyIcon,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
  UserRound,
  X,
} from "lucide-react";
import { Textarea } from "@/shared/ui/textarea";
import { Loader } from "@/shared/ui/loader";
import { cn } from "@/shared/lib/utils";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/shared/ui/dialog";
import { PortalAuthDialog } from "../components/portal-auth-dialog";
import { PortalHeader } from "../components/portal-header";
import { PortalHome } from "../components/portal-home";
import { CommandPalette } from "../components/command-palette";
import { NewThreadDialog } from "../components/new-thread-dialog";
import { MessageReactions } from "../components/message-reactions";
import {
  PORTAL_CATEGORY_META,
  PORTAL_STATUS_LABELS,
  portalInputClass,
  portalPrimaryBtnClass,
  portalSecondaryBtnClass,
} from "../components/portal-constants";
import {
  CategoryPill,
  StatusPill,
  ThreadDetailSkeleton,
} from "../components/portal-ui";
import { portalErrorStatus, threadsApi } from "../api/threads.api";
import { threadKeys, useCustomDomainBrand, usePortalQueries } from "../hooks";
import type { PortalView, Thread } from "../types/types";

import { customerThreadPath, portalPath } from "../utils/threads-paths";

function navigateToReply(replyId: string) {
  const target = document.getElementById(`reply-${replyId}`);
  if (!target) {
    toast.error("The original message is not loaded in this view");
    return;
  }

  const hash = `#reply-${encodeURIComponent(replyId)}`;
  window.history.replaceState(
    window.history.state,
    "",
    `${window.location.pathname}${window.location.search}${hash}`,
  );
  const reducedMotion = window.matchMedia(
    "(prefers-reduced-motion: reduce)",
  ).matches;
  target.scrollIntoView({
    behavior: reducedMotion ? "auto" : "smooth",
    block: "center",
  });
  target.focus({ preventScroll: true });
  target.classList.remove("threads-reply-target");
  window.requestAnimationFrame(() => {
    target.classList.add("threads-reply-target");
    window.setTimeout(
      () => target.classList.remove("threads-reply-target"),
      1800,
    );
  });
}

export function LegacyThreadRedirect() {
  const { slug = "", threadId = "" } = useParams();
  const { search, hash } = useLocation();
  return (
    <Navigate replace to={customerThreadPath(slug, threadId) + search + hash} />
  );
}

export function PortalPage() {
  const { slug = "", threadId } = useParams();
  return <Portal key={slug} slug={slug} threadId={threadId} />;
}

export function CustomDomainPortalPage() {
  const { threadId } = useParams();
  const brand = useCustomDomainBrand();
  if (brand.isLoading) return <PortalLoading />;
  if (!brand.data) return <Navigate replace to="/auth/login" />;
  return (
    <Portal
      key={brand.data.slug}
      slug={brand.data.slug}
      threadId={threadId}
      customDomain
    />
  );
}

function Portal({
  slug,
  threadId,
  customDomain = false,
}: {
  slug: string;
  threadId?: string;
  customDomain?: boolean;
}) {
  const base = customDomain ? "/host" : "/p/" + encodeURIComponent(slug);
  const home = customDomain ? "/" : portalPath(slug);
  const threadPath = (id: string) =>
    customDomain
      ? `/thread/${encodeURIComponent(id)}`
      : customerThreadPath(slug, id);

  const location = useLocation();
  const [params] = useSearchParams();
  const nav = useNavigate();
  const cache = useQueryClient();
  const storage = "threads.session." + slug;

  const [token, setToken] = useState(
    () => sessionStorage.getItem(storage) || "",
  );
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [auth, setAuth] = useState(false);
  const [authError, setAuthError] = useState("");

  const requestedView = params.get("view");
  const view: PortalView =
    requestedView === "mine" ||
    requestedView === "upvoted" ||
    requestedView === "following" ||
    requestedView === "feature" ||
    requestedView === "roadmap" ||
    requestedView === "changelog" ||
    requestedView === "updates"
      ? requestedView
      : "community";

  const requestedCategory = params.get("category") || "";
  const allowedCategories =
    view === "roadmap"
      ? ["under_review", "planned", "in_progress", "shipped"]
      : view === "changelog"
        ? []
        : view === "feature" || view === "community"
          ? ["question", "discussion", "bug", "feature"]
          : ["support", "question", "discussion", "bug", "feature"];
  const initialCategory = allowedCategories.includes(requestedCategory)
    ? requestedCategory
    : "";

  const [sort, setSort] = useState(() =>
    view === "roadmap" ? "trending" : "latest",
  );
  const [statusFilter, setStatusFilter] = useState("");
  const [category, setCategory] = useState(initialCategory);
  const [q, setQ] = useState("");
  const [page, setPage] = useState(0);
  const [compose, setCompose] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);
  const [composeAfterSignIn, setComposeAfterSignIn] = useState(false);
  const [votingId, setVotingId] = useState("");
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [editingReply, setEditingReply] = useState<{
    id: string;
    text: string;
  } | null>(null);
  const [deletingReply, setDeletingReply] = useState<{
    id: string;
    text: string;
  } | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [history, setHistory] = useState<{ id: string; before: string } | null>(
    null,
  );
  const [replyTo, setReplyTo] = useState<{
    id: string;
    author: string;
    text: string;
  } | null>(null);

  const before = history?.id === threadId ? history?.before : "";
  const {
    brand: org,
    list,
    myThreads,
    updates,
    releases,
    detail,
  } = usePortalQueries({
    slug,
    base,
    token,
    threadId,
    before,
    focus: location.hash.startsWith("#reply-")
      ? location.hash.slice(7)
      : undefined,
    view,
    query: q,
    page,
    sort,
    status: statusFilter,
    category,
  });

  const portalAccent = org.data?.accent || "#f46d50";
  useEffect(() => {
    const root = document.documentElement;
    root.style.setProperty("--portal-accent", portalAccent);
    root.style.setProperty(
      "--portal-accent-text",
      `color-mix(in srgb, ${portalAccent} 84%, var(--foreground))`,
    );
    root.style.setProperty(
      "--portal-accent-soft",
      `color-mix(in srgb, ${portalAccent} 10%, transparent)`,
    );
    root.style.setProperty(
      "--portal-accent-border",
      `color-mix(in srgb, ${portalAccent} 35%, var(--border))`,
    );
    return () => {
      root.style.removeProperty("--portal-accent");
      root.style.removeProperty("--portal-accent-text");
      root.style.removeProperty("--portal-accent-soft");
      root.style.removeProperty("--portal-accent-border");
    };
  }, [portalAccent]);

  const d = threadId && !detail.error ? detail.data : undefined;
  const detailOrigin = (location.state as { from?: string } | null)?.from || "";
  const originView =
    detailOrigin === home || detailOrigin.startsWith(home + "?")
      ? new URLSearchParams(detailOrigin.split("?")[1] || "").get("view")
      : null;
  const detailOriginView: PortalView =
    originView &&
    [
      "community",
      "feature",
      "roadmap",
      "changelog",
      "mine",
      "upvoted",
      "following",
      "updates",
    ].includes(originView)
      ? (originView as PortalView)
      : detailOrigin === home || detailOrigin.startsWith(home + "?")
        ? "community"
        : d?.category === "feature"
          ? "roadmap"
          : d?.category === "support"
            ? "mine"
            : "community";

  const displayStatus = d
    ? d.category === "feature"
      ? d.progress || "under_review"
      : d.status
    : "open";
  const opening = d?.opening ?? d?.messages[0];
  const replies =
    d?.messages.filter((message) => message.id !== opening?.id) ?? [];
  const visibleThreads = list.data?.items ?? [];

  useEffect(() => {
    if (!threadId || !d || !location.hash.startsWith("#reply-")) return;
    const target = document.getElementById(location.hash.slice(1));
    target?.scrollIntoView({ block: "center" });
    target?.focus({ preventScroll: true });
  }, [threadId, d, location.hash]);

  useEffect(() => {
    if (!threadId) return;
    const socketUrl =
      import.meta.env.VITE_SOCKET_URL || "http://localhost:3002";
    const sock = io(`${socketUrl.replace(/\/$/, "")}/threads`, {
      transports: ["websocket", "polling"],
    });
    sock.on("connect", () => {
      sock.emit("join_thread", { threadId });
    });
    sock.on("thread_updated", (payload: { threadId?: string }) => {
      if (payload?.threadId && payload.threadId !== threadId) return;
      void cache.invalidateQueries({ queryKey: threadKeys.portal(slug) });
    });
    return () => {
      try {
        sock.emit("leave_thread", { threadId });
        sock.disconnect();
      } catch {
        void 0;
      }
    };
  }, [threadId, slug, cache]);

  useEffect(() => {
    const openCommand = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const typing = target?.matches(
        "input, textarea, select, [contenteditable=true]",
      );
      if (
        (event.key === "/" && !typing) ||
        ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k")
      ) {
        event.preventDefault();
        setCommandOpen(true);
      }
    };
    window.addEventListener("keydown", openCommand);
    return () => window.removeEventListener("keydown", openCommand);
  }, []);

  async function act(fn: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await fn();
      await cache.invalidateQueries({ queryKey: threadKeys.portal(slug) });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Request failed");
    } finally {
      setBusy(false);
    }
  }

  function updateSession(value: string) {
    cache.removeQueries({ queryKey: threadKeys.portal(slug) });
    sessionStorage[value ? "setItem" : "removeItem"](storage, value);
    setToken(value);
    setSent(false);
    setAuth(false);
    setAuthError("");
    setCompose(Boolean(value && composeAfterSignIn && !threadId));
    setComposeAfterSignIn(false);
  }

  function switchView(v: string) {
    setCompose(false);
    setPage(0);
    setCategory("");
    setSort(v === "roadmap" ? "trending" : "latest");
    setStatusFilter("");
    setQ("");
    setError("");
    setHistory(null);
    setReplyTo(null);
    nav(v === "community" ? home : `${home}?view=${v}`);
  }

  function returnToOrigin() {
    if (
      detailOrigin &&
      (detailOrigin === home || detailOrigin.startsWith(home + "?"))
    ) {
      const query = detailOrigin.includes("?")
        ? detailOrigin.slice(detailOrigin.indexOf("?"))
        : "";
      setCategory(new URLSearchParams(query).get("category") || "");
      nav(detailOrigin);
    } else {
      setCategory("");
      nav(
        detailOriginView === "community"
          ? home
          : `${home}?view=${detailOriginView}`,
      );
    }
  }

  function startReply(message: { id: string; author: string; text: string }) {
    setReplyTo(message);
    if (!token) {
      setAuthError("");
      setAuth(true);
      return;
    }
    requestAnimationFrame(() => {
      document
        .getElementById("thread-reply-form")
        ?.scrollIntoView({ behavior: "smooth", block: "center" });
    });
  }

  function vote(thread: Thread) {
    if (busy) return;
    if (!token) {
      setAuthError("");
      setAuth(true);
      return;
    }
    setVotingId(thread.id);
    void act(async () => {
      try {
        await threadsApi.vote(base, thread.id, token, !thread.voted);
      } finally {
        setVotingId("");
      }
    });
  }

  function toggleReaction(messageId: string, emoji: string, reacted: boolean) {
    if (busy) return;
    if (!token) {
      setAuthError("");
      setAuth(true);
      return;
    }
    if (!d) return;
    void act(async () => {
      await threadsApi.toggleReaction(
        base,
        d.id,
        messageId,
        token,
        emoji,
        reacted,
      );
    });
  }

  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const data = new FormData(form);
    void act(async () => {
      const payload = {
        text: data.get("text"),
        attachments: data.getAll("attachments"),
        ...(threadId && data.get("replyToId")
          ? { replyToId: data.get("replyToId") }
          : {}),
        ...(!threadId
          ? { title: data.get("title"), category: data.get("category") }
          : {}),
      };
      const result = threadId
        ? await threadsApi.createReply(base, threadId, token, payload)
        : await threadsApi.createThread(base, token, payload);
      form.reset();
      setReplyTo(null);
      setCompose(false);
      setHistory(null);
      if (!threadId) {
        const createdCategory = String(data.get("category") || "");
        const destination =
          createdCategory === "support"
            ? home + "?view=mine&category=support"
            : createdCategory === "feature"
              ? home + "?view=roadmap"
              : home;
        setCategory(createdCategory === "support" ? "support" : "");
        nav(threadPath(result.id), {
          state: { from: destination },
        });
      }
    });
  }

  const unavailable = portalErrorStatus(org.error) === 404;
  const expired = [list.error, detail.error, updates.error].some(
    (err) => portalErrorStatus(err) === 401,
  );
  const unknownThread = portalErrorStatus(detail.error) === 404;
  const signInForThread = Boolean(threadId && !token && unknownThread);
  const failure =
    error ||
    org.error?.message ||
    (!threadId
      ? view === "updates"
        ? updates.error?.message
        : view === "changelog"
          ? releases.error?.message
          : list.error?.message
      : unknownThread
        ? undefined
        : detail.error?.message);

  const portalView = threadId ? detailOriginView : view;
  const portalViewLabel =
    portalView === "feature"
      ? "Featured"
      : portalView === "roadmap"
        ? "Roadmap"
        : portalView === "changelog"
          ? "Changelog"
          : ["mine", "upvoted", "following"].includes(portalView)
            ? "My threads"
            : portalView === "updates"
              ? "Updates"
              : "Community";

  const copyThreadLink = () => {
    if (!d) return;
    const url = new URL(threadPath(d.id), window.location.origin);
    void navigator.clipboard
      .writeText(url.href)
      .then(() => toast.success("Thread link copied"))
      .catch(() => toast.error("Could not copy the thread link"));
  };

  const toggleFollow = () => {
    if (!d) return;
    if (!token) {
      setAuthError("");
      setAuth(true);
      return;
    }
    void act(() => threadsApi.follow(base, d.id, token, !d.following));
  };

  return (
    <main
      className="min-h-screen bg-card font-sans text-sm text-foreground [--muted-foreground:#575963] dark:bg-background dark:[--foreground:#f4f4f6] dark:[--muted-foreground:#adb0b8] dark:[--sidebar-foreground:#f4f4f6] dark:[--sidebar-muted:#adb0b8] dark:[--border:#2e313a] dark:[--sidebar-border:#2a2c34]"
      style={
        {
          "--portal-accent": portalAccent,
          "--portal-accent-text": `color-mix(in srgb, ${portalAccent} 84%, var(--foreground))`,
          "--portal-accent-soft": `color-mix(in srgb, ${portalAccent} 10%, transparent)`,
          "--portal-accent-border": `color-mix(in srgb, ${portalAccent} 35%, var(--border))`,
        } as CSSProperties
      }
    >
      <PortalHeader
        brand={org.data}
        home={home}
        view={portalView}
        signedIn={Boolean(token)}
        unavailable={unavailable}
        busy={busy}
        myCount={myThreads.data?.total ?? 0}
        updateCount={updates.data?.filter((event) => !event.read).length ?? 0}
        onHome={() => {
          setCompose(false);
          setHistory(null);
          setError("");
        }}
        onSession={() =>
          token
            ? void act(async () => {
                try {
                  await threadsApi.deleteSession(base, token);
                } finally {
                  updateSession("");
                  if (!threadId) nav(home);
                }
              })
            : (setAuthError(""), setAuth(true))
        }
        onNewThread={() => {
          if (token) setCompose(true);
          else {
            setComposeAfterSignIn(true);
            setAuthError("");
            setAuth(true);
          }
        }}
        onSearch={() => setCommandOpen(true)}
        onViewChange={(nextView) => {
          if (
            !token &&
            (
              ["mine", "upvoted", "following", "updates"] as PortalView[]
            ).includes(nextView)
          ) {
            setAuthError("");
            setAuth(true);
            return;
          }
          switchView(nextView);
        }}
      />

      <PortalAuthDialog
        open={auth && !unavailable}
        organizationName={org.data?.name}
        logoUrl={org.data?.logoUrl}
        email={email}
        sent={sent}
        busy={busy}
        error={authError}
        onOpenChange={(nextOpen) => {
          setAuth(nextOpen);
          if (!nextOpen) setAuthError("");
        }}
        onEmailChange={(value) => {
          setEmail(value);
          setSent(false);
          setAuthError("");
        }}
        onResetCode={() => {
          setSent(false);
          setAuthError("");
        }}
        onResend={() => {
          if (busy || !email) return;
          setBusy(true);
          setAuthError("");
          void (async () => {
            try {
              await threadsApi.sendSignInCode(base, email);
              toast.success("A new verification code has been sent");
            } catch (e) {
              setAuthError(
                e instanceof Error ? e.message : "Could not resend code",
              );
            } finally {
              setBusy(false);
            }
          })();
        }}
        onSubmit={(code) => {
          if (busy) return;
          setBusy(true);
          setAuthError("");
          void (async () => {
            try {
              if (sent) {
                const session = await threadsApi.createSession(
                  base,
                  email,
                  code,
                );
                updateSession(session.token);
              } else {
                await threadsApi.sendSignInCode(base, email);
                setSent(true);
              }
            } catch (e) {
              setAuthError(
                e instanceof Error ? e.message : "Could not complete sign in",
              );
            } finally {
              setBusy(false);
            }
          })();
        }}
      />

      <CommandPalette
        open={commandOpen}
        threads={list.data?.items ?? []}
        onOpenChange={setCommandOpen}
        onThread={(id) =>
          nav(threadPath(id), {
            state: { from: location.pathname + location.search },
          })
        }
        onNewThread={() => {
          if (token) setCompose(true);
          else {
            setComposeAfterSignIn(true);
            setAuthError("");
            setAuth(true);
          }
        }}
        onView={(nextView) => {
          if (
            !token &&
            (
              ["mine", "upvoted", "following", "updates"] as PortalView[]
            ).includes(nextView)
          ) {
            setAuthError("");
            setAuth(true);
          } else {
            switchView(nextView);
          }
        }}
        onSearch={(value) => {
          switchView("community");
          setQ(value);
        }}
      />

      {token && (
        <NewThreadDialog
          key={compose ? "open" : "closed"}
          open={compose}
          busy={busy}
          base={base}
          token={token}
          onOpenChange={setCompose}
          onSubmit={submit}
          onThread={(id) =>
            nav(threadPath(id), {
              state: { from: location.pathname + location.search },
            })
          }
        />
      )}

      {/* Edit Reply Popup */}
      <Dialog
        open={Boolean(editingReply)}
        onOpenChange={(open) => {
          if (!open) setEditingReply(null);
        }}
      >
        <DialogContent className="gap-0 overflow-hidden rounded-[14px] border-border bg-card p-0 text-foreground shadow-2xl ring-1 ring-black/5 dark:ring-white/5 sm:max-w-[520px]">
          <DialogHeader className="border-b border-border/80 px-5 py-4 pr-12 text-left">
            <DialogTitle className="text-[15px] font-semibold">
              Edit reply
            </DialogTitle>
            <DialogDescription className="text-[12.5px] text-muted-foreground">
              Changes will be marked as edited in the thread.
            </DialogDescription>
          </DialogHeader>
          <form
            id="threads-edit-reply-form"
            className="grid gap-2 px-5 py-4"
            onSubmit={(event) => {
              event.preventDefault();
              if (!editingReply?.text.trim() || !d) return;
              void act(async () => {
                await threadsApi.updateReply(
                  base,
                  d.id,
                  editingReply.id,
                  token,
                  editingReply.text,
                );
                setEditingReply(null);
              });
            }}
          >
            <Textarea
              autoFocus
              value={editingReply?.text || ""}
              onChange={(event) =>
                setEditingReply((reply) =>
                  reply ? { ...reply, text: event.target.value } : null,
                )
              }
              maxLength={12000}
              className={cn(
                portalInputClass,
                "min-h-36 resize-y py-2.5 leading-relaxed",
              )}
            />
          </form>
          <DialogFooter className="border-t border-border/80 bg-muted/20 px-5 py-3">
            <button
              type="button"
              className={portalSecondaryBtnClass}
              onClick={() => setEditingReply(null)}
              disabled={busy}
            >
              Cancel
            </button>
            <button
              form="threads-edit-reply-form"
              className={portalPrimaryBtnClass}
              disabled={busy || !editingReply?.text.trim()}
            >
              {busy && <Loader size="sm" />}
              {busy ? "Saving…" : "Save changes"}
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Compact Delete Reply Confirmation Popup */}
      <Dialog
        open={Boolean(deletingReply)}
        onOpenChange={(open) => {
          if (!open && !busy) setDeletingReply(null);
        }}
      >
        <DialogContent className="gap-0 overflow-hidden rounded-[14px] border-border bg-card p-0 text-foreground shadow-2xl ring-1 ring-black/5 dark:ring-white/5 sm:max-w-[400px]">
          <div className="px-5 py-5">
            <div className="flex items-start gap-3">
              <span className="grid size-9 shrink-0 place-items-center rounded-[9px] border border-destructive/25 bg-destructive/10 text-destructive">
                <Trash2 className="size-4" />
              </span>
              <div className="min-w-0">
                <DialogTitle className="text-[15px] font-semibold text-foreground">
                  Delete reply?
                </DialogTitle>
                <DialogDescription className="mt-1 text-[13px] leading-relaxed text-muted-foreground">
                  This message will be permanently removed from the conversation.
                </DialogDescription>
              </div>
            </div>
          </div>
          <DialogFooter className="border-t border-border/80 bg-muted/20 px-5 py-3">
            <button
              type="button"
              className={portalSecondaryBtnClass}
              onClick={() => setDeletingReply(null)}
              disabled={busy}
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                if (!deletingReply || !d) return;
                void act(async () => {
                  await threadsApi.deleteReply(
                    base,
                    d.id,
                    deletingReply.id,
                    token,
                  );
                  setDeletingReply(null);
                });
              }}
              className="inline-flex h-9 items-center justify-center gap-1.5 rounded-[6px] bg-destructive px-3.5 text-[13px] font-medium text-destructive-foreground transition-opacity hover:opacity-90 disabled:opacity-50 cursor-pointer"
            >
              {busy && <Loader size="sm" />}
              {busy ? "Deleting…" : "Delete reply"}
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Main Content Shell — flush left-aligned next to sidebar (zero dead gutter) */}
      <div className="ml-[264px] min-h-screen max-[900px]:ml-0">
        {/* Desktop aligned 64px top bar matching sidebar header hairline */}
        {threadId && d && (
          <div className="sticky top-0 z-30 hidden h-16 items-center justify-between gap-4 border-b border-border/80 bg-card/90 px-6 backdrop-blur-md dark:bg-background/90 lg:px-10 min-[901px]:flex">
            <div className="flex min-w-0 items-center gap-2.5 text-[14px]">
              <button
                type="button"
                onClick={returnToOrigin}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-[7px] px-2.5 py-1.5 -ml-2 font-medium text-muted-foreground transition-colors hover:bg-muted/70 hover:text-foreground cursor-pointer"
              >
                <ArrowLeft className="size-4" />
                <span>{portalViewLabel}</span>
              </button>
              <span className="text-border">/</span>
              <span className="shrink-0 font-mono text-[12.5px] text-muted-foreground">
                #THR-{d.id.slice(-3).toUpperCase()}
              </span>
              <span className="truncate font-medium text-foreground">
                {d.title}
              </span>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <StatusPill status={displayStatus} />
            </div>
          </div>
        )}

        <div className="w-full px-6 py-7 sm:px-9 lg:px-11 max-[600px]:px-4 max-[600px]:py-5">
          {failure && (
            <div
              role="alert"
              className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-[10px] border border-destructive/30 bg-destructive/5 px-4 py-3 text-[13px] text-destructive"
            >
              <div className="flex items-center gap-2">
                <AlertCircle className="size-4 shrink-0" />
                <span>{failure}</span>
              </div>
              {expired && (
                <button
                  type="button"
                  className="font-semibold underline underline-offset-4 hover:opacity-80 cursor-pointer"
                  onClick={() => {
                    updateSession("");
                    setAuthError("");
                    setAuth(true);
                  }}
                >
                  Sign in again
                </button>
              )}
            </div>
          )}

          {org.data && !unavailable && (
            <>
              {!threadId && (
                <PortalHome
                  threads={
                    view === "updates"
                      ? []
                      : !list.error
                        ? visibleThreads
                        : []
                  }
                  updates={view === "updates" ? (updates.data ?? []) : []}
                  releases={view === "changelog" ? (releases.data ?? []) : []}
                  view={view}
                  signedIn={Boolean(token)}
                  loading={
                    view === "updates"
                      ? updates.isLoading
                      : view === "changelog"
                        ? releases.isLoading
                        : list.isLoading
                  }
                  votingId={votingId}
                  q={q}
                  category={category}
                  sort={sort}
                  status={statusFilter}
                  page={page}
                  hasNextPage={list.data?.hasNextPage ?? false}
                  totalCount={
                    view === "updates"
                      ? (updates.data?.length ?? 0)
                      : (list.data?.total ?? 0)
                  }
                  currentPath={location.pathname + location.search}
                  threadPath={threadPath}
                  onSearchChange={(value) => {
                    setQ(value);
                    setPage(0);
                  }}
                  onCategoryChange={(value) => {
                    setCategory(value);
                    setPage(0);
                    const next = new URLSearchParams(location.search);
                    if (value) next.set("category", value);
                    else next.delete("category");
                    nav(location.pathname + (next.size ? `?${next}` : ""), {
                      replace: true,
                    });
                  }}
                  onSortChange={(value) => {
                    setSort(value);
                    setPage(0);
                  }}
                  onStatusChange={(value) => {
                    setStatusFilter(value);
                    setPage(0);
                  }}
                  onPageChange={setPage}
                  onVote={vote}
                  onMarkRead={(id) =>
                    void act(async () => {
                      await threadsApi.markRead(base, id, token);
                    })
                  }
                  onViewChange={switchView}
                  onNewThread={() => {
                    if (token) setCompose(true);
                    else {
                      setComposeAfterSignIn(true);
                      setAuthError("");
                      setAuth(true);
                    }
                  }}
                />
              )}

              {threadId && detail.isLoading && <ThreadDetailSkeleton />}

              {unknownThread && (
                <section className="mt-8 max-w-md rounded-[12px] border border-border bg-card p-6 text-center shadow-2xs sm:p-8">
                  <div className="mx-auto mb-3 grid size-10 place-items-center rounded-[8px] border border-border bg-muted/40 text-muted-foreground">
                    <LockKeyhole className="size-4" />
                  </div>
                  <h1 className="text-[17px] font-semibold text-foreground">
                    {signInForThread
                      ? "Sign in to open this thread"
                      : "Thread unavailable"}
                  </h1>
                  <p className="mt-1.5 text-[13px] leading-relaxed text-muted-foreground">
                    {signInForThread
                      ? "Use the email address you used to open this request."
                      : "This link may be private or the thread may have been removed."}
                  </p>
                  <div className="mt-5 flex items-center justify-center gap-2">
                    <button
                      type="button"
                      className={portalSecondaryBtnClass}
                      onClick={returnToOrigin}
                    >
                      Back to {portalViewLabel}
                    </button>
                    {signInForThread && !auth && (
                      <button
                        type="button"
                        className={portalPrimaryBtnClass}
                        onClick={() => {
                          setAuthError("");
                          setAuth(true);
                        }}
                      >
                        Sign in
                      </button>
                    )}
                  </div>
                </section>
              )}

              {d && (
                <div className="pb-14">
                  {/* Mobile back + details row */}
                  <div className="mb-4 flex items-center justify-between gap-3 min-[901px]:hidden">
                    <button
                      type="button"
                      onClick={returnToOrigin}
                      className="inline-flex items-center gap-1.5 rounded-[6px] px-1.5 py-1 -ml-1.5 text-[13px] font-medium text-muted-foreground transition-colors hover:bg-muted/60 hover:text-foreground cursor-pointer"
                    >
                      <ArrowLeft className="size-3.5" />
                      <span>Back to {portalViewLabel}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setDetailsOpen(true)}
                      className="inline-flex items-center gap-1.5 rounded-[6px] border border-border px-2.5 py-1 text-[12px] font-medium text-muted-foreground transition-colors hover:bg-muted/60 hover:text-foreground cursor-pointer"
                    >
                      <Info className="size-3.5" />
                      Details
                    </button>
                  </div>

                  <div className="grid grid-cols-1 items-start gap-7 lg:grid-cols-[minmax(0,1fr)_312px] lg:gap-9">
                    {/* Left: Modern Conversation Stream */}
                    <article className="min-w-0">
                      {/* Thread Title & Original Post Card */}
                      <section
                        id={opening ? `reply-${opening.id}` : undefined}
                        tabIndex={opening ? -1 : undefined}
                        className="rounded-[12px] border border-border bg-card p-6 shadow-2xs scroll-mt-24 focus:outline-none sm:p-7"
                        aria-label="Original post"
                      >
                        <div className="mb-3.5 flex flex-wrap items-center gap-2">
                          <CategoryPill category={d.category} />
                          <StatusPill status={displayStatus} />
                          {!d.public && d.category !== "support" && (
                            <span className="inline-flex items-center gap-1 rounded-[6px] border border-border/80 bg-muted/45 px-2 py-1 text-[12px] font-medium text-muted-foreground">
                              <LockKeyhole className="size-3.5" /> Private
                            </span>
                          )}
                          <span className="font-mono text-[12px] text-muted-foreground">
                            #THR-{d.id.slice(-3).toUpperCase()}
                          </span>
                        </div>

                        <h1
                          id="threads-page-title"
                          className="text-[24px] font-semibold leading-snug tracking-[-0.02em] text-foreground sm:text-[28px]"
                        >
                          {d.title}
                        </h1>

                        {d.mergedIntoId && (
                          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-[9px] border border-border bg-muted/45 px-3.5 py-2.5 text-[13px] text-foreground">
                            <span className="inline-flex items-center gap-2">
                              <GitMerge className="size-4 shrink-0 text-[var(--portal-accent-text)]" />
                              <span>
                                Merged into{" "}
                                <strong>
                                  {d.mergedIntoTitle || "primary thread"}
                                </strong>
                              </span>
                            </span>
                            <button
                              type="button"
                              onClick={() => nav(threadPath(d.mergedIntoId!))}
                              className="cursor-pointer font-medium text-[var(--portal-accent-text)] underline underline-offset-4 hover:opacity-80"
                            >
                              View primary thread
                            </button>
                          </div>
                        )}

                        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-b border-border/70 pb-4">
                          <div className="flex min-w-0 items-center gap-2.5">
                            <span className="grid size-8 shrink-0 place-items-center rounded-full bg-primary text-[12px] font-semibold text-primary-foreground">
                              {opening?.author.slice(0, 1).toUpperCase() || "?"}
                            </span>
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span className="truncate text-[13px] font-semibold text-foreground">
                                  {opening?.author || "Member"}
                                </span>
                                <span className="rounded-full bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
                                  Author
                                </span>
                              </div>
                              <time
                                className="block text-[12px] text-muted-foreground"
                                dateTime={opening?.at}
                              >
                                {opening
                                  ? formatDistanceToNow(new Date(opening.at), {
                                      addSuffix: true,
                                    })
                                  : "Recently"}
                              </time>
                            </div>
                          </div>

                          {/* Mobile quick actions */}
                          <div className="flex flex-wrap items-center gap-1.5 lg:hidden">
                            {d.category === "feature" && d.public && (
                              <button
                                type="button"
                                aria-pressed={d.voted}
                                disabled={busy || votingId === d.id}
                                onClick={() => vote(d)}
                                className={cn(
                                  "inline-flex h-8 items-center gap-1.5 rounded-[7px] border px-2.5 text-[12px] font-semibold tabular-nums transition-colors cursor-pointer",
                                  d.voted
                                    ? "border-[var(--portal-accent-border)] bg-[var(--portal-accent-soft)] text-[var(--portal-accent-text)]"
                                    : "border-border bg-background text-foreground hover:bg-muted/60",
                                )}
                              >
                                <ArrowUp className="size-3.5" />
                                {d.votes}
                              </button>
                            )}
                            <button
                              type="button"
                              disabled={busy}
                              aria-pressed={Boolean(d.following)}
                              onClick={toggleFollow}
                              className={cn(
                                "inline-flex h-8 items-center gap-1.5 rounded-[7px] border px-2.5 text-[12px] font-medium transition-colors cursor-pointer",
                                d.following
                                  ? "border-[var(--portal-accent-border)] bg-[var(--portal-accent-soft)] text-[var(--portal-accent-text)]"
                                  : "border-border bg-background text-muted-foreground hover:text-foreground",
                              )}
                            >
                              <Bell className="size-3.5" />
                              {d.following ? "Following" : "Follow"}
                            </button>
                            <button
                              type="button"
                              onClick={copyThreadLink}
                              aria-label="Copy thread link"
                              className="grid size-8 place-items-center rounded-[7px] border border-border bg-background text-muted-foreground hover:text-foreground cursor-pointer"
                            >
                              <Link2 className="size-3.5" />
                            </button>
                          </div>
                        </div>

                        {opening && (
                          <>
                            <div className="mt-5 max-w-[82ch] text-[15.5px] leading-[1.7] text-foreground">
                              <RichText text={opening.text} />
                              <Attachments
                                files={opening.attachments}
                                base={base}
                                threadId={d.id}
                                token={token}
                              />
                            </div>
                            <div className="mt-5 flex flex-wrap items-center justify-between gap-2 pt-1">
                              <MessageReactions
                                reactions={opening.reactions}
                                disabled={busy}
                                onToggle={(emoji, reacted) =>
                                  toggleReaction(opening.id, emoji, reacted)
                                }
                              />
                              {opening && d.status === "open" && (
                                <button
                                  type="button"
                                  className="inline-flex h-7 items-center gap-1.5 rounded-[7px] px-2.5 text-[12px] font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground cursor-pointer"
                                  onClick={() => startReply(opening)}
                                >
                                  <ReplyIcon className="size-3.5" />
                                  Reply
                                </button>
                              )}
                            </div>
                          </>
                        )}
                      </section>

                      {/* Mobile private support strip */}
                      {token && d.category === "support" && (
                        <div className="mt-4 rounded-[12px] border border-border bg-muted/25 p-4 lg:hidden">
                          <SupportControls
                            status={d.status}
                            humanSupport={d.humanSupport}
                            busy={busy}
                            onEscalate={() =>
                              void act(() =>
                                threadsApi.escalate(base, d.id, token),
                              )
                            }
                            onToggleStatus={() =>
                              void act(() =>
                                threadsApi.updateStatus(
                                  base,
                                  d.id,
                                  token,
                                  d.status === "open" ? "resolved" : "open",
                                ),
                              )
                            }
                          />
                        </div>
                      )}

                      {/* Chat / Replies Stream */}
                      <section aria-label="Replies" className="mt-6">
                        <div className="mb-3 flex items-center justify-between gap-3 px-0.5">
                          <div className="flex items-center gap-2">
                            <h2 className="text-[13px] font-semibold text-foreground">
                              Replies
                            </h2>
                            <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium tabular-nums text-muted-foreground">
                              {d.replyCount ?? 0}
                            </span>
                          </div>
                          {d.more ? (
                            <button
                              type="button"
                              className="text-[12px] font-medium text-[var(--portal-accent-text)] hover:underline cursor-pointer"
                              onClick={() =>
                                setHistory({
                                  id: d.id,
                                  before: d.messages[0].id,
                                })
                              }
                            >
                              Load earlier replies
                            </button>
                          ) : before ? (
                            <button
                              type="button"
                              className="text-[12px] font-medium text-[var(--portal-accent-text)] hover:underline cursor-pointer"
                              onClick={() => setHistory(null)}
                            >
                              Jump to latest
                            </button>
                          ) : null}
                        </div>

                        {!replies.length && (
                          <div className="rounded-[12px] border border-dashed border-border bg-muted/15 py-10 text-center">
                            <p className="text-[13.5px] font-medium text-foreground">
                              No replies yet
                            </p>
                            <p className="mt-1 text-[12.5px] text-muted-foreground">
                              Start the discussion with a reply below.
                            </p>
                          </div>
                        )}

                        <div className="space-y-3">
                          {replies.map((m) => {
                            const official = m.author
                              .toLowerCase()
                              .includes("support team");
                            const isAi = m.author === "AI assistant";
                            const isAccepted = d.acceptedReplyId === m.id;
                            return (
                              <section
                                key={m.id}
                                id={`reply-${m.id}`}
                                tabIndex={-1}
                                className={cn(
                                  "group relative rounded-[12px] border px-5 py-4.5 transition-all duration-500 scroll-mt-24 focus:outline-none sm:px-6 sm:py-5 [&.threads-reply-target]:ring-2 [&.threads-reply-target]:ring-[var(--portal-accent,var(--primary))]",
                                  isAccepted
                                    ? "border-emerald-500/35 bg-emerald-500/[0.04]"
                                    : official
                                      ? "border-primary/25 bg-primary/[0.025]"
                                      : "border-border/80 bg-card/75 hover:border-border",
                                )}
                              >
                                <div className="flex items-start gap-3.5">
                                  <span
                                    className={cn(
                                      "mt-0.5 grid size-9 shrink-0 place-items-center rounded-full text-[13px] font-semibold",
                                      official
                                        ? "bg-primary text-primary-foreground"
                                        : isAi
                                          ? "bg-violet-500/15 text-violet-600 dark:text-violet-400"
                                          : "bg-muted text-foreground",
                                    )}
                                  >
                                    {isAi ? (
                                      <Sparkles className="size-3.5" />
                                    ) : (
                                      m.author.slice(0, 1).toUpperCase()
                                    )}
                                  </span>

                                  <div className="min-w-0 flex-1">
                                    <header className="flex items-start justify-between gap-2">
                                      <div className="flex flex-wrap items-center gap-1.5">
                                        <strong className="text-[13.5px] font-semibold text-foreground">
                                          {m.author}
                                        </strong>
                                        {official && (
                                          <span className="rounded-full bg-primary/12 px-2 py-0.5 text-[10.5px] font-semibold text-primary">
                                            Team
                                          </span>
                                        )}
                                        {isAi && (
                                          <span className="rounded-full bg-violet-500/12 px-2 py-0.5 text-[10.5px] font-medium text-violet-600 dark:text-violet-400">
                                            AI Assistant
                                          </span>
                                        )}
                                        {isAccepted && (
                                          <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/12 px-2 py-0.5 text-[10.5px] font-semibold text-emerald-700 dark:text-emerald-400">
                                            <CircleCheckBig className="size-3" />
                                            Accepted solution
                                          </span>
                                        )}
                                        <time
                                          dateTime={m.at}
                                          className="text-[12px] text-muted-foreground"
                                        >
                                          ·{" "}
                                          {formatDistanceToNow(new Date(m.at), {
                                            addSuffix: true,
                                          })}
                                          {m.edited ? " · edited" : ""}
                                        </time>
                                      </div>

                                      {/* Floating Message Action Bar */}
                                      <div className="flex shrink-0 items-center gap-0.5 rounded-[8px] border border-border/80 bg-card/95 p-0.5 shadow-2xs transition-opacity sm:opacity-0 sm:group-hover:opacity-100 sm:focus-within:opacity-100">
                                        {!m.deleted && d.status === "open" && (
                                          <button
                                            type="button"
                                            title="Reply to message"
                                            aria-label={`Reply to ${m.author}`}
                                            onClick={() => startReply(m)}
                                            className="grid size-6 place-items-center rounded-[5px] text-muted-foreground transition-colors hover:bg-muted hover:text-foreground cursor-pointer"
                                          >
                                            <ReplyIcon className="size-3.5" />
                                          </button>
                                        )}
                                        {!m.deleted &&
                                          d.canManage &&
                                          d.status === "open" &&
                                          !m.own &&
                                          !isAccepted && (
                                            <button
                                              type="button"
                                              disabled={busy}
                                              title="Accept as solution"
                                              aria-label="Accept as solution"
                                              onClick={() =>
                                                void act(() =>
                                                  threadsApi.acceptSolution(
                                                    base,
                                                    d.id,
                                                    m.id,
                                                    token,
                                                  ),
                                                )
                                              }
                                              className="grid size-6 place-items-center rounded-[5px] text-muted-foreground transition-colors hover:bg-emerald-500/15 hover:text-emerald-600 dark:hover:text-emerald-400 disabled:opacity-50 cursor-pointer"
                                            >
                                              <CircleCheckBig className="size-3.5" />
                                            </button>
                                          )}
                                        <DropdownMenu.Root>
                                          <DropdownMenu.Trigger asChild>
                                            <button
                                              type="button"
                                              aria-label={`More actions for ${m.author}'s reply`}
                                              className="grid size-6 place-items-center rounded-[5px] text-muted-foreground transition-colors hover:bg-muted hover:text-foreground cursor-pointer"
                                            >
                                              <MoreHorizontal className="size-3.5" />
                                            </button>
                                          </DropdownMenu.Trigger>
                                          <DropdownMenu.Portal>
                                            <DropdownMenu.Content
                                              align="end"
                                              sideOffset={6}
                                              className="z-50 min-w-44 rounded-[10px] border border-border bg-popover p-1.5 text-foreground shadow-xl outline-none"
                                            >
                                              <DropdownMenu.Item
                                                onSelect={() => {
                                                  void navigator.clipboard
                                                    .writeText(
                                                      `${window.location.origin}${threadPath(d.id)}#reply-${m.id}`,
                                                    )
                                                    .then(() =>
                                                      toast.success(
                                                        "Reply link copied",
                                                      ),
                                                    )
                                                    .catch(() =>
                                                      toast.error(
                                                        "Could not copy reply link",
                                                      ),
                                                    );
                                                }}
                                                className="flex cursor-pointer items-center gap-2 rounded-[6px] px-2.5 py-1.5 text-[13px] text-foreground outline-none hover:bg-accent hover:text-accent-foreground focus:bg-accent focus:text-accent-foreground"
                                              >
                                                <Link2 className="size-3.5 text-muted-foreground" />
                                                Copy link
                                              </DropdownMenu.Item>
                                              {token && m.own && !m.deleted && (
                                                <>
                                                  <DropdownMenu.Item
                                                    onSelect={() =>
                                                      setEditingReply({
                                                        id: m.id,
                                                        text: m.text,
                                                      })
                                                    }
                                                    className="flex cursor-pointer items-center gap-2 rounded-[6px] px-2.5 py-1.5 text-[13px] text-foreground outline-none hover:bg-accent hover:text-accent-foreground focus:bg-accent focus:text-accent-foreground"
                                                  >
                                                    <Pencil className="size-3.5 text-muted-foreground" />
                                                    Edit reply
                                                  </DropdownMenu.Item>
                                                  <DropdownMenu.Separator className="my-1 h-px bg-border" />
                                                  <DropdownMenu.Item
                                                    onSelect={() =>
                                                      setDeletingReply({
                                                        id: m.id,
                                                        text: m.text,
                                                      })
                                                    }
                                                    className="flex cursor-pointer items-center gap-2 rounded-[6px] px-2.5 py-1.5 text-[13px] text-destructive outline-none hover:bg-destructive/10 focus:bg-destructive/10"
                                                  >
                                                    <Trash2 className="size-3.5" />
                                                    Delete reply
                                                  </DropdownMenu.Item>
                                                </>
                                              )}
                                            </DropdownMenu.Content>
                                          </DropdownMenu.Portal>
                                        </DropdownMenu.Root>
                                      </div>
                                    </header>

                                    <div className="mt-2.5 max-w-[82ch] text-[15px] leading-[1.68] text-foreground">
                                      {m.replyTo && (
                                        <ReplyReference replyTo={m.replyTo} />
                                      )}
                                      <RichText text={m.text} />
                                      <Attachments
                                        files={m.attachments}
                                        base={base}
                                        threadId={d.id}
                                        token={token}
                                      />
                                    </div>

                                    {!m.deleted && (
                                      <div className="mt-3 flex flex-wrap items-center gap-2">
                                        <MessageReactions
                                          reactions={m.reactions}
                                          disabled={busy}
                                          onToggle={(emoji, reacted) =>
                                            toggleReaction(m.id, emoji, reacted)
                                          }
                                        />
                                        {d.canManage &&
                                          d.status === "open" &&
                                          !m.own &&
                                          !isAccepted && (
                                            <button
                                              type="button"
                                              disabled={busy}
                                              onClick={() =>
                                                void act(() =>
                                                  threadsApi.acceptSolution(
                                                    base,
                                                    d.id,
                                                    m.id,
                                                    token,
                                                  ),
                                                )
                                              }
                                              className="inline-flex h-7 items-center gap-1 rounded-full px-2.5 text-[12px] font-medium text-muted-foreground transition-colors hover:bg-emerald-500/10 hover:text-emerald-700 dark:hover:text-emerald-400 disabled:opacity-50 cursor-pointer"
                                            >
                                              <CircleCheckBig className="size-3.5" />
                                              Accept answer
                                            </button>
                                          )}
                                      </div>
                                    )}
                                  </div>
                                </div>
                              </section>
                            );
                          })}
                        </div>
                      </section>

                      {/* Reply Input Box */}
                      {d.status === "open" &&
                        (token ? (
                          <form
                            key={d.messages.at(-1)?.id || d.id}
                            id="thread-reply-form"
                            onSubmit={submit}
                            className="mt-5"
                          >
                            <Composer
                              key={d.messages.at(-1)?.id || "new"}
                              base={base}
                              token={token}
                              focusKey={replyTo?.id}
                              reply
                              replyContext={
                                replyTo ? (
                                  <div className="flex items-center gap-2.5 border-b border-border/70 bg-muted/35 px-3.5 py-2">
                                    <CornerDownRight className="size-3.5 shrink-0 text-primary" />
                                    <button
                                      type="button"
                                      className="flex min-w-0 flex-1 items-baseline gap-2 text-left cursor-pointer"
                                      onClick={() => navigateToReply(replyTo.id)}
                                    >
                                      <span className="shrink-0 text-[12px] font-semibold text-foreground">
                                        {replyTo.author}
                                      </span>
                                      <span className="truncate text-[12px] text-muted-foreground">
                                        {replyTo.text}
                                      </span>
                                    </button>
                                    <button
                                      type="button"
                                      aria-label="Cancel message reply"
                                      onClick={() => setReplyTo(null)}
                                      className="grid size-5 shrink-0 place-items-center rounded-[4px] text-muted-foreground hover:bg-muted hover:text-foreground cursor-pointer"
                                    >
                                      <X className="size-3.5" />
                                    </button>
                                    <input
                                      type="hidden"
                                      name="replyToId"
                                      value={replyTo.id}
                                    />
                                  </div>
                                ) : undefined
                              }
                              action={
                                <button
                                  type="submit"
                                  className={cn(
                                    portalPrimaryBtnClass,
                                    "h-8 rounded-[7px] px-3.5 text-[12.5px]",
                                  )}
                                  disabled={busy}
                                >
                                  {busy ? (
                                    <Loader size="sm" />
                                  ) : (
                                    <>
                                      <Send className="size-3.5" />
                                      Reply
                                    </>
                                  )}
                                </button>
                              }
                            />
                          </form>
                        ) : (
                          <div className="mt-5 flex flex-wrap items-center justify-between gap-4 rounded-[12px] border border-border bg-muted/25 p-5">
                            <div>
                              <p className="text-[14px] font-semibold text-foreground">
                                Join the conversation
                              </p>
                              <p className="mt-0.5 text-[13px] text-muted-foreground">
                                Sign in with your email to post a reply, vote, or
                                follow updates.
                              </p>
                            </div>
                            <button
                              type="button"
                              className={portalPrimaryBtnClass}
                              onClick={() => {
                                setAuthError("");
                                setAuth(true);
                              }}
                            >
                              Sign in to reply
                            </button>
                          </div>
                        ))}
                    </article>

                    {/* Right: Sticky Context & Actions Sidebar */}
                    <aside
                      className="sticky top-[84px] hidden min-w-0 space-y-4 lg:block"
                      aria-label="Conversation details"
                    >
                      <div className="rounded-[12px] border border-border bg-card p-5 shadow-2xs space-y-3.5">
                        {d.category === "feature" && d.public && (
                          <button
                            type="button"
                            aria-pressed={d.voted}
                            disabled={busy || votingId === d.id}
                            aria-label={`${d.voted ? "Remove upvote from" : "Upvote"} ${d.title}`}
                            onClick={() => vote(d)}
                            className={cn(
                              "flex h-9 w-full items-center justify-between rounded-[7px] border px-3 text-[13px] font-semibold transition-colors cursor-pointer disabled:opacity-50",
                              d.voted
                                ? "border-[var(--portal-accent-border)] bg-[var(--portal-accent-soft)] text-[var(--portal-accent-text)]"
                                : "border-border bg-background text-foreground hover:border-[var(--portal-accent-border)] hover:bg-[var(--portal-accent-soft)]/50",
                            )}
                          >
                            <span className="inline-flex items-center gap-1.5">
                              <ArrowUp className="size-4" />
                              {d.voted ? "Upvoted" : "Upvote"}
                            </span>
                            <span className="tabular-nums">{d.votes}</span>
                          </button>
                        )}
                        <div className="grid grid-cols-2 gap-2">
                          <button
                            type="button"
                            disabled={busy}
                            aria-pressed={Boolean(d.following)}
                            onClick={toggleFollow}
                            className={cn(
                              "inline-flex h-8 items-center justify-center gap-1.5 rounded-[7px] border px-2.5 text-[12px] font-medium transition-colors cursor-pointer disabled:opacity-50",
                              d.following
                                ? "border-[var(--portal-accent-border)] bg-[var(--portal-accent-soft)] text-[var(--portal-accent-text)]"
                                : "border-border bg-background text-muted-foreground hover:bg-muted/60 hover:text-foreground",
                            )}
                          >
                            {d.following ? (
                              <Check className="size-3.5" />
                            ) : (
                              <Bell className="size-3.5" />
                            )}
                            {d.following ? "Following" : "Follow"}
                          </button>
                          <button
                            type="button"
                            onClick={copyThreadLink}
                            className="inline-flex h-8 items-center justify-center gap-1.5 rounded-[7px] border border-border bg-background px-2.5 text-[12px] font-medium text-muted-foreground transition-colors hover:bg-muted/60 hover:text-foreground cursor-pointer"
                          >
                            <Link2 className="size-3.5" />
                            Copy link
                          </button>
                        </div>

                        <div className="border-t border-border/80 pt-3.5">
                          <dl className="space-y-2.5 text-[12.5px]">
                            <div className="flex items-center justify-between gap-3">
                              <dt className="text-muted-foreground">Status</dt>
                              <dd>
                                <StatusPill status={displayStatus} />
                              </dd>
                            </div>
                            <div className="flex items-center justify-between gap-3">
                              <dt className="text-muted-foreground">
                                Visibility
                              </dt>
                              <dd className="font-medium text-foreground">
                                {d.public ? "Public" : "Private"}
                              </dd>
                            </div>
                            <div className="flex items-center justify-between gap-3">
                              <dt className="text-muted-foreground">
                                Participants
                              </dt>
                              <dd className="font-medium tabular-nums text-foreground">
                                {d.participantCount ?? 0}
                              </dd>
                            </div>
                            <div className="flex items-center justify-between gap-3">
                              <dt className="text-muted-foreground">Updated</dt>
                              <dd className="font-medium text-foreground">
                                {new Date(d.updatedAt).toLocaleDateString(
                                  undefined,
                                  { dateStyle: "medium" },
                                )}
                              </dd>
                            </div>
                            <div className="flex items-center justify-between gap-3">
                              <dt className="text-muted-foreground">
                                Reference
                              </dt>
                              <dd className="font-mono text-[11.5px] text-foreground">
                                #THR-{d.id.slice(-3).toUpperCase()}
                              </dd>
                            </div>
                          </dl>
                        </div>

                        <p className="border-t border-border/80 pt-3 text-[11.5px] leading-relaxed text-muted-foreground">
                          {d.public
                            ? token
                              ? "Anyone can read and join this conversation."
                              : "Anyone can read this conversation. Sign in to participate."
                            : "Only you and the support team can read this conversation."}
                        </p>
                      </div>

                      {token && d.category === "support" && (
                        <div className="rounded-[12px] border border-border bg-card p-4 shadow-2xs">
                          <SupportControls
                            status={d.status}
                            humanSupport={d.humanSupport}
                            busy={busy}
                            stacked
                            onEscalate={() =>
                              void act(() =>
                                threadsApi.escalate(base, d.id, token),
                              )
                            }
                            onToggleStatus={() =>
                              void act(() =>
                                threadsApi.updateStatus(
                                  base,
                                  d.id,
                                  token,
                                  d.status === "open" ? "resolved" : "open",
                                ),
                              )
                            }
                          />
                        </div>
                      )}
                    </aside>

                    {/* Mobile Thread Details Popup */}
                    <Dialog open={detailsOpen} onOpenChange={setDetailsOpen}>
                      <DialogContent className="gap-0 overflow-hidden rounded-[14px] border-border bg-card p-0 text-foreground shadow-2xl ring-1 ring-black/5 dark:ring-white/5 sm:max-w-[400px]">
                        <DialogHeader className="border-b border-border/80 px-5 py-4 pr-12 text-left">
                          <DialogTitle className="text-[15px] font-semibold">
                            Thread details
                          </DialogTitle>
                          <DialogDescription className="text-[12.5px]">
                            Context and metadata for this conversation.
                          </DialogDescription>
                        </DialogHeader>
                        <dl className="divide-y divide-border/70 px-5 py-2 text-[13px]">
                          {[
                            ["Type", PORTAL_CATEGORY_META[d.category].label],
                            ["Visibility", d.public ? "Public" : "Private"],
                            [
                              "Status",
                              PORTAL_STATUS_LABELS[displayStatus] ||
                                displayStatus,
                            ],
                            ["Participants", String(d.participantCount ?? 0)],
                            [
                              "Updated",
                              new Date(d.updatedAt).toLocaleDateString(
                                undefined,
                                { dateStyle: "medium" },
                              ),
                            ],
                            [
                              "Reference",
                              `#THR-${d.id.slice(-3).toUpperCase()}`,
                            ],
                          ].map(([label, value]) => (
                            <div
                              key={label}
                              className="flex justify-between gap-4 py-2.5"
                            >
                              <dt className="text-muted-foreground">{label}</dt>
                              <dd className="text-right font-medium text-foreground">
                                {value}
                              </dd>
                            </div>
                          ))}
                        </dl>
                      </DialogContent>
                    </Dialog>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </main>
  );
}

function SupportControls({
  status,
  humanSupport,
  busy,
  stacked = false,
  onEscalate,
  onToggleStatus,
}: {
  status: string;
  humanSupport: boolean;
  busy: boolean;
  stacked?: boolean;
  onEscalate: () => void;
  onToggleStatus: () => void;
}) {
  return (
    <div className="space-y-3">
      <div className="flex items-start gap-2.5">
        {humanSupport ? (
          <ShieldCheck className="mt-0.5 size-4 shrink-0 text-primary" />
        ) : (
          <UserRound className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
        )}
        <div className="min-w-0">
          <p className="text-[12.5px] font-semibold text-foreground">
            {humanSupport ? "With the support team" : "Private support"}
          </p>
          <p className="mt-0.5 text-[11.5px] leading-relaxed text-muted-foreground">
            {humanSupport
              ? "A team member has been notified and will reply here."
              : "Need a human? Escalate this thread to the support team."}
          </p>
        </div>
      </div>
      <div className={cn("flex gap-2", stacked ? "flex-col" : "flex-wrap")}>
        {status === "open" && !humanSupport && (
          <button
            type="button"
            disabled={busy}
            onClick={onEscalate}
            className={cn(
              portalSecondaryBtnClass,
              "h-8 text-[12px]",
              stacked && "w-full",
            )}
          >
            Request a team member
          </button>
        )}
        {(status === "open" || status === "resolved") && (
          <button
            type="button"
            disabled={busy}
            onClick={onToggleStatus}
            className={cn(
              portalSecondaryBtnClass,
              "h-8 text-[12px]",
              stacked && "w-full",
            )}
          >
            {status === "open" ? "Mark as resolved" : "Reopen thread"}
          </button>
        )}
      </div>
    </div>
  );
}

function PortalLoading() {
  return (
    <main
      className="grid min-h-screen place-items-center bg-background"
      aria-label="Loading Threads"
    >
      <Loader size="lg" />
    </main>
  );
}

function ReplyReference({
  replyTo,
}: {
  replyTo: { id: string; text: string; author: string; deleted?: boolean };
}) {
  return (
    <a
      href={`#reply-${replyTo.id}`}
      className="mb-2.5 flex items-start gap-2 rounded-[8px] border border-border/70 border-l-2 border-l-primary bg-muted/35 px-3 py-2 text-muted-foreground no-underline transition-colors hover:bg-muted/60"
      onClick={(event) => {
        event.preventDefault();
        navigateToReply(replyTo.id);
      }}
    >
      <CornerDownRight className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" />
      <div className="min-w-0">
        <strong className="block text-[12px] font-semibold text-foreground">
          {replyTo.author}
        </strong>
        <span className="mt-0.5 line-clamp-2 block text-[12px] leading-normal">
          {replyTo.text}
        </span>
      </div>
    </a>
  );
}

function isImageAttachment(file: { key: string; name: string }) {
  return (
    /\.(png|jpe?g|webp|gif)$/i.test(file.name) ||
    /\.(png|jpe?g|webp|gif)$/i.test(file.key)
  );
}

function AttachmentImage({
  file,
  base,
  threadId,
  token,
  onOpen,
}: {
  file: { key: string; name: string };
  base: string;
  threadId: string;
  token: string;
  onOpen: (image: { url: string; name: string }) => void;
}) {
  const [imgFailed, setImgFailed] = useState(false);
  const { data, isLoading, isError } = useQuery({
    queryKey: ["thread-attachment-url", base, threadId, file.key, token],
    queryFn: () => threadsApi.getAttachmentUrl(base, threadId, token, file.key),
    staleTime: 4 * 60 * 1000,
    retry: 1,
  });

  if (isLoading) {
    return (
      <div
        role="status"
        aria-label={`Loading ${file.name}`}
        className="grid h-40 w-56 place-items-center rounded-[10px] border border-border bg-muted/25"
      >
        <Loader size="sm" />
      </div>
    );
  }

  if (isError || imgFailed || !data?.url) {
    return (
      <button
        type="button"
        className="inline-flex h-8 items-center gap-1.5 rounded-[7px] border border-border bg-muted/35 px-2.5 text-[12px] font-medium text-foreground transition-colors hover:bg-muted/75 cursor-pointer"
        onClick={async () => {
          try {
            const result = await threadsApi.getAttachmentUrl(
              base,
              threadId,
              token,
              file.key,
            );
            window.open(result.url, "_blank", "noopener,noreferrer");
          } catch {
            toast.error("Could not open attachment");
          }
        }}
      >
        <Paperclip className="size-3.5 text-muted-foreground" />
        <span className="max-w-[220px] truncate">{file.name}</span>
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={() => onOpen({ url: data.url, name: file.name })}
      className="group/img relative block overflow-hidden rounded-[10px] border border-border bg-muted/20 text-left transition-all hover:border-foreground/30 focus-visible:outline-2 focus-visible:outline-primary cursor-zoom-in"
      title={`Click to view ${file.name}`}
    >
      <img
        src={data.url}
        alt={file.name}
        loading="lazy"
        onError={() => setImgFailed(true)}
        className="max-h-72 max-w-full w-auto object-contain transition-opacity group-hover/img:opacity-95 sm:max-w-[420px]"
      />
    </button>
  );
}

function Attachments({
  files,
  base,
  threadId,
  token,
}: {
  files?: { key: string; name: string }[];
  base: string;
  threadId: string;
  token: string;
}) {
  const [lightbox, setLightbox] = useState<{ url: string; name: string } | null>(
    null,
  );

  if (!files?.length) return null;

  const images = files.filter(isImageAttachment);
  const otherFiles = files.filter((file) => !isImageAttachment(file));

  return (
    <div className="mt-3 space-y-2.5">
      {images.length > 0 && (
        <div className="flex flex-wrap gap-2.5">
          {images.map((file) => (
            <AttachmentImage
              key={file.key}
              file={file}
              base={base}
              threadId={threadId}
              token={token}
              onOpen={setLightbox}
            />
          ))}
        </div>
      )}

      {otherFiles.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {otherFiles.map((file) => (
            <button
              key={file.key}
              type="button"
              className="inline-flex h-8 items-center gap-1.5 rounded-[7px] border border-border bg-muted/35 px-2.5 text-[12px] font-medium text-foreground transition-colors hover:bg-muted/75 cursor-pointer"
              onClick={async () => {
                try {
                  const result = await threadsApi.getAttachmentUrl(
                    base,
                    threadId,
                    token,
                    file.key,
                  );
                  window.open(result.url, "_blank", "noopener,noreferrer");
                } catch {
                  toast.error("Could not open attachment");
                }
              }}
            >
              <Paperclip className="size-3.5 text-muted-foreground" />
              <span className="max-w-[220px] truncate">{file.name}</span>
            </button>
          ))}
        </div>
      )}

      <Dialog
        open={Boolean(lightbox)}
        onOpenChange={(open) => {
          if (!open) setLightbox(null);
        }}
      >
        <DialogContent className="max-h-[92vh] max-w-[min(92vw,960px)] gap-0 overflow-hidden rounded-[14px] border-border bg-card p-0 text-foreground shadow-2xl">
          <DialogHeader className="flex-row items-center justify-between gap-4 border-b border-border/80 px-5 py-3.5 pr-12 text-left">
            <DialogTitle className="truncate text-[14px] font-medium text-foreground">
              {lightbox?.name || "Image"}
            </DialogTitle>
            <DialogDescription className="sr-only">
              Full size preview of attached image.
            </DialogDescription>
            {lightbox && (
              <a
                href={lightbox.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-[7px] border border-border bg-background px-2.5 text-[12px] font-medium text-foreground no-underline transition-colors hover:bg-muted"
              >
                <ExternalLink className="size-3.5" />
                Open original
              </a>
            )}
          </DialogHeader>
          {lightbox && (
            <div className="flex max-h-[calc(92vh-60px)] items-center justify-center overflow-auto bg-black/5 p-4 dark:bg-black/40">
              <img
                src={lightbox.url}
                alt={lightbox.name}
                className="max-h-[calc(92vh-96px)] max-w-full rounded-[8px] object-contain"
              />
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

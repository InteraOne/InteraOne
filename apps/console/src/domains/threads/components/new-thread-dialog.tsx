import {
  ArrowLeft,
  ArrowUpRight,
  Bug,
  CheckCircle2,
  ChevronRight,
  CircleHelp,
  LockKeyhole,
  MessageSquare,
  Send,
  Sparkles,
} from "lucide-react";
import type { FormEvent } from "react";
import { useEffect, useState } from "react";
import { cn } from "@/shared/lib/utils";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/shared/ui/dialog";
import { Input } from "@/shared/ui/input";
import { Loader } from "@/shared/ui/loader";
import { Composer } from "./composer";
import {
  portalInputClass,
  portalPrimaryBtnClass,
  portalSecondaryBtnClass,
} from "./portal-constants";
import { threadsApi } from "../api/threads.api";
import type { Thread, ThreadCategory } from "../types/types";

const THREAD_TYPES = [
  {
    value: "support",
    label: "Private support",
    badge: "Private",
    help: "Speak privately with the support team",
    heading: "Contact support",
    description: "Only you and the support team can see this conversation.",
    titlePlaceholder: "What do you need help with?",
    detailsPlaceholder:
      "Describe what you tried, what happened, and what you expected…",
    icon: LockKeyhole,
  },
  {
    value: "question",
    label: "Question",
    badge: "Public",
    help: "Ask the community and team publicly",
    heading: "Ask a question",
    description: "Share a question so other members and the team can help.",
    titlePlaceholder: "What would you like to know?",
    detailsPlaceholder: "Share details that will help others answer…",
    icon: CircleHelp,
  },
  {
    value: "feature",
    label: "Feature request",
    badge: "Public",
    help: "Propose an improvement or new capability",
    heading: "Request a feature",
    description:
      "Explain the problem and the improvement you would like to see.",
    titlePlaceholder: "What would you like us to improve?",
    detailsPlaceholder:
      "Describe the problem, your ideal outcome, and who would benefit…",
    icon: Sparkles,
  },
  {
    value: "discussion",
    label: "Discussion",
    badge: "Public",
    help: "Share an idea or start a conversation",
    heading: "Start a discussion",
    description: "Introduce a topic for the community to explore together.",
    titlePlaceholder: "What would you like to discuss?",
    detailsPlaceholder:
      "Add context, your perspective, or a question for the community…",
    icon: MessageSquare,
  },
  {
    value: "bug",
    label: "Bug report",
    badge: "Public",
    help: "Report an issue publicly so it can be tracked",
    heading: "Report a bug",
    description: "Help the team reproduce and understand the issue.",
    titlePlaceholder: "What is not working?",
    detailsPlaceholder:
      "Describe the steps to reproduce, expected result, and what happened…",
    icon: Bug,
  },
] satisfies Array<{
  value: ThreadCategory;
  label: string;
  badge: "Private" | "Public";
  help: string;
  heading: string;
  description: string;
  titlePlaceholder: string;
  detailsPlaceholder: string;
  icon: typeof CircleHelp;
}>;

type NewThreadDialogProps = {
  open: boolean;
  busy: boolean;
  base: string;
  token: string;
  onOpenChange: (open: boolean) => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  onThread: (id: string) => void;
};

export function NewThreadDialog({
  open,
  busy,
  base,
  token,
  onOpenChange,
  onSubmit,
  onThread,
}: NewThreadDialogProps) {
  const [category, setCategory] = useState<ThreadCategory | null>(null);
  const [title, setTitle] = useState("");
  const [matches, setMatches] = useState<Thread[]>([]);
  const [matching, setMatching] = useState(false);

  useEffect(() => {
    if (!open || title.trim().length < 6) return;
    let current = true;
    const timer = window.setTimeout(() => {
      setMatching(true);
      void threadsApi
        .findSimilar(base, token, title)
        .then((threads) => {
          if (current) setMatches(threads);
        })
        .catch(() => {
          if (current) setMatches([]);
        })
        .finally(() => {
          if (current) setMatching(false);
        });
    }, 300);
    return () => {
      current = false;
      window.clearTimeout(timer);
    };
  }, [base, open, title, token]);

  function changeOpen(next: boolean) {
    if (!next) {
      setTitle("");
      setMatches([]);
      setMatching(false);
      setCategory(null);
    }
    onOpenChange(next);
  }

  const selectedType = THREAD_TYPES.find((type) => type.value === category);

  return (
    <Dialog open={open} onOpenChange={changeOpen}>
      <DialogContent className="max-h-[90vh] max-w-[580px] gap-0 overflow-y-auto rounded-[14px] border-border bg-card p-0 text-foreground shadow-2xl ring-1 ring-black/5 dark:ring-white/5">
        <DialogHeader className="border-b border-border/80 px-5 py-4 pr-12 text-left">
          {selectedType && (
            <button
              type="button"
              className="mb-1.5 inline-flex w-max items-center gap-1 rounded-[5px] px-1 -ml-1 py-0.5 text-[12px] font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground cursor-pointer"
              onClick={() => {
                setCategory(null);
                setTitle("");
                setMatches([]);
                setMatching(false);
              }}
            >
              <ArrowLeft className="size-3.5" />
              All thread types
            </button>
          )}
          <DialogTitle className="text-[16px] font-semibold tracking-[-0.015em] text-foreground">
            {selectedType ? selectedType.heading : "New thread"}
          </DialogTitle>
          <DialogDescription className="text-[12.5px] text-muted-foreground">
            {selectedType
              ? selectedType.description
              : "Select a category to start a conversation."}
          </DialogDescription>
        </DialogHeader>

        {!selectedType ? (
          <div className="grid gap-1.5 p-4" aria-label="Thread types">
            {THREAD_TYPES.map(({ value, label, badge, help, icon: Icon }) => (
              <button
                type="button"
                key={value}
                onClick={() => setCategory(value)}
                className="group grid grid-cols-[36px_minmax(0,1fr)_16px] items-center gap-3 rounded-[10px] border border-transparent bg-muted/25 px-3 py-2.5 text-left transition-all hover:border-border hover:bg-muted/60 focus-visible:outline-2 focus-visible:outline-[var(--portal-accent,var(--ring))] cursor-pointer"
              >
                <span
                  className="grid size-9 place-items-center rounded-[8px] border border-border/80 bg-card text-foreground shadow-2xs transition-colors group-hover:text-primary"
                  aria-hidden="true"
                >
                  <Icon className="size-4" />
                </span>
                <span className="min-w-0">
                  <span className="flex items-center gap-2">
                    <strong className="text-[13.5px] font-medium text-foreground">
                      {label}
                    </strong>
                    <span
                      className={cn(
                        "rounded-full border px-1.5 py-0.5 text-[10px] font-medium leading-none",
                        badge === "Private"
                          ? "border-amber-500/25 bg-amber-500/10 text-amber-700 dark:text-amber-400"
                          : "border-border bg-card text-muted-foreground",
                      )}
                    >
                      {badge}
                    </span>
                  </span>
                  <small className="mt-0.5 block text-[12px] text-muted-foreground">
                    {help}
                  </small>
                </span>
                <ChevronRight
                  className="size-4 text-muted-foreground/70 transition-transform group-hover:translate-x-0.5 group-hover:text-foreground"
                  aria-hidden="true"
                />
              </button>
            ))}
          </div>
        ) : (
          <>
            <form
              id="threads-new-form"
              onSubmit={onSubmit}
              className="grid gap-4 px-5 py-4"
            >
              <input type="hidden" name="category" value={selectedType.value} />

              <label className="grid gap-1.5 text-[13px] font-medium text-foreground">
                Title
                <Input
                  name="title"
                  required
                  autoFocus
                  maxLength={180}
                  value={title}
                  onChange={(event) => {
                    const next = event.target.value;
                    setTitle(next);
                    if (next.trim().length < 6) {
                      setMatches([]);
                      setMatching(false);
                    }
                  }}
                  placeholder={selectedType.titlePlaceholder}
                  className={cn(portalInputClass, "h-10")}
                />
              </label>

              {(matching || matches.length > 0) && (
                <section
                  className="overflow-hidden rounded-[10px] border border-border bg-muted/20"
                  aria-live="polite"
                >
                  <header className="flex items-center gap-2 border-b border-border/80 bg-muted/40 px-3 py-2 text-[12px] font-medium text-foreground">
                    <Sparkles className="size-3.5 text-primary" />
                    <span>Similar existing threads</span>
                    <span className="ml-auto font-mono text-[11px] text-muted-foreground">
                      {matching
                        ? "Searching…"
                        : `${matches.length} ${matches.length === 1 ? "match" : "matches"}`}
                    </span>
                  </header>
                  {matching ? (
                    <div className="grid min-h-14 place-items-center">
                      <Loader size="sm" />
                    </div>
                  ) : (
                    <div className="divide-y divide-border/70">
                      {matches.map((thread) => (
                        <button
                          type="button"
                          key={thread.id}
                          className="flex w-full items-center gap-2 px-3 py-2 text-left text-[12px] transition-colors hover:bg-muted/60 cursor-pointer"
                          onClick={() => {
                            changeOpen(false);
                            onThread(thread.id);
                          }}
                        >
                          <CheckCircle2
                            className={cn(
                              "size-3.5 shrink-0",
                              thread.status === "resolved"
                                ? "text-emerald-600 dark:text-emerald-400"
                                : "text-muted-foreground",
                            )}
                          />
                          <code className="shrink-0 font-mono text-[11px] text-muted-foreground">
                            #THR-{thread.id.slice(-3).toUpperCase()}
                          </code>
                          <span className="min-w-0 flex-1 truncate font-medium text-foreground">
                            {thread.title}
                          </span>
                          <span className="inline-flex shrink-0 items-center gap-0.5 font-medium text-primary">
                            View <ArrowUpRight className="size-3" />
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </section>
              )}

              <div className="grid gap-1.5 text-[12.5px] font-medium text-foreground">
                <span>Details</span>
                <Composer
                  key={(open ? "open" : "closed") + "-" + selectedType.value}
                  base={base}
                  token={token}
                  placeholder={selectedType.detailsPlaceholder}
                />
              </div>
            </form>

            <DialogFooter className="border-t border-border/80 bg-muted/20 px-5 py-3">
              <button
                type="button"
                className={portalSecondaryBtnClass}
                onClick={() => changeOpen(false)}
                disabled={busy}
              >
                Cancel
              </button>
              <button
                form="threads-new-form"
                disabled={busy}
                className={portalPrimaryBtnClass}
              >
                {busy ? <Loader size="sm" /> : <Send className="size-3.5" />}
                {busy
                  ? "Publishing…"
                  : `Publish ${selectedType.label.toLowerCase()}`}
              </button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

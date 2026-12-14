import {
  Bell,
  Compass,
  CornerDownLeft,
  Map,
  MessageSquarePlus,
  ScrollText,
  Search,
  Sparkles,
} from "lucide-react";
import { useMemo, useState } from "react";
import { cn } from "@/shared/lib/utils";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/shared/ui/dialog";
import type { PortalView, Thread } from "../types/types";
import { PORTAL_STATUS_LABELS } from "./portal-constants";

type CommandPaletteProps = {
  open: boolean;
  threads: Thread[];
  onOpenChange: (open: boolean) => void;
  onThread: (id: string) => void;
  onNewThread: () => void;
  onView: (view: PortalView) => void;
  onSearch: (query: string) => void;
};

type PaletteAction = {
  id: string;
  group: "threads" | "actions";
  label: string;
  meta?: string;
  code?: string;
  icon: typeof Search;
  run: () => void;
};

export function CommandPalette({
  open,
  threads,
  onOpenChange,
  onThread,
  onNewThread,
  onView,
  onSearch,
}: CommandPaletteProps) {
  const [query, setQuery] = useState("");
  const [selectedIndex, setSelectedIndex] = useState(0);

  const closeThen = (action: () => void) => {
    setQuery("");
    setSelectedIndex(0);
    onOpenChange(false);
    action();
  };

  const results = useMemo(() => {
    const needle = query
      .trim()
      .toLowerCase()
      .replace(/^#thr-/, "");
    if (!needle) return threads.slice(0, 5);
    return threads
      .filter(
        (thread) =>
          thread.title.toLowerCase().includes(needle) ||
          thread.id.toLowerCase().includes(needle),
      )
      .slice(0, 8);
  }, [query, threads]);

  const threadItems: PaletteAction[] = results.map((thread) => ({
    id: `thread-${thread.id}`,
    group: "threads",
    label: thread.title,
    code: `#THR-${thread.id.slice(-3).toUpperCase()}`,
    meta:
      thread.status === "resolved"
        ? "Resolved"
        : thread.category === "feature"
          ? PORTAL_STATUS_LABELS[thread.progress || "under_review"]
          : "Open",
    icon: thread.category === "feature" ? Sparkles : Compass,
    run: () => closeThen(() => onThread(thread.id)),
  }));

  if (query.trim()) {
    threadItems.push({
      id: "search-all",
      group: "threads",
      label: `Search all threads for “${query.trim()}”`,
      icon: Search,
      run: () => closeThen(() => onSearch(query.trim())),
    });
  }

  const navActions: PaletteAction[] = [
    {
      id: "action-new",
      group: "actions",
      label: "Start a new thread",
      icon: MessageSquarePlus,
      run: () => closeThen(onNewThread),
    },
    {
      id: "nav-community",
      group: "actions",
      label: "Go to Community",
      icon: Compass,
      run: () => closeThen(() => onView("community")),
    },
    {
      id: "nav-featured",
      group: "actions",
      label: "Go to Featured",
      icon: Sparkles,
      run: () => closeThen(() => onView("feature")),
    },
    {
      id: "nav-roadmap",
      group: "actions",
      label: "Go to Roadmap",
      icon: Map,
      run: () => closeThen(() => onView("roadmap")),
    },
    {
      id: "nav-changelog",
      group: "actions",
      label: "Go to Changelog",
      icon: ScrollText,
      run: () => closeThen(() => onView("changelog")),
    },
    {
      id: "nav-updates",
      group: "actions",
      label: "Go to Updates",
      icon: Bell,
      run: () => closeThen(() => onView("updates")),
    },
  ];

  const items: PaletteAction[] = [...threadItems, ...navActions];
  const clampedIndex =
    items.length > 0 ? Math.min(selectedIndex, items.length - 1) : 0;

  const threadSectionItems = items.filter((item) => item.group === "threads");
  const actionSectionItems = items.filter((item) => item.group === "actions");

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) {
          setQuery("");
          setSelectedIndex(0);
        }
        onOpenChange(nextOpen);
      }}
    >
      <DialogContent className="w-[calc(100vw-24px)] max-w-[540px] gap-0 overflow-hidden rounded-[14px] border-border bg-card p-0 text-foreground shadow-2xl ring-1 ring-black/5 dark:ring-white/5 [&>button]:hidden">
        <DialogTitle className="sr-only">Search and commands</DialogTitle>
        <DialogDescription className="sr-only">
          Search threads or navigate the portal.
        </DialogDescription>

        <label className="flex h-12 items-center gap-2.5 border-b border-border/80 px-4">
          <Search className="size-4 shrink-0 text-muted-foreground" />
          <input
            autoFocus
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setSelectedIndex(0);
            }}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") {
                e.preventDefault();
                setSelectedIndex((prev) =>
                  items.length ? (prev + 1) % items.length : 0,
                );
              } else if (e.key === "ArrowUp") {
                e.preventDefault();
                setSelectedIndex((prev) =>
                  items.length ? (prev - 1 + items.length) % items.length : 0,
                );
              } else if (e.key === "Enter") {
                e.preventDefault();
                items[clampedIndex]?.run();
              }
            }}
            placeholder="Search threads, #THR-ID, or jump to…"
            className="min-w-0 flex-1 bg-transparent text-[14px] text-foreground placeholder:text-muted-foreground outline-none"
          />
          <kbd className="rounded-[5px] border border-border bg-muted/50 px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
            Esc
          </kbd>
        </label>

        <div className="max-h-[380px] overflow-y-auto p-2">
          {threadSectionItems.length > 0 && (
            <div className="mb-1.5">
              <p className="px-2.5 py-1 text-[11px] font-medium text-muted-foreground">
                {query.trim() ? "Matching threads" : "Recent threads"}
              </p>
              {threadSectionItems.map((item) => {
                const idx = items.indexOf(item);
                const active = idx === clampedIndex;
                const Icon = item.icon;
                return (
                  <button
                    type="button"
                    key={item.id}
                    onMouseEnter={() => setSelectedIndex(idx)}
                    onClick={item.run}
                    className={cn(
                      "flex h-9 w-full items-center gap-2.5 rounded-[7px] px-2.5 text-left text-[13px] transition-colors cursor-pointer",
                      active
                        ? "bg-muted text-foreground"
                        : "text-foreground/85 hover:bg-muted/60",
                    )}
                  >
                    <Icon
                      className={cn(
                        "size-4 shrink-0",
                        active ? "text-primary" : "text-muted-foreground",
                      )}
                    />
                    {item.code && (
                      <code className="shrink-0 font-mono text-[11px] text-muted-foreground">
                        {item.code}
                      </code>
                    )}
                    <span className="min-w-0 flex-1 truncate font-medium">
                      {item.label}
                    </span>
                    {item.meta ? (
                      <span className="shrink-0 text-[11px] text-muted-foreground">
                        {item.meta}
                      </span>
                    ) : (
                      <CornerDownLeft className="size-3.5 shrink-0 text-muted-foreground" />
                    )}
                  </button>
                );
              })}
            </div>
          )}

          {threadSectionItems.length > 0 && (
            <div className="my-1.5 h-px bg-border/80" />
          )}

          <div>
            <p className="px-2.5 py-1 text-[11px] font-medium text-muted-foreground">
              Actions &amp; navigation
            </p>
            {actionSectionItems.map((item) => {
              const idx = items.indexOf(item);
              const active = idx === clampedIndex;
              const Icon = item.icon;
              return (
                <button
                  type="button"
                  key={item.id}
                  onMouseEnter={() => setSelectedIndex(idx)}
                  onClick={item.run}
                  className={cn(
                    "flex h-9 w-full items-center gap-2.5 rounded-[7px] px-2.5 text-left text-[13px] transition-colors cursor-pointer",
                    active
                      ? "bg-muted text-foreground"
                      : "text-foreground/85 hover:bg-muted/60",
                  )}
                >
                  <Icon
                    className={cn(
                      "size-4 shrink-0",
                      active ? "text-primary" : "text-muted-foreground",
                    )}
                  />
                  <span className="min-w-0 flex-1 truncate font-medium">
                    {item.label}
                  </span>
                  {active && (
                    <CornerDownLeft className="size-3.5 shrink-0 text-muted-foreground" />
                  )}
                </button>
              );
            })}
          </div>
        </div>

        <footer className="flex items-center gap-4 border-t border-border/80 bg-muted/20 px-4 py-2 text-[11px] text-muted-foreground">
          <span>↑↓ Navigate</span>
          <span>↵ Open</span>
          <span>Esc Close</span>
          <span className="ml-auto font-medium">InteraOne Threads</span>
        </footer>
      </DialogContent>
    </Dialog>
  );
}

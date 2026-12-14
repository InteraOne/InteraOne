import { cn } from "@/shared/lib/utils";
import { Loader } from "@/shared/ui/loader";
import type { ThreadCategory, ThreadProgress, ThreadStatus } from "../types/types";
import { PORTAL_CATEGORY_META, PORTAL_STATUS_LABELS } from "./portal-constants";

const STATUS_STYLES: Record<string, { dot: string; badge: string }> = {
  under_review: {
    dot: "bg-amber-500",
    badge:
      "border-amber-500/20 bg-amber-500/8 text-amber-700 dark:text-amber-400",
  },
  planned: {
    dot: "bg-sky-500",
    badge: "border-sky-500/20 bg-sky-500/8 text-sky-700 dark:text-sky-400",
  },
  in_progress: {
    dot: "bg-violet-500",
    badge:
      "border-violet-500/20 bg-violet-500/8 text-violet-700 dark:text-violet-400",
  },
  shipped: {
    dot: "bg-emerald-500",
    badge:
      "border-emerald-500/20 bg-emerald-500/8 text-emerald-700 dark:text-emerald-400",
  },
  resolved: {
    dot: "bg-emerald-500",
    badge:
      "border-emerald-500/20 bg-emerald-500/8 text-emerald-700 dark:text-emerald-400",
  },
  closed: {
    dot: "bg-muted-foreground/60",
    badge: "border-border bg-muted/60 text-muted-foreground",
  },
  open: {
    dot: "bg-[var(--portal-accent,var(--primary))]",
    badge: "border-border bg-muted/50 text-foreground",
  },
};

export function StatusDot({
  status,
  className,
}: {
  status: ThreadStatus | ThreadProgress | string;
  className?: string;
}) {
  const style = STATUS_STYLES[status] ?? STATUS_STYLES.open;
  return (
    <span
      aria-hidden="true"
      className={cn(
        "inline-block size-1.5 shrink-0 rounded-full",
        style.dot,
        className,
      )}
    />
  );
}

export function StatusPill({
  status,
  label,
  className,
}: {
  status: ThreadStatus | ThreadProgress | string;
  label?: string;
  className?: string;
}) {
  const style = STATUS_STYLES[status] ?? STATUS_STYLES.open;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-1 text-[12px] font-medium leading-4",
        style.badge,
        className,
      )}
    >
      <StatusDot status={status} />
      {label ?? PORTAL_STATUS_LABELS[status] ?? status}
    </span>
  );
}

export function CategoryPill({
  category,
  className,
}: {
  category: ThreadCategory;
  className?: string;
}) {
  const meta = PORTAL_CATEGORY_META[category];
  const Icon = meta.icon;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 whitespace-nowrap rounded-[6px] border border-border bg-muted/55 px-2.5 py-1 text-[12px] font-medium leading-4 text-foreground/90",
        className,
      )}
    >
      <Icon className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
      {meta.label}
    </span>
  );
}

export function ThreadListSkeleton() {
  return (
    <div
      role="status"
      aria-label="Loading threads"
      className="grid min-h-[260px] place-items-center"
    >
      <Loader size="md" />
    </div>
  );
}

export function ThreadDetailSkeleton() {
  return (
    <div
      role="status"
      aria-label="Loading thread"
      className="grid min-h-[340px] place-items-center"
    >
      <Loader size="md" />
    </div>
  );
}

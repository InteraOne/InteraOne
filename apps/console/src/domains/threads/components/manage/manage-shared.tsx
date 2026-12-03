import { CircleAlert, Eye, EyeOff, type LucideIcon } from "lucide-react";
import type { ThreadDomain } from "../../types/types";

export const THREAD_CATEGORY_LABELS = {
  support: "Private support",
  discussion: "Discussion",
  question: "Question",
  bug: "Bug report",
  feature: "Feature request",
} as const;

const STATUS_META: Record<
  string,
  { label: string; dot: string; tone: string }
> = {
  open: {
    label: "Open",
    dot: "bg-primary-emphasis",
    tone: "text-foreground",
  },
  resolved: {
    label: "Resolved",
    dot: "bg-emerald-500",
    tone: "text-emerald-700 dark:text-emerald-300",
  },
  closed: {
    label: "Closed",
    dot: "bg-muted-foreground/60",
    tone: "text-muted-foreground",
  },
  under_review: {
    label: "Under review",
    dot: "bg-amber-500",
    tone: "text-amber-700 dark:text-amber-300",
  },
  planned: {
    label: "Planned",
    dot: "bg-violet-500",
    tone: "text-violet-700 dark:text-violet-300",
  },
  in_progress: {
    label: "In progress",
    dot: "bg-sky-500",
    tone: "text-sky-700 dark:text-sky-300",
  },
  shipped: {
    label: "Shipped",
    dot: "bg-emerald-500",
    tone: "text-emerald-700 dark:text-emerald-300",
  },
};

export function ThreadStatusText({ value }: { value: string }) {
  const meta = STATUS_META[value] ?? {
    label: value,
    dot: "bg-muted-foreground",
    tone: "text-muted-foreground",
  };
  return (
    <span
      className={`inline-flex items-center gap-2 whitespace-nowrap text-xs font-medium ${meta.tone}`}
    >
      <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${meta.dot}`} />
      {meta.label}
    </span>
  );
}

export function VisibilityText({ isPublic }: { isPublic: boolean }) {
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-xs text-muted-foreground">
      {isPublic ? (
        <Eye className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
      ) : (
        <EyeOff className="h-3.5 w-3.5" />
      )}
      {isPublic ? "Public" : "Private"}
    </span>
  );
}

export function PortalStateText({ enabled }: { enabled: boolean }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 text-xs font-medium ${
        enabled
          ? "text-emerald-700 dark:text-emerald-300"
          : "text-muted-foreground"
      }`}
    >
      <span
        className={`h-1.5 w-1.5 rounded-full ${
          enabled ? "bg-emerald-500" : "bg-muted-foreground/60"
        }`}
      />
      {enabled ? "Published" : "Unpublished"}
    </span>
  );
}

export function DomainStateText({ domain }: { domain: ThreadDomain }) {
  const active = domain.status === "active" && domain.tlsStatus === "active";
  const label = active
    ? "Active"
    : domain.status === "verified"
      ? "DNS verified"
      : domain.status === "provisioning"
        ? "Provisioning"
        : "Awaiting DNS";

  return (
    <span
      className={`inline-flex items-center gap-1.5 text-xs font-medium ${
        active
          ? "text-emerald-700 dark:text-emerald-300"
          : "text-muted-foreground"
      }`}
    >
      <span
        className={`h-1.5 w-1.5 rounded-full ${
          active ? "bg-emerald-500" : "bg-amber-500"
        }`}
      />
      {label}
    </span>
  );
}

export function NoticeBanner({
  title,
  description,
  tone = "warning",
  className = "",
}: {
  title: string;
  description: string;
  tone?: "warning" | "destructive";
  className?: string;
}) {
  const styles =
    tone === "destructive"
      ? "bg-destructive/5 text-destructive"
      : "bg-amber-500/5 text-amber-800 dark:text-amber-200";

  return (
    <div
      role="alert"
      className={`flex items-start gap-3 px-5 py-3.5 ${styles} ${className}`}
    >
      <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" />
      <div className="space-y-0.5">
        <p className="text-sm font-medium">{title}</p>
        <p className="text-xs opacity-90">{description}</p>
      </div>
    </div>
  );
}

export function EmptyState({
  icon: Icon,
  title,
  text,
}: {
  icon: LucideIcon;
  title: string;
  text: string;
}) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
      <Icon className="h-6 w-6 text-muted-foreground/70" />
      <p className="mt-3 text-sm font-medium text-foreground">{title}</p>
      <p className="mt-1 max-w-sm text-xs text-muted-foreground">{text}</p>
    </div>
  );
}

export function WorkspaceSkeleton() {
  return (
    <div
      className="mt-6 border border-border bg-card"
      role="status"
      aria-label="Loading Threads"
    >
      <div className="grid divide-y border-b border-border sm:grid-cols-4 sm:divide-x sm:divide-y-0">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="h-24 animate-pulse bg-muted/20" />
        ))}
      </div>
      <div className="h-80 animate-pulse bg-muted/10" />
    </div>
  );
}

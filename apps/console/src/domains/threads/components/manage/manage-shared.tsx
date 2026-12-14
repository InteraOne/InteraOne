import type { ReactNode } from "react";
import {
  ArrowUpCircle,
  Bug,
  CircleAlert,
  CircleHelp,
  Eye,
  EyeOff,
  LockKeyhole,
  MessageSquare,
  type LucideIcon,
} from "lucide-react";
import { Loader } from "@/shared/ui/loader";
import type { ThreadCategory, ThreadDomain } from "../../types/types";

const STATUS_META: Record<
  string,
  { label: string; dot: string; tone: string }
> = {
  open: {
    label: "Open",
    dot: "bg-brand",
    tone: "text-foreground",
  },
  resolved: {
    label: "Resolved",
    dot: "bg-emerald-500",
    tone: "text-emerald-700 dark:text-emerald-400",
  },
  closed: {
    label: "Closed",
    dot: "bg-muted-foreground/50",
    tone: "text-muted-foreground",
  },
  under_review: {
    label: "Under review",
    dot: "bg-amber-500",
    tone: "text-amber-700 dark:text-amber-400",
  },
  planned: {
    label: "Planned",
    dot: "bg-violet-500",
    tone: "text-violet-700 dark:text-violet-400",
  },
  in_progress: {
    label: "In progress",
    dot: "bg-sky-500",
    tone: "text-sky-700 dark:text-sky-400",
  },
  shipped: {
    label: "Shipped",
    dot: "bg-emerald-500",
    tone: "text-emerald-700 dark:text-emerald-400",
  },
};

const CATEGORY_ICON_META: Record<
  ThreadCategory,
  { icon: LucideIcon; className: string }
> = {
  support: {
    icon: LockKeyhole,
    className: "border-border/80 bg-muted/45 text-muted-foreground",
  },
  discussion: {
    icon: MessageSquare,
    className: "border-border/80 bg-muted/45 text-muted-foreground",
  },
  feature: {
    icon: ArrowUpCircle,
    className: "border-border/80 bg-muted/45 text-muted-foreground",
  },
  bug: {
    icon: Bug,
    className: "border-border/80 bg-muted/45 text-muted-foreground",
  },
  question: {
    icon: CircleHelp,
    className: "border-border/80 bg-muted/45 text-muted-foreground",
  },
};

export function ThreadCategoryIcon({
  category,
  size = "md",
}: {
  category: ThreadCategory;
  size?: "sm" | "md";
}) {
  const meta = CATEGORY_ICON_META[category] ?? CATEGORY_ICON_META.discussion;
  const Icon = meta.icon;
  const box = size === "sm" ? "h-8 w-8 rounded-[7px]" : "h-9 w-9 rounded-[8px]";

  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center border ${box} ${meta.className}`}
      aria-hidden="true"
    >
      <Icon className="h-4 w-4" strokeWidth={1.65} />
    </span>
  );
}

export function ThreadStatusText({ value }: { value: string }) {
  const meta = STATUS_META[value] ?? {
    label: value,
    dot: "bg-muted-foreground",
    tone: "text-muted-foreground",
  };
  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap text-xs font-medium ${meta.tone}`}
    >
      <span
        className={`h-1.5 w-1.5 shrink-0 rounded-full ${meta.dot}`}
        aria-hidden="true"
      />
      {meta.label}
    </span>
  );
}

export function VisibilityText({ isPublic }: { isPublic: boolean }) {
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-xs text-muted-foreground">
      {isPublic ? (
        <Eye
          className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400"
          aria-hidden="true"
        />
      ) : (
        <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
      )}
      {isPublic ? "Public" : "Private"}
    </span>
  );
}

export function PortalStateText({ enabled }: { enabled: boolean }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium ${
        enabled
          ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
          : "bg-muted text-muted-foreground"
      }`}
    >
      <span
        className={`h-1.5 w-1.5 rounded-full ${
          enabled ? "bg-emerald-500" : "bg-muted-foreground/60"
        }`}
        aria-hidden="true"
      />
      {enabled ? "Published" : "Unpublished"}
    </span>
  );
}

export function DomainStateText({ domain }: { domain: ThreadDomain }) {
  const active = domain.status === "active" && domain.tlsStatus === "active";
  const hasError = domain.status === "error" || domain.tlsStatus === "error";
  const label = active
    ? "Active"
    : hasError
      ? "Attention needed"
      : domain.status === "provisioning"
        ? "Provisioning HTTPS"
        : domain.status === "verified"
          ? "DNS verified"
          : "Pending DNS";

  const tone = active
    ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
    : hasError
      ? "bg-destructive/10 text-destructive"
      : "bg-amber-500/10 text-amber-700 dark:text-amber-400";

  const dot = active
    ? "bg-emerald-500"
    : hasError
      ? "bg-destructive"
      : "bg-amber-500";

  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium ${tone}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${dot}`} aria-hidden="true" />
      {label}
    </span>
  );
}

export function ToggleSwitch({
  checked,
  onChange,
  label,
  disabled = false,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card disabled:cursor-not-allowed disabled:opacity-50 ${
        checked ? "bg-brand" : "bg-foreground/20 hover:bg-foreground/30"
      }`}
    >
      <span
        className={`pointer-events-none inline-block h-3.5 w-3.5 rounded-full bg-white shadow-xs transition-transform ${
          checked ? "translate-x-4.5" : "translate-x-0.5"
        }`}
      />
    </button>
  );
}

export function NoticeBanner({
  title,
  description,
  tone = "warning",
  action,
  className = "",
}: {
  title: string;
  description: string;
  tone?: "warning" | "destructive";
  action?: ReactNode;
  className?: string;
}) {
  const styles =
    tone === "destructive"
      ? "border-destructive/25 bg-destructive/5 text-destructive"
      : "border-amber-500/25 bg-amber-500/5 text-amber-800 dark:text-amber-200";

  return (
    <div
      role="alert"
      className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 ${styles} ${className}`}
    >
      <div className="flex items-start gap-2.5">
        <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        <div className="space-y-0.5">
          <p className="text-sm font-medium">{title}</p>
          <p className="text-xs opacity-90">{description}</p>
        </div>
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

export function EmptyState({
  icon: Icon,
  title,
  text,
  action,
  compact = false,
}: {
  icon: LucideIcon;
  title: string;
  text: string;
  action?: ReactNode;
  compact?: boolean;
}) {
  return (
    <div
      className={`flex flex-col items-center justify-center px-6 text-center ${
        compact ? "py-10" : "py-14"
      }`}
    >
      <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-muted text-muted-foreground">
        <Icon className="h-5 w-5" strokeWidth={1.7} aria-hidden="true" />
      </span>
      <p className="mt-3 text-sm font-medium text-foreground">{title}</p>
      <p className="mt-1 max-w-sm text-xs leading-relaxed text-muted-foreground">
        {text}
      </p>
      {action && (
        <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
          {action}
        </div>
      )}
    </div>
  );
}

export function WorkspaceSkeleton() {
  return (
    <div
      className="grid min-h-[380px] place-items-center"
      role="status"
      aria-label="Loading Threads workspace"
    >
      <Loader size="lg" />
    </div>
  );
}

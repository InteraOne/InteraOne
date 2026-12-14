import {
  Bug,
  CircleHelp,
  LockKeyhole,
  MessageSquare,
  Sparkles,
} from "lucide-react";
import type { ThreadCategory, ThreadProgress } from "../types/types";

export const PORTAL_CATEGORY_META: Record<
  ThreadCategory,
  {
    label: string;
    shortLabel: string;
    icon: typeof CircleHelp;
    isPrivate?: boolean;
  }
> = {
  support: {
    label: "Private support",
    shortLabel: "Support",
    icon: LockKeyhole,
    isPrivate: true,
  },
  question: {
    label: "Question",
    shortLabel: "Question",
    icon: CircleHelp,
  },
  discussion: {
    label: "Discussion",
    shortLabel: "Discussion",
    icon: MessageSquare,
  },
  bug: {
    label: "Bug report",
    shortLabel: "Bug",
    icon: Bug,
  },
  feature: {
    label: "Feature request",
    shortLabel: "Feature",
    icon: Sparkles,
  },
};

export const PORTAL_PROGRESS_LABELS: Record<ThreadProgress, string> = {
  under_review: "Under review",
  planned: "Planned",
  in_progress: "In progress",
  shipped: "Shipped",
};

export const PORTAL_STATUS_LABELS: Record<string, string> = {
  open: "Open",
  resolved: "Resolved",
  closed: "Closed",
  under_review: "Under review",
  planned: "Planned",
  in_progress: "In progress",
  shipped: "Shipped",
};

export const portalPrimaryBtnClass =
  "inline-flex h-10 items-center justify-center gap-2 whitespace-nowrap rounded-[8px] bg-primary px-4 text-[14px] font-medium text-primary-foreground shadow-2xs transition-all hover:bg-primary-hover active:bg-primary-pressed focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--portal-accent,var(--ring))] disabled:pointer-events-none disabled:opacity-50 cursor-pointer";

export const portalSecondaryBtnClass =
  "inline-flex h-10 items-center justify-center gap-2 whitespace-nowrap rounded-[8px] border border-border bg-card px-3.5 text-[14px] font-medium text-foreground transition-colors hover:bg-muted/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--portal-accent,var(--ring))] disabled:pointer-events-none disabled:opacity-50 cursor-pointer";

export const portalGhostBtnClass =
  "inline-flex h-9 items-center justify-center gap-1.5 whitespace-nowrap rounded-[8px] px-3 text-[13.5px] font-medium text-muted-foreground transition-colors hover:bg-muted/70 hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--portal-accent,var(--ring))] disabled:pointer-events-none disabled:opacity-50 cursor-pointer";

export const portalInputClass =
  "w-full min-w-0 rounded-[9px] border border-border bg-background/80 px-3.5 text-[14.5px] text-foreground placeholder:text-muted-foreground outline-none transition-all hover:border-foreground/30 focus:border-primary focus:bg-card focus:ring-2 focus:ring-primary/15 disabled:cursor-not-allowed disabled:opacity-50 dark:border-white/[0.14] dark:bg-white/[0.04] dark:hover:border-white/[0.24] dark:focus:border-primary dark:focus:bg-white/[0.06]";

import { Link } from "react-router";
import { formatDistanceToNow } from "date-fns";
import {
  ArrowRight,
  ChevronRight,
  CircleAlert,
  Copy,
  ExternalLink,
  MessageSquare,
} from "lucide-react";
import { Button } from "@/shared/ui/button";
import type {
  ManageThreadsSection,
  ThreadManagement,
} from "../../types/types";
import {
  EmptyState,
  PortalStateText,
  THREAD_CATEGORY_LABELS,
  ThreadStatusText,
  VisibilityText,
} from "./manage-shared";

interface ManageOverviewProps {
  portal: ThreadManagement;
  onNavigate: (section: ManageThreadsSection) => void;
  onCopy: (value: string, label?: string) => Promise<void>;
}

export function ManageOverview({
  portal,
  onNavigate,
  onCopy,
}: ManageOverviewProps) {
  const alerts = [
    portal.overview.escalations > 0 && {
      label: `${portal.overview.escalations} support ${
        portal.overview.escalations === 1 ? "request" : "requests"
      } escalated`,
      action: "Open inbox",
      target: "inbox" as const,
    },
    portal.overview.hidden > 0 && {
      label: `${portal.overview.hidden} hidden ${
        portal.overview.hidden === 1 ? "post" : "posts"
      } in moderation`,
      action: "Review",
      target: "moderation" as const,
    },
    !portal.enabled && {
      label: "Portal is unpublished",
      action: "Publish",
      target: "settings" as const,
    },
    !portal.emailAvailable && {
      label: "Customer email sign-in not configured",
      action: "Settings",
      target: "settings" as const,
    },
  ].filter(Boolean) as Array<{
    label: string;
    action: string;
    target: "inbox" | ManageThreadsSection;
  }>;

  const metrics = [
    {
      label: "Open threads",
      value: portal.overview.open,
      detail: `${portal.overview.total} total`,
    },
    {
      label: "Unresolved support",
      value: portal.overview.openSupport,
      detail: `${portal.overview.resolved} resolved`,
    },
    {
      label: "Community posts",
      value: portal.overview.communityActivity,
      detail: `${portal.overview.hidden} hidden`,
    },
    {
      label: "Feature votes",
      value: portal.overview.featureVotes,
      detail: `${portal.overview.escalations} escalations`,
    },
  ];

  return (
    <section className="mt-6 border border-border bg-card">
      {/* Top Bar: Hosted Portal URL */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border px-5 py-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="text-[15px] font-semibold text-foreground">
              Portal overview
            </h2>
            <PortalStateText enabled={portal.enabled} />
          </div>
          <p className="mt-1 truncate font-mono text-xs text-muted-foreground">
            {portal.hostedUrl}
          </p>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <Button
            size="sm"
            variant="outline"
            onClick={() => void onCopy(portal.hostedUrl, "Portal URL copied")}
            className="cursor-pointer"
          >
            <Copy className="h-3.5 w-3.5" />
            Copy URL
          </Button>
          {portal.enabled && (
            <Button size="sm" variant="outline" asChild className="cursor-pointer">
              <a href={portal.hostedUrl} target="_blank" rel="noreferrer">
                Open portal
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </Button>
          )}
        </div>
      </div>

      {/* Slim actionable strip only when attention is needed */}
      {alerts.length > 0 && (
        <div className="flex flex-wrap items-center gap-x-6 gap-y-1.5 border-b border-border bg-amber-500/5 px-5 py-2.5">
          {alerts.map((alert) => {
            const target = alert.target;
            return (
              <span
                key={alert.label}
                className="inline-flex items-center gap-2 text-xs text-foreground"
              >
                <CircleAlert className="h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
                <span>{alert.label}</span>
                {target === "inbox" ? (
                  <Link
                    to="/dashboard/conversations/inbox/open?channel=threads"
                    className="font-medium text-primary-emphasis hover:underline"
                  >
                    {alert.action}
                  </Link>
                ) : (
                  <button
                    type="button"
                    onClick={() => onNavigate(target)}
                    className="cursor-pointer font-medium text-primary-emphasis hover:underline"
                  >
                    {alert.action}
                  </button>
                )}
              </span>
            );
          })}
        </div>
      )}

      {/* 4-column metric strip */}
      <div className="grid divide-y divide-border border-b border-border sm:grid-cols-2 lg:grid-cols-4 lg:divide-x lg:divide-y-0">
        {metrics.map((metric) => (
          <div key={metric.label} className="px-5 py-4">
            <p className="text-xs font-medium text-muted-foreground">
              {metric.label}
            </p>
            <p className="mt-1.5 text-2xl font-semibold tracking-tight tabular-nums text-foreground">
              {metric.value}
            </p>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {metric.detail}
            </p>
          </div>
        ))}
      </div>

      {/* Recent Activity */}
      <div className="flex items-center justify-between gap-4 border-b border-border px-5 py-3.5">
        <div>
          <h3 className="text-sm font-semibold text-foreground">
            Recent activity
          </h3>
          <p className="text-xs text-muted-foreground">
            Latest customer support requests and community conversations.
          </p>
        </div>
        <Button
          size="sm"
          variant="ghost"
          onClick={() => onNavigate("discussions")}
          className="cursor-pointer text-xs"
        >
          View all threads
          <ArrowRight className="h-3.5 w-3.5" />
        </Button>
      </div>

      {portal.recentThreads.length > 0 ? (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] border-collapse text-left">
            <thead>
              <tr className="border-b border-border bg-muted/25 text-xs font-medium text-muted-foreground">
                <th className="px-5 py-2.5 font-medium">Thread</th>
                <th className="px-3 py-2.5 font-medium">Category</th>
                <th className="px-3 py-2.5 font-medium">Status</th>
                <th className="px-3 py-2.5 font-medium">Visibility</th>
                <th className="px-3 py-2.5 font-medium">Updated</th>
                <th className="w-10 px-5 py-2.5" />
              </tr>
            </thead>
            <tbody className="divide-y divide-border/70 text-sm">
              {portal.recentThreads.map((thread) => (
                <tr
                  key={thread.id}
                  className="transition-colors hover:bg-muted/20"
                >
                  <td className="max-w-md px-5 py-3.5">
                    <Link
                      to={`/dashboard/conversations/inbox/chat/${thread.id}`}
                      className="block truncate font-medium text-foreground hover:text-primary-emphasis hover:underline"
                    >
                      {thread.title}
                    </Link>
                  </td>
                  <td className="whitespace-nowrap px-3 py-3.5 text-xs text-muted-foreground">
                    {THREAD_CATEGORY_LABELS[thread.category]}
                  </td>
                  <td className="whitespace-nowrap px-3 py-3.5">
                    <ThreadStatusText
                      value={
                        thread.category === "feature"
                          ? thread.progress || "under_review"
                          : thread.status
                      }
                    />
                  </td>
                  <td className="whitespace-nowrap px-3 py-3.5">
                    <VisibilityText isPublic={thread.public} />
                  </td>
                  <td className="whitespace-nowrap px-3 py-3.5 text-xs text-muted-foreground">
                    {formatDistanceToNow(new Date(thread.updatedAt), {
                      addSuffix: true,
                    })}
                  </td>
                  <td className="px-5 py-3.5 text-right">
                    <Link
                      aria-label={`Open ${thread.title}`}
                      to={`/dashboard/conversations/inbox/chat/${thread.id}`}
                      className="inline-flex text-muted-foreground hover:text-foreground"
                    >
                      <ChevronRight className="h-4 w-4" />
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <EmptyState
          icon={MessageSquare}
          title="No activity yet"
          text="New support requests and community discussions will appear here."
        />
      )}
    </section>
  );
}

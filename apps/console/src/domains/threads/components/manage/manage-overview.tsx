import { useState } from "react";
import { Link } from "react-router";
import { DropdownMenu } from "radix-ui";
import { format, formatDistanceToNow, parseISO } from "date-fns";
import {
  Activity,
  ArrowUpRight,
  Check,
  CircleAlert,
  Copy,
  FileText,
  Globe,
  Headphones,
  Inbox,
  MessageSquare,
  MoreHorizontal,
  Settings,
  ShieldCheck,
  Sparkles,
  ThumbsUp,
  Users,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  XAxis,
  YAxis,
} from "recharts";
import { Button } from "@/shared/ui/button";
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/shared/ui/chart";
import type {
  ManageThreadsSection,
  Thread,
  ThreadCategory,
  ThreadManagement,
} from "../../types/types";
import {
  getPrimaryPortalUrl,
  THREAD_CATEGORY_LABELS,
} from "./manage-constants";
import {
  EmptyState,
  ThreadCategoryIcon,
  ThreadStatusText,
} from "./manage-shared";

export type OverviewFilterPreset = {
  category?: string;
  status?: string;
  visibility?: string;
  progress?: string;
  escalated?: boolean;
};

interface ManageOverviewProps {
  portal: ThreadManagement;
  onNavigate: (
    section: ManageThreadsSection,
    preset?: OverviewFilterPreset,
  ) => void;
  onCopy: (value: string, label?: string) => Promise<void>;
  onInspectThread: (thread: Thread) => void;
}

type ActivityWindow = "7" | "14" | "30";

const ACTIVITY_CHART_CONFIG = {
  created: {
    label: "New threads",
    color: "#e8785a",
  },
  active: {
    label: "Active threads",
    color: "#9db5f0",
  },
} satisfies ChartConfig;

const CATEGORY_CHART_COLORS: Record<ThreadCategory, string> = {
  support: "#e8785a",
  discussion: "#7391e8",
  feature: "#1fa684",
  bug: "#e2a23b",
  question: "#9b7fe6",
};

const CATEGORY_ORDER: ThreadCategory[] = [
  "support",
  "discussion",
  "feature",
  "bug",
  "question",
];

export function ManageOverview({
  portal,
  onNavigate,
  onCopy,
  onInspectThread,
}: ManageOverviewProps) {
  const [activityWindow, setActivityWindow] = useState<ActivityWindow>("7");
  const [copiedUrl, setCopiedUrl] = useState(false);

  const primaryUrl = getPrimaryPortalUrl(portal);
  const displayUrl = primaryUrl.replace(/^https?:\/\//, "");
  const activeDomains = portal.domains.filter(
    (domain) => domain.status === "active" && domain.tlsStatus === "active",
  );
  const publishedReleases = portal.releases.filter((r) => Boolean(r.publishedAt));
  const draftReleases = portal.releases.filter((r) => !r.publishedAt);
  const featuredCount = portal.overview.featured ?? 0;
  const closedCount = portal.overview.closed ?? 0;

  const resolutionRate =
    portal.overview.total > 0
      ? Math.round(
          ((portal.overview.resolved + closedCount) / portal.overview.total) *
            100,
        )
      : 0;

  const alerts: Array<{
    key: string;
    label: string;
    action: string;
    tone: "warning" | "muted";
    onAction: () => void;
  }> = [];

  if (portal.overview.escalations > 0) {
    alerts.push({
      key: "escalations",
      label: `${portal.overview.escalations} escalated support ${
        portal.overview.escalations === 1 ? "thread" : "threads"
      } awaiting response`,
      action: "View escalated",
      tone: "warning",
      onAction: () => onNavigate("discussions", { escalated: true }),
    });
  }
  if (portal.overview.hidden > 0) {
    alerts.push({
      key: "hidden",
      label: `${portal.overview.hidden} hidden community ${
        portal.overview.hidden === 1 ? "post" : "posts"
      }`,
      action: "Review moderation",
      tone: "warning",
      onAction: () => onNavigate("moderation", { visibility: "private" }),
    });
  }
  if (!portal.enabled) {
    alerts.push({
      key: "unpublished",
      label: "Customer portal is unpublished",
      action: "Publish portal",
      tone: "muted",
      onAction: () => onNavigate("branding"),
    });
  }

  const metrics = [
    {
      label: "Open threads",
      value: portal.overview.open,
      detail:
        portal.overview.total > 0
          ? `${resolutionRate}% resolved · ${portal.overview.total} total`
          : "No threads yet",
      icon: MessageSquare,
      iconStyle:
        "bg-orange-500/10 text-orange-600 dark:bg-orange-500/15 dark:text-orange-400",
      onClick: () => onNavigate("discussions", { status: "open" }),
    },
    {
      label: "Unresolved support",
      value: portal.overview.openSupport,
      detail:
        portal.overview.escalations > 0
          ? `${portal.overview.escalations} escalated to team`
          : `${portal.overview.resolved} resolved overall`,
      highlight: portal.overview.escalations > 0,
      icon: Headphones,
      iconStyle:
        "bg-amber-500/10 text-amber-600 dark:bg-amber-500/15 dark:text-amber-400",
      onClick: () =>
        onNavigate(
          "discussions",
          portal.overview.escalations > 0
            ? { escalated: true }
            : { category: "support", status: "open" },
        ),
    },
    {
      label: "Community posts",
      value: portal.overview.communityActivity,
      detail:
        portal.overview.hidden > 0 || featuredCount > 0
          ? `${portal.overview.hidden} hidden · ${featuredCount} featured`
          : "Public discussions & Q&A",
      icon: Users,
      iconStyle:
        "bg-blue-500/10 text-blue-600 dark:bg-blue-500/15 dark:text-blue-400",
      onClick: () => onNavigate("moderation"),
    },
    {
      label: "Feature votes",
      value: portal.overview.featureVotes,
      detail: `Across ${portal.overview.categoryCounts?.feature ?? 0} ${
        (portal.overview.categoryCounts?.feature ?? 0) === 1
          ? "request"
          : "requests"
      }`,
      icon: ThumbsUp,
      iconStyle:
        "bg-emerald-500/10 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-400",
      onClick: () => onNavigate("discussions", { category: "feature" }),
    },
  ];

  const allDailyActivity = portal.overview.dailyActivity ?? [];
  const windowSize = Number(activityWindow);
  const visibleDays = allDailyActivity.slice(-windowSize);
  const chartData = visibleDays.map((item) => {
    const parsed = parseISO(item.date);
    return {
      ...item,
      label:
        activityWindow === "7"
          ? format(parsed, "EEE")
          : format(parsed, "MMM d"),
      fullDate: format(parsed, "EEE, MMM d"),
    };
  });
  const totalCreatedInWindow = chartData.reduce(
    (sum, item) => sum + item.created,
    0,
  );
  const totalActiveInWindow = chartData.reduce(
    (sum, item) => sum + item.active,
    0,
  );
  const hasActivityVolume = totalCreatedInWindow > 0 || totalActiveInWindow > 0;
  const barSize =
    activityWindow === "7" ? 26 : activityWindow === "14" ? 14 : 8;

  const categoryCounts = portal.overview.categoryCounts;
  const categoryData = categoryCounts
    ? CATEGORY_ORDER.map((key) => ({
        key,
        name: THREAD_CATEGORY_LABELS[key],
        value: categoryCounts[key] ?? 0,
        color: CATEGORY_CHART_COLORS[key],
      }))
        .filter((item) => item.value > 0)
        .sort((a, b) => b.value - a.value)
    : [];
  const totalCategorized = categoryData.reduce(
    (sum, item) => sum + item.value,
    0,
  );

  const categoryChartConfig: ChartConfig = Object.fromEntries(
    CATEGORY_ORDER.map((key) => [
      key,
      { label: THREAD_CATEGORY_LABELS[key], color: CATEGORY_CHART_COLORS[key] },
    ]),
  );

  const handleCopyPortalUrl = async () => {
    await onCopy(primaryUrl, "Portal URL copied");
    setCopiedUrl(true);
    window.setTimeout(() => setCopiedUrl(false), 1800);
  };

  const domainStatus =
    activeDomains.length > 0
      ? {
          label: activeDomains[0].hostname,
          tone: "text-emerald-600 dark:text-emerald-400",
        }
      : portal.domains.length > 0
        ? {
            label: "Pending verification",
            tone: "text-amber-600 dark:text-amber-400",
          }
        : {
            label: "Not connected",
            tone: "text-muted-foreground",
          };

  const changelogStatus =
    publishedReleases.length > 0
      ? {
          label: `${publishedReleases.length} published`,
          tone: "text-emerald-600 dark:text-emerald-400",
        }
      : draftReleases.length > 0
        ? {
            label: `${draftReleases.length} ${
              draftReleases.length === 1 ? "draft" : "drafts"
            }`,
            tone: "text-muted-foreground",
          }
        : {
            label: "No entries",
            tone: "text-muted-foreground",
          };

  return (
    <div className="mt-5 space-y-5">
      {/* Slim contextual attention strip */}
      {alerts.length > 0 && (
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2 rounded-xl border border-border/60 bg-card px-4 py-2.5 shadow-2xs">
          {alerts.map((alert) => (
            <div
              key={alert.key}
              className="inline-flex items-center gap-2 text-xs text-foreground"
            >
              <CircleAlert
                className={`h-3.5 w-3.5 shrink-0 ${
                  alert.tone === "warning"
                    ? "text-amber-600 dark:text-amber-400"
                    : "text-muted-foreground"
                }`}
                aria-hidden="true"
              />
              <span>{alert.label}</span>
              <button
                type="button"
                onClick={alert.onAction}
                className="cursor-pointer font-medium text-brand hover:underline"
              >
                {alert.action}
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Row 1: 4 Independent Metric Cards */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {metrics.map((metric) => {
          const Icon = metric.icon;
          return (
            <button
              key={metric.label}
              type="button"
              onClick={metric.onClick}
              className="group flex cursor-pointer flex-col items-start rounded-xl border border-border/60 bg-card p-5 text-left shadow-2xs transition-all hover:border-border hover:shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <div className="flex w-full items-center justify-between gap-3">
                <span className="text-xs font-medium text-muted-foreground">
                  {metric.label}
                </span>
                <span
                  className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${metric.iconStyle}`}
                  aria-hidden="true"
                >
                  <Icon className="h-4 w-4" strokeWidth={1.85} />
                </span>
              </div>
              <span className="mt-2.5 text-[28px] font-semibold leading-none tracking-[-0.03em] tabular-nums text-foreground">
                {metric.value.toLocaleString()}
              </span>
              <span
                className={`mt-1.5 text-xs ${
                  metric.highlight
                    ? "font-medium text-amber-700 dark:text-amber-400"
                    : "text-muted-foreground"
                }`}
              >
                {metric.detail}
              </span>
            </button>
          );
        })}
      </div>

      {/* Row 2: 70:30 Responsive Charts Row (Thread Activity + Thread Categories) */}
      <div className="grid gap-5 lg:grid-cols-[minmax(0,7fr)_minmax(280px,3fr)]">
        {/* Left (70%): Thread Activity Bar Chart */}
        <section className="flex flex-col rounded-xl border border-border/60 bg-card p-5 shadow-2xs">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-[15px] font-semibold tracking-[-0.015em] text-foreground">
                Thread activity
              </h2>
              <p className="mt-0.5 text-xs text-muted-foreground">
                New and active threads over the last {activityWindow} days
              </p>
            </div>

            {/* Compact Date-Range Selector */}
            <div
              role="group"
              aria-label="Activity range"
              className="inline-flex items-center rounded-lg border border-border/60 bg-muted/40 p-0.5"
            >
              {(
                [
                  { value: "7", label: "7D" },
                  { value: "14", label: "14D" },
                  { value: "30", label: "30D" },
                ] as const
              ).map((option) => {
                const active = activityWindow === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setActivityWindow(option.value)}
                    className={`cursor-pointer rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                      active
                        ? "bg-card text-foreground shadow-2xs"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Summary Metrics Strip */}
          <div className="mt-4 flex flex-wrap items-baseline gap-x-7 gap-y-2 border-b border-border/50 pb-4">
            <div className="flex items-baseline gap-2">
              <span
                className="h-2 w-2 self-center rounded-full bg-[#e8785a]"
                aria-hidden="true"
              />
              <span className="text-xl font-semibold tracking-tight tabular-nums text-foreground">
                {totalCreatedInWindow.toLocaleString()}
              </span>
              <span className="text-xs text-muted-foreground">New threads</span>
            </div>
            <div className="flex items-baseline gap-2">
              <span
                className="h-2 w-2 self-center rounded-full bg-[#9db5f0]"
                aria-hidden="true"
              />
              <span className="text-xl font-semibold tracking-tight tabular-nums text-foreground">
                {totalActiveInWindow.toLocaleString()}
              </span>
              <span className="text-xs text-muted-foreground">
                Active threads
              </span>
            </div>
          </div>

          {hasActivityVolume ? (
            <ChartContainer
              config={ACTIVITY_CHART_CONFIG}
              className="mt-4 h-[230px] w-full aspect-auto"
            >
              <BarChart
                data={chartData}
                margin={{ top: 8, right: 6, left: -22, bottom: 0 }}
                barGap={activityWindow === "7" ? 6 : 3}
                barCategoryGap={activityWindow === "7" ? "22%" : "18%"}
              >
                <CartesianGrid
                  vertical={false}
                  strokeDasharray="4 4"
                  className="stroke-border/50"
                />
                <XAxis
                  dataKey="label"
                  tickLine={false}
                  axisLine={false}
                  tickMargin={10}
                  minTickGap={activityWindow === "30" ? 20 : 8}
                  fontSize={12}
                />
                <YAxis
                  allowDecimals={false}
                  tickLine={false}
                  axisLine={false}
                  fontSize={12}
                  width={38}
                />
                <ChartTooltip
                  cursor={{ fill: "var(--muted)", opacity: 0.3 }}
                  content={
                    <ChartTooltipContent
                      labelFormatter={(_label, payload) =>
                        payload?.[0]?.payload?.fullDate ?? _label
                      }
                    />
                  }
                />
                <Bar
                  dataKey="created"
                  fill="var(--color-created)"
                  radius={[6, 6, 3, 3]}
                  barSize={barSize}
                />
                <Bar
                  dataKey="active"
                  fill="var(--color-active)"
                  radius={[6, 6, 3, 3]}
                  barSize={barSize}
                />
              </BarChart>
            </ChartContainer>
          ) : (
            <div className="flex flex-1 items-center justify-center">
              <EmptyState
                compact
                icon={Activity}
                title={`No thread activity in the last ${activityWindow} days`}
                text={
                  portal.enabled
                    ? "Share your portal URL with customers. Daily volume will appear here as threads are opened or updated."
                    : "Publish your portal in Branding & Settings so customers can start conversations."
                }
                action={
                  portal.enabled ? (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => void handleCopyPortalUrl()}
                      className="cursor-pointer"
                    >
                      <Copy className="h-3.5 w-3.5" />
                      Copy portal URL
                    </Button>
                  ) : (
                    <Button
                      size="sm"
                      onClick={() => onNavigate("branding")}
                      className="cursor-pointer"
                    >
                      Publish portal
                    </Button>
                  )
                }
              />
            </div>
          )}
        </section>

        {/* Right (30%): Thread Categories Donut Card */}
        <section className="flex flex-col rounded-xl border border-border/60 bg-card p-5 shadow-2xs">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-[15px] font-semibold tracking-[-0.015em] text-foreground">
              Thread categories
            </h2>
            {totalCategorized > 0 && (
              <span className="text-xs tabular-nums text-muted-foreground">
                {totalCategorized.toLocaleString()} total
              </span>
            )}
          </div>

          {totalCategorized > 0 ? (
            <div className="mt-3 flex flex-1 flex-col justify-between gap-3">
              <div className="relative mx-auto flex h-[196px] w-full max-w-[210px] items-center justify-center">
                <ChartContainer
                  config={categoryChartConfig}
                  className="h-[196px] w-[196px] aspect-square"
                >
                  <PieChart>
                    <ChartTooltip content={<ChartTooltipContent hideLabel />} />
                    <Pie
                      data={categoryData}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={60}
                      outerRadius={86}
                      paddingAngle={categoryData.length > 1 ? 2 : 0}
                      stroke="none"
                    >
                      {categoryData.map((entry) => (
                        <Cell key={entry.key} fill={entry.color} />
                      ))}
                    </Pie>
                  </PieChart>
                </ChartContainer>
                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
                  <span className="text-2xl font-semibold tracking-tight tabular-nums text-foreground">
                    {totalCategorized.toLocaleString()}
                  </span>
                  <span className="mt-0.5 text-[11px] text-muted-foreground">
                    Total threads
                  </span>
                </div>
              </div>

              <div className="space-y-1.5">
                {categoryData.map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() =>
                      onNavigate("discussions", { category: item.key })
                    }
                    className="flex w-full cursor-pointer items-center justify-between rounded-md px-2 py-1 text-xs transition-colors hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <span className="inline-flex items-center gap-2 text-muted-foreground">
                      <span
                        className="h-2 w-2 shrink-0 rounded-full"
                        style={{ backgroundColor: item.color }}
                        aria-hidden="true"
                      />
                      {item.name}
                    </span>
                    <span className="font-semibold tabular-nums text-foreground">
                      {item.value.toLocaleString()}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="flex flex-1 items-center justify-center">
              <EmptyState
                compact
                icon={MessageSquare}
                title="No categories yet"
                text="Support, discussions, features, and bugs will break down here once threads arrive."
              />
            </div>
          )}
        </section>
      </div>

      {/* Row 3: Recent Activity + Compact Customer Portal Card */}
      <div className="grid gap-5 lg:grid-cols-2">
        {/* Left: Recent Activity Card */}
        <section className="flex flex-col rounded-xl border border-border/60 bg-card p-5 shadow-2xs">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-[15px] font-semibold tracking-[-0.015em] text-foreground">
              Recent activity
            </h2>
            <button
              type="button"
              onClick={() => onNavigate("discussions")}
              className="inline-flex cursor-pointer items-center gap-1 text-xs font-medium text-brand hover:underline"
            >
              View all
              <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>

          {portal.recentThreads.length > 0 ? (
            <div className="mt-3 divide-y divide-border/50">
              {portal.recentThreads.map((thread) => (
                <button
                  key={thread.id}
                  type="button"
                  onClick={() => onInspectThread(thread)}
                  className="group -mx-2 flex w-[calc(100%+1rem)] cursor-pointer items-center justify-between gap-3 rounded-lg px-2 py-3 text-left transition-colors first:pt-2 last:pb-1 hover:bg-muted/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <ThreadCategoryIcon category={thread.category} size="sm" />
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <p className="truncate text-sm font-medium text-foreground group-hover:text-brand">
                          {thread.title}
                        </p>
                        {thread.humanSupport && (
                          <span className="shrink-0 rounded bg-amber-500/12 px-1.5 py-0.5 text-[10px] font-medium text-amber-700 dark:text-amber-400">
                            Escalated
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 truncate text-xs text-muted-foreground">
                        {THREAD_CATEGORY_LABELS[thread.category]}
                        {" · "}
                        {formatDistanceToNow(new Date(thread.updatedAt), {
                          addSuffix: true,
                        })}
                        {thread.category === "feature" &&
                          typeof thread.votes === "number" &&
                          ` · ${thread.votes} ${
                            thread.votes === 1 ? "vote" : "votes"
                          }`}
                        {typeof thread.replyCount === "number" &&
                          thread.replyCount > 0 &&
                          ` · ${thread.replyCount} ${
                            thread.replyCount === 1 ? "reply" : "replies"
                          }`}
                      </p>
                    </div>
                  </div>

                  <div className="shrink-0">
                    <ThreadStatusText
                      value={
                        thread.category === "feature"
                          ? thread.progress || "under_review"
                          : thread.status
                      }
                    />
                  </div>
                </button>
              ))}
            </div>
          ) : (
            <div className="flex flex-1 items-center justify-center">
              <EmptyState
                compact
                icon={MessageSquare}
                title="No recent threads"
                text={
                  portal.enabled
                    ? "New customer support requests and community discussions will appear here."
                    : "Publish your portal so customers can start support requests and discussions."
                }
              />
            </div>
          )}
        </section>

        {/* Right: Compact Customer Portal Card */}
        <section className="flex flex-col rounded-xl border border-border/60 bg-card p-5 shadow-2xs">
          {/* Card Header */}
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-[15px] font-semibold tracking-[-0.015em] text-foreground">
              Customer portal
            </h2>
            <DropdownMenu.Root>
              <DropdownMenu.Trigger asChild>
                <Button
                  type="button"
                  size="icon-xs"
                  variant="ghost"
                  aria-label="Customer portal actions"
                  className="cursor-pointer text-muted-foreground hover:text-foreground"
                >
                  <MoreHorizontal className="h-4 w-4" />
                </Button>
              </DropdownMenu.Trigger>
              <DropdownMenu.Portal>
                <DropdownMenu.Content
                  align="end"
                  sideOffset={4}
                  className="z-50 min-w-44 rounded-lg border border-border bg-popover p-1 text-popover-foreground shadow-lg outline-none"
                >
                  <DropdownMenu.Item
                    onSelect={() => onNavigate("branding")}
                    className="flex cursor-pointer items-center gap-2 rounded-md px-2.5 py-1.5 text-xs outline-none data-[highlighted]:bg-accent data-[highlighted]:text-accent-foreground"
                  >
                    <Settings className="h-3.5 w-3.5 text-muted-foreground" />
                    Branding &amp; settings
                  </DropdownMenu.Item>
                  <DropdownMenu.Item
                    onSelect={() => onNavigate("domains")}
                    className="flex cursor-pointer items-center gap-2 rounded-md px-2.5 py-1.5 text-xs outline-none data-[highlighted]:bg-accent data-[highlighted]:text-accent-foreground"
                  >
                    <Globe className="h-3.5 w-3.5 text-muted-foreground" />
                    Manage domains
                  </DropdownMenu.Item>
                  <DropdownMenu.Item
                    onSelect={() => void handleCopyPortalUrl()}
                    className="flex cursor-pointer items-center gap-2 rounded-md px-2.5 py-1.5 text-xs outline-none data-[highlighted]:bg-accent data-[highlighted]:text-accent-foreground"
                  >
                    <Copy className="h-3.5 w-3.5 text-muted-foreground" />
                    Copy portal URL
                  </DropdownMenu.Item>
                  <DropdownMenu.Separator className="my-1 h-px bg-border/60" />
                  <DropdownMenu.Item asChild>
                    <Link
                      to="/dashboard/conversations/inbox/open?channel=threads"
                      className="flex cursor-pointer items-center gap-2 rounded-md px-2.5 py-1.5 text-xs outline-none data-[highlighted]:bg-accent data-[highlighted]:text-accent-foreground"
                    >
                      <Inbox className="h-3.5 w-3.5 text-muted-foreground" />
                      Open Threads inbox
                    </Link>
                  </DropdownMenu.Item>
                </DropdownMenu.Content>
              </DropdownMenu.Portal>
            </DropdownMenu.Root>
          </div>

          {/* Horizontal Portal Identity Header */}
          <div className="mt-4 flex items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-orange-500/10 text-brand dark:bg-orange-500/15">
                {portal.logoUrl || portal.organizationLogoUrl ? (
                  <img
                    src={portal.logoUrl || portal.organizationLogoUrl}
                    alt=""
                    className="h-6 w-6 object-contain"
                  />
                ) : (
                  <Globe className="h-5 w-5" aria-hidden="true" />
                )}
              </div>
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-foreground">
                  {portal.title.trim() ||
                    `${portal.name || "Workspace"} Community`}
                </p>
                <p className="truncate text-xs text-muted-foreground">
                  Support &amp; community portal
                </p>
              </div>
            </div>

            <span
              className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-medium ${
                portal.enabled
                  ? "bg-emerald-500/12 text-emerald-700 dark:text-emerald-400"
                  : "bg-muted text-muted-foreground"
              }`}
            >
              {portal.enabled ? "Published" : "Unpublished"}
            </span>
          </div>

          {/* Copyable Portal URL Bar */}
          <div className="mt-3.5 flex items-center justify-between gap-2 rounded-lg bg-muted/50 px-3 py-2">
            <div className="flex min-w-0 items-center gap-2">
              <Globe
                className="h-3.5 w-3.5 shrink-0 text-muted-foreground"
                aria-hidden="true"
              />
              <code className="truncate font-mono text-xs text-muted-foreground">
                {displayUrl || "No portal URL"}
              </code>
            </div>
            <button
              type="button"
              aria-label="Copy portal URL"
              onClick={() => void handleCopyPortalUrl()}
              className="shrink-0 cursor-pointer rounded-md p-1 text-muted-foreground transition-colors hover:bg-card hover:text-foreground"
            >
              {copiedUrl ? (
                <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
            </button>
          </div>

          {/* Organized Settings Rows */}
          <div className="mt-4 space-y-2.5 border-t border-border/50 pt-4 text-xs">
            <div className="flex items-center justify-between gap-3">
              <span className="inline-flex items-center gap-2 text-muted-foreground">
                <ShieldCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                Customer authentication
              </span>
              <span
                className={`font-medium ${
                  portal.emailAvailable
                    ? "text-emerald-600 dark:text-emerald-400"
                    : "text-amber-600 dark:text-amber-400"
                }`}
              >
                {portal.emailAvailable ? "Enabled" : "Not configured"}
              </span>
            </div>

            <button
              type="button"
              onClick={() => onNavigate("branding")}
              className="flex w-full cursor-pointer items-center justify-between gap-3 text-left transition-colors hover:text-foreground"
            >
              <span className="inline-flex items-center gap-2 text-muted-foreground">
                <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                AI-first support
              </span>
              <span
                className={`font-medium ${
                  portal.aiEnabled
                    ? "text-emerald-600 dark:text-emerald-400"
                    : "text-muted-foreground"
                }`}
              >
                {portal.aiEnabled ? "Enabled" : "Disabled"}
              </span>
            </button>

            <button
              type="button"
              onClick={() => onNavigate("domains")}
              className="flex w-full cursor-pointer items-center justify-between gap-3 text-left transition-colors hover:text-foreground"
            >
              <span className="inline-flex items-center gap-2 text-muted-foreground">
                <Globe className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                Custom domain
              </span>
              <span className={`truncate font-medium ${domainStatus.tone}`}>
                {domainStatus.label}
              </span>
            </button>

            <button
              type="button"
              onClick={() => onNavigate("changelog")}
              className="flex w-full cursor-pointer items-center justify-between gap-3 text-left transition-colors hover:text-foreground"
            >
              <span className="inline-flex items-center gap-2 text-muted-foreground">
                <FileText className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                Changelog
              </span>
              <span className={`font-medium ${changelogStatus.tone}`}>
                {changelogStatus.label}
              </span>
            </button>
          </div>

          {/* Footer Management Actions */}
          <div className="mt-4 flex items-center justify-between gap-3 border-t border-border/50 pt-3.5 text-xs">
            <button
              type="button"
              onClick={() => onNavigate("branding")}
              className="inline-flex cursor-pointer items-center gap-1.5 font-medium text-muted-foreground transition-colors hover:text-foreground"
            >
              <Settings className="h-3.5 w-3.5" aria-hidden="true" />
              Manage settings
            </button>

            {portal.enabled && primaryUrl ? (
              <a
                href={primaryUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 font-medium text-brand hover:underline"
              >
                Visit portal
                <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
              </a>
            ) : (
              <button
                type="button"
                onClick={() => onNavigate("branding")}
                className="inline-flex cursor-pointer items-center gap-1 font-medium text-brand hover:underline"
              >
                Publish portal
                <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}

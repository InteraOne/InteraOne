import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router";
import {
  AlertCircle,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  SearchX,
  ShieldCheck,
} from "lucide-react";
import { Alert, AlertDescription } from "@/shared/ui/alert";
import { Loader } from "@/shared/ui/loader";
import {
  useComposioCatalog,
  useComposioConnections,
} from "../hooks/use-composio";
import type { IntegrationConnection } from "../api/composio.api";

type AppEntry = {
  key: string;
  slug: string;
  name: string;
  logo: string;
  categoryLabel: string;
  toolsCount?: number;
  connection?: IntegrationConnection;
};

function appName(slug: string) {
  return slug
    .replace(/[_-]+/g, " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

export function ComposioIntegrations({
  query = "",
  category = "All apps",
  connectedOnly = false,
}: {
  query?: string;
  category?: string;
  connectedOnly?: boolean;
}) {
  const [paginationState, setPaginationState] = useState({ category, page: 1 });
  const page = paginationState.category === category ? paginationState.page : 1;
  const [debouncedQuery, setDebouncedQuery] = useState(query);
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedQuery(query);
      setPaginationState({ category, page: 1 });
    }, 250);
    return () => window.clearTimeout(timer);
  }, [query, category]);

  const catalog = useComposioCatalog({
    page,
    limit: 24,
    search: debouncedQuery,
    category,
  });
  const connections = useComposioConnections();
  const connectionMap = useMemo(
    () =>
      new Map(
        (connections.data || []).map((connection) => [
          connection.toolkitSlug,
          connection,
        ]),
      ),
    [connections.data],
  );

  if ((!connectedOnly && catalog.isLoading) || connections.isLoading) {
    return <Loader />;
  }
  if ((!connectedOnly && catalog.error) || connections.error) {
    return (
      <Alert variant="destructive">
        <AlertCircle className="h-4 w-4" />
        <AlertDescription>
          {(connectedOnly
            ? connections.error
            : catalog.error || connections.error
          )?.message ||
            "The integration catalog could not be loaded. Try again shortly."}
        </AlertDescription>
      </Alert>
    );
  }

  const search = debouncedQuery.trim().toLowerCase();
  const toolkits: AppEntry[] = connectedOnly
    ? (connections.data || [])
        .filter((connection) => connection.status !== "disconnected")
        .filter(
          (connection) =>
            !search ||
            `${connection.toolkitSlug} ${connection.displayLabel || ""}`
              .toLowerCase()
              .includes(search),
        )
        .map((connection) => ({
          key: connection._id,
          slug: connection.toolkitSlug,
          name: appName(connection.toolkitSlug),
          logo: `https://logos.composio.dev/api/${connection.toolkitSlug}`,
          categoryLabel: connection.displayLabel || "Connected account",
          connection,
        }))
    : (catalog.data?.toolkits || []).map((toolkit) => ({
        key: toolkit.slug,
        slug: toolkit.slug,
        name: toolkit.name,
        logo: toolkit.logo || `https://logos.composio.dev/api/${toolkit.slug}`,
        categoryLabel: toolkit.category || "App",
        toolsCount: toolkit.toolsCount,
        connection: connectionMap.get(toolkit.slug),
      }));
  const pagination = catalog.data?.pagination;

  return (
    <div className="space-y-4">
      {!connectedOnly && catalog.data && !catalog.data.available && (
        <Alert className="border-amber-500/20 bg-amber-500/[0.04]">
          <AlertDescription>
            {catalog.data?.enabled
              ? "The app catalog is available, but connections are paused until a server API key is configured."
              : "Agent app connections are currently disabled by your workspace administrator."}
          </AlertDescription>
        </Alert>
      )}
      {toolkits.length > 0 ? (
        <div className="grid grid-cols-1 gap-px overflow-hidden border border-border bg-border sm:grid-cols-2 lg:grid-cols-3">
          {toolkits.map((toolkit) => {
            const connection = toolkit.connection;
            const active = connection?.status === "active";
            return (
              <Link
                key={toolkit.key}
                to={`/dashboard/integrations/composio/${toolkit.slug}`}
                className="group relative flex min-h-36 flex-col bg-card p-4 transition-colors hover:bg-muted/30 focus-visible:z-10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex h-9 w-9 items-center justify-center border border-border bg-background p-1.5">
                    <img
                      src={toolkit.logo}
                      alt=""
                      className="h-6 w-6 object-contain"
                    />
                  </div>
                  {connection && (
                    <span
                      className={`inline-flex items-center gap-1.5 border px-2 py-1 text-[10px] font-semibold ${active ? "border-success/20 bg-success/10 text-success" : "border-warning/20 bg-warning/10 text-warning"}`}
                    >
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${active ? "bg-success" : "bg-warning"}`}
                      />
                      {active ? "Connected" : connection.status}
                    </span>
                  )}
                </div>
                <div className="mt-3 min-w-0">
                  <h3 className="truncate text-sm font-semibold tracking-tight">
                    {toolkit.name}
                  </h3>
                  <p className="mt-0.5 text-[11px] text-muted-foreground">
                    {toolkit.categoryLabel}
                  </p>
                </div>
                <div className="mt-auto flex items-end justify-between gap-3 pt-3">
                  <span className="inline-flex items-center gap-1.5 text-[11px] text-muted-foreground">
                    <ShieldCheck className="h-3.5 w-3.5" />
                    {toolkit.toolsCount === undefined
                      ? "Connected account"
                      : `${toolkit.toolsCount} tools`}
                  </span>
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-foreground opacity-70 transition group-hover:opacity-100">
                    {connection ? "Manage" : "View"}
                    <ArrowUpRight className="h-3 w-3" />
                  </span>
                </div>
              </Link>
            );
          })}
        </div>
      ) : (
        <div className="border border-dashed border-border bg-card px-6 py-14 text-center">
          <SearchX className="mx-auto h-6 w-6 text-muted-foreground" />
          <p className="mt-3 text-sm font-medium">
            {connectedOnly
              ? "No connected apps found"
              : "No integrations found"}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            {connectedOnly
              ? "Connect an app from Marketplace or try another search."
              : "Try another search or choose a different category."}
          </p>
        </div>
      )}
      {!connectedOnly && pagination && pagination.totalPages > 1 && (
        <div className="flex flex-col items-center justify-between gap-3 border-t border-border/60 pt-4 sm:flex-row">
          <p className="text-xs text-muted-foreground">
            Page {pagination.page} of {pagination.totalPages} ·{" "}
            {pagination.total.toLocaleString()} apps
          </p>
          <div className="flex items-center gap-1">
            <button
              type="button"
              disabled={pagination.page <= 1 || catalog.isFetching}
              onClick={() =>
                setPaginationState({ category, page: Math.max(1, page - 1) })
              }
              className="inline-flex h-8 items-center gap-1 border border-border bg-card px-2.5 text-xs font-medium transition hover:bg-muted disabled:opacity-40"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              Previous
            </button>
            <button
              type="button"
              disabled={
                pagination.page >= pagination.totalPages || catalog.isFetching
              }
              onClick={() =>
                setPaginationState({
                  category,
                  page: Math.min(pagination.totalPages, page + 1),
                })
              }
              className="inline-flex h-8 items-center gap-1 border border-border bg-card px-2.5 text-xs font-medium transition hover:bg-muted disabled:opacity-40"
            >
              Next
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

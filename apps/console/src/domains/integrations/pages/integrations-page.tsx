import { useState } from "react";
import { AppWindow, Search, X } from "lucide-react";
import { FilterSelect } from "@/shared/ui/filter-select";
import { ComposioIntegrations } from "../components/composio-integrations";
import {
  useComposioCatalog,
  useComposioConnections,
} from "../hooks/use-composio";

export function IntegrationsPage() {
  const [query, setQuery] = useState("");
  const [view, setView] = useState<"marketplace" | "connected">("marketplace");
  const [category, setCategory] = useState("All apps");
  const catalog = useComposioCatalog({ page: 1, limit: 24 });
  const categories = [
    { value: "All apps", label: "All apps" },
    ...Array.from(
      new Set(
        (catalog.data?.categories ?? []).filter((item) => item !== "All apps"),
      ),
    ).map((item) => ({
      value: item,
      label: item
        .replace(/\bai\b/gi, "AI")
        .replace(/^./, (letter) => letter.toUpperCase()),
    })),
  ];
  const connections = useComposioConnections();
  const connectedCount = (connections.data || []).filter(
    (connection) => connection.status !== "disconnected",
  ).length;

  return (
    <div
      className="mx-auto w-full max-w-7xl"
      data-tour-id="page-integrations-heading"
    >
      <header className="border-b border-border pb-0 pt-1">
        <div className="flex flex-wrap items-start justify-between gap-4 pb-6">
          <div>
            <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.15em] text-muted-foreground">
              Workspace / Integrations
            </p>
            <h1 className="text-[26px] font-semibold leading-tight tracking-[-0.035em] text-foreground">
              Integrations
            </h1>
            <p className="mt-2 text-sm text-muted-foreground">
              Connect apps and choose the tools your agents can use.
            </p>
          </div>
          <div className="inline-flex h-9 items-center gap-2 border border-border bg-card px-3 text-xs text-muted-foreground">
            <AppWindow className="size-4 text-success" aria-hidden="true" />
            <strong className="text-sm font-semibold text-foreground">
              {connectedCount}
            </strong>
            <span>connected</span>
          </div>
        </div>
        <nav className="flex gap-6" aria-label="Integration views">
          {(
            [
              { id: "marketplace", label: "Marketplace" },
              { id: "connected", label: "Connected" },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              aria-current={view === item.id ? "page" : undefined}
              onClick={() => setView(item.id)}
              className={`relative border-b-2 pb-3 text-sm font-medium transition-colors ${view === item.id ? "border-primary text-foreground" : "border-transparent text-muted-foreground hover:text-foreground"}`}
            >
              {item.label}
              {item.id === "connected" && (
                <span className="ml-2 text-xs tabular-nums text-muted-foreground">
                  {connectedCount}
                </span>
              )}
            </button>
          ))}
        </nav>
      </header>

      <section className="mt-6 border border-border bg-card">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border px-5 py-4">
          <div>
            <h2 className="text-[15px] font-semibold text-foreground">
              {view === "marketplace" ? "Explore apps" : "Connected apps"}
            </h2>
            <p className="mt-1 text-xs text-muted-foreground">
              {view === "marketplace"
                ? "Find an app, then manage its connection and agent tools."
                : "Review the apps connected to this workspace."}
            </p>
          </div>
          {view === "marketplace" && catalog.data?.pagination && (
            <span className="text-xs tabular-nums text-muted-foreground">
              {catalog.data.pagination.total.toLocaleString()} apps available
            </span>
          )}
        </div>

        <div
          className={`grid gap-3 border-b border-border px-5 py-4 ${view === "marketplace" ? "sm:grid-cols-[minmax(0,1fr)_220px]" : ""}`}
        >
          <div className="grid min-w-0 gap-1.5">
            <label
              htmlFor="integration-search"
              className="text-xs font-medium text-muted-foreground"
            >
              Search
            </label>
            <span className="relative block">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <input
                id="integration-search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder={
                  view === "marketplace"
                    ? "Search apps, tools, or capabilities"
                    : "Search connected apps"
                }
                className="h-10 w-full border border-border bg-background pl-9 pr-9 text-sm text-foreground outline-none transition-colors placeholder:text-muted-foreground/70 focus-visible:border-primary-emphasis focus-visible:ring-2 focus-visible:ring-primary/15"
              />
              {query && (
                <button
                  type="button"
                  aria-label="Clear search"
                  onClick={() => setQuery("")}
                  className="absolute right-2 top-1/2 grid size-6 -translate-y-1/2 place-items-center text-muted-foreground hover:text-foreground"
                >
                  <X className="size-3.5" />
                </button>
              )}
            </span>
          </div>
          {view === "marketplace" && (
            <div className="grid min-w-0 gap-1.5">
              <span className="text-xs font-medium text-muted-foreground">
                Category
              </span>
              <FilterSelect
                value={category}
                onValueChange={setCategory}
                options={categories}
                ariaLabel="Filter integrations by category"
                className="w-full"
              />
            </div>
          )}
        </div>

        <div className="p-5">
          <ComposioIntegrations
            query={query}
            category={category}
            connectedOnly={view === "connected"}
          />
        </div>
      </section>
    </div>
  );
}

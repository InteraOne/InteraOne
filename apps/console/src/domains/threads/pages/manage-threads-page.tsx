import { useMemo, useRef, useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router";
import { ArrowUpRight, Inbox, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/shared/ui/button";
import { storageApi } from "@/shared/lib/storage.api";
import { useManageThreads, useUpdateManageThreads } from "../hooks";
import { ManageBrandingSettings } from "../components/manage/manage-branding-settings";
import { ManageChangelog } from "../components/manage/manage-changelog";
import { ManageDomains } from "../components/manage/manage-domains";
import {
  ManageOverview,
  type OverviewFilterPreset,
} from "../components/manage/manage-overview";
import { getPrimaryPortalUrl } from "../components/manage/manage-constants";
import {
  NoticeBanner,
  PortalStateText,
  WorkspaceSkeleton,
} from "../components/manage/manage-shared";
import { ManageThreadsTable } from "../components/manage/manage-threads-table";
import {
  ThreadDetailDrawer,
  type ThreadUpdatePatch,
} from "../components/manage/thread-detail-drawer";
import type {
  ManageThreadsSection as Section,
  ThreadDomain,
  Thread,
  ThreadSettings as Settings,
} from "../types/types";

const VALID_SECTIONS: readonly Section[] = [
  "overview",
  "discussions",
  "moderation",
  "featured",
  "changelog",
  "branding",
  "domains",
  "settings",
];

type PrimaryTab = "overview" | "threads" | "changelog" | "branding" | "domains";

const PRIMARY_TABS: Array<{
  id: PrimaryTab;
  targetSection: Section;
  label: string;
}> = [
  { id: "overview", targetSection: "overview", label: "Overview" },
  { id: "threads", targetSection: "discussions", label: "Threads" },
  { id: "changelog", targetSection: "changelog", label: "Changelog" },
  {
    id: "branding",
    targetSection: "branding",
    label: "Branding & Settings",
  },
  { id: "domains", targetSection: "domains", label: "Domains" },
];

function toPrimaryTab(section: Section): PrimaryTab {
  if (
    section === "discussions" ||
    section === "moderation" ||
    section === "featured"
  ) {
    return "threads";
  }
  if (section === "branding" || section === "settings") {
    return "branding";
  }
  return section;
}

function countSettingsChanges(persisted: Settings, current: Settings): number {
  let changes = 0;
  if (persisted.enabled !== current.enabled) changes += 1;
  if (persisted.aiEnabled !== current.aiEnabled) changes += 1;
  if (persisted.title !== current.title) changes += 1;
  if (
    persisted.logoUrl !== current.logoUrl ||
    persisted.logoKey !== current.logoKey
  ) {
    changes += 1;
  }
  if (persisted.accent.toLowerCase() !== current.accent.toLowerCase()) {
    changes += 1;
  }
  return changes;
}

export function ManageThreads() {
  const token = localStorage.getItem("token") || "";
  const [params, setParams] = useSearchParams();
  const requested = params.get("section") as Section | null;
  const active: Section =
    requested && VALID_SECTIONS.includes(requested) ? requested : "overview";
  const activePrimaryTab = toPrimaryTab(active);

  const [page, setPage] = useState(0);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [status, setStatus] = useState("");
  const [visibility, setVisibility] = useState("");
  const [progress, setProgress] = useState("");
  const [escalated, setEscalated] = useState(false);

  const [draft, setDraft] = useState<Settings | null>(null);
  const [verifyingDomainId, setVerifyingDomainId] = useState<string | null>(
    null,
  );
  const [uploading, setUploading] = useState(false);
  const [inspectedSnapshot, setInspectedSnapshot] = useState<Thread | null>(
    null,
  );
  const fileRef = useRef<HTMLInputElement>(null);

  const data = useManageThreads(token, {
    section: active,
    page,
    search,
    category,
    status,
    visibility,
    progress,
    escalated,
  });
  const edit = useUpdateManageThreads(token);
  const portal = data.data;

  const persistedSettings: Settings | undefined = useMemo(
    () =>
      portal
        ? {
            enabled: portal.enabled,
            aiEnabled: portal.aiEnabled,
            title: portal.title,
            logoUrl: portal.logoUrl,
            logoKey: portal.logoKey,
            accent: portal.accent,
          }
        : undefined,
    [portal],
  );

  const settings = draft ?? persistedSettings;
  const changedCount =
    persistedSettings && settings
      ? countSettingsChanges(persistedSettings, settings)
      : 0;

  const inspectedThread = useMemo(() => {
    if (!inspectedSnapshot) return null;
    if (!portal) return inspectedSnapshot;
    return (
      portal.threads.find((t) => t.id === inspectedSnapshot.id) ??
      portal.recentThreads.find((t) => t.id === inspectedSnapshot.id) ??
      inspectedSnapshot
    );
  }, [inspectedSnapshot, portal]);

  const change = (patch: Partial<Settings>) =>
    settings && setDraft({ ...settings, ...patch });

  const navigateSection = (value: Section, preset?: OverviewFilterPreset) => {
    setPage(0);
    setSearch("");
    setCategory(preset?.category ?? "");
    setStatus(preset?.status ?? "");
    setVisibility(preset?.visibility ?? "");
    setProgress(preset?.progress ?? "");
    setEscalated(Boolean(preset?.escalated));
    setParams(value === "overview" ? {} : { section: value });
  };

  const clearThreadFilters = () => {
    setPage(0);
    setSearch("");
    setCategory("");
    setStatus("");
    setVisibility("");
    setProgress("");
    setEscalated(false);
  };

  const handleSaveSettings = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!settings) return;
    edit.mutate(
      { path: "", body: settings },
      {
        onSuccess: () => {
          setDraft(null);
          toast.success("Threads settings saved");
        },
      },
    );
  };

  const handleUpdateThread = (thread: Thread, body: ThreadUpdatePatch) => {
    edit.mutate(
      { path: `/${thread.id}`, body },
      {
        onSuccess: () => {
          toast.success("Thread updated");
          setInspectedSnapshot((current) =>
            current && current.id === thread.id
              ? {
                  ...current,
                  ...(typeof body.public === "boolean"
                    ? {
                        public: body.public,
                        ...(body.public === false ? { featured: false } : {}),
                      }
                    : {}),
                  ...(typeof body.featured === "boolean"
                    ? { featured: body.featured }
                    : {}),
                  ...(body.featuredKind !== undefined
                    ? { featuredKind: body.featuredKind }
                    : {}),
                  ...(body.status !== undefined ? { status: body.status } : {}),
                  ...(body.progress !== undefined
                    ? { progress: body.progress }
                    : {}),
                }
              : current,
          );
        },
      },
    );
  };

  async function copy(value: string, label = "Copied") {
    try {
      await navigator.clipboard.writeText(value);
      toast.success(label);
    } catch {
      toast.error("Could not copy to clipboard");
    }
  }

  async function uploadLogo(file?: File) {
    if (!file) return;
    if (!file.type.match(/^image\/(png|jpeg)$/) || file.size > 2_000_000) {
      toast.error("Choose a PNG or JPEG smaller than 2 MB");
      return;
    }
    setUploading(true);
    try {
      const uploaded = await storageApi.generatePresignedUploadUrl(
        file.name,
        file.type,
        900,
      );
      await storageApi.uploadFileWithPresignedUrl(
        uploaded.data.uploadUrl,
        file,
      );
      change({
        logoKey: uploaded.data.fileKey,
        logoUrl: storageApi.getProxyFileUrl(uploaded.data.fileKey),
      });
      toast.success("Logo uploaded. Save changes to publish it.");
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Logo upload failed",
      );
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  const primaryPortalUrl = portal ? getPrimaryPortalUrl(portal) : "";
  const draftReleasesCount = portal
    ? portal.releases.filter((r) => !r.publishedAt).length
    : 0;
  const pendingDomainsCount = portal
    ? portal.domains.filter(
        (d) => !(d.status === "active" && d.tlsStatus === "active"),
      ).length
    : 0;

  return (
    <div className="w-full pb-32">
      {/* Header matching InteraOne Threads design */}
      <header className="border-b border-border/60 pb-0">
        <div className="flex flex-wrap items-start justify-between gap-4 pb-5">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="text-2xl font-semibold leading-tight tracking-[-0.03em] text-foreground">
                Threads
              </h1>
              {portal && <PortalStateText enabled={portal.enabled} />}
            </div>
            <p className="mt-1 text-sm text-muted-foreground">
              Manage your customer support and community.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              asChild
              className="h-9 rounded-lg border-border/70 bg-card cursor-pointer"
            >
              <Link to="/dashboard/conversations/inbox/open?channel=threads">
                <Inbox className="h-3.5 w-3.5" />
                Open inbox
              </Link>
            </Button>
            {portal?.enabled && primaryPortalUrl && (
              <Button
                size="sm"
                asChild
                className="h-9 rounded-lg bg-brand text-white hover:bg-brand/90 cursor-pointer"
              >
                <a href={primaryPortalUrl} target="_blank" rel="noreferrer">
                  View portal
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </a>
              </Button>
            )}
          </div>
        </div>

        <nav
          aria-label="Threads workspace"
          className="flex gap-6 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {PRIMARY_TABS.map((tab) => {
            const isCurrent = activePrimaryTab === tab.id;
            const badge =
              tab.id === "threads" && portal && portal.overview.escalations > 0
                ? { value: portal.overview.escalations, tone: "alert" as const }
                : tab.id === "changelog" && draftReleasesCount > 0
                  ? { value: draftReleasesCount, tone: "muted" as const }
                  : tab.id === "domains" && pendingDomainsCount > 0
                    ? { value: pendingDomainsCount, tone: "muted" as const }
                    : null;

            return (
              <button
                key={tab.id}
                type="button"
                aria-current={isCurrent ? "page" : undefined}
                onClick={() => navigateSection(tab.targetSection)}
                className={`relative shrink-0 cursor-pointer border-b-2 pb-3 text-sm font-medium transition-colors ${
                  isCurrent
                    ? "border-brand text-brand"
                    : "border-transparent text-muted-foreground hover:text-foreground"
                }`}
              >
                {tab.label}
                {badge && (
                  <span
                    className={`ml-1.5 text-xs tabular-nums ${
                      badge.tone === "alert"
                        ? "text-brand"
                        : "text-muted-foreground"
                    }`}
                  >
                    {badge.value}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </header>

      {(data.error || edit.error) && (
        <NoticeBanner
          className="mt-6"
          tone="destructive"
          title={
            data.error
              ? "Could not load Threads workspace"
              : "Could not save changes"
          }
          description={
            (data.error || edit.error)?.message ||
            "An unexpected error occurred."
          }
          action={
            data.error ? (
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => void data.refetch()}
                className="cursor-pointer"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Retry
              </Button>
            ) : undefined
          }
        />
      )}

      {data.isPending && !portal && <WorkspaceSkeleton />}

      {portal && settings && (
        <main>
          {active === "overview" && (
            <ManageOverview
              portal={portal}
              onNavigate={navigateSection}
              onCopy={copy}
              onInspectThread={(thread) => setInspectedSnapshot(thread)}
            />
          )}

          {(active === "discussions" ||
            active === "moderation" ||
            active === "featured") && (
            <ManageThreadsTable
              mode={active}
              portal={portal}
              page={page}
              search={search}
              category={category}
              status={status}
              visibility={visibility}
              progress={progress}
              escalated={escalated}
              busy={edit.isPending}
              fetching={data.isFetching}
              onModeChange={(next) => navigateSection(next)}
              setPage={setPage}
              setSearch={(value) => {
                setPage(0);
                setSearch(value);
              }}
              setCategory={(value) => {
                setPage(0);
                setCategory(value);
              }}
              setStatus={(value) => {
                setPage(0);
                setStatus(value);
              }}
              setVisibility={(value) => {
                setPage(0);
                setVisibility(value);
              }}
              setProgress={(value) => {
                setPage(0);
                setProgress(value);
              }}
              setEscalated={(value) => {
                setPage(0);
                setEscalated(value);
              }}
              onClearFilters={clearThreadFilters}
              onInspectThread={(thread) => setInspectedSnapshot(thread)}
              onUpdate={handleUpdateThread}
              onReorder={(thread, direction) =>
                edit.mutate(
                  { path: `/${thread.id}/order`, body: { direction } },
                  { onSuccess: () => toast.success("Featured order saved") },
                )
              }
              onPublishAnnouncement={(title, text, done) =>
                edit.mutate(
                  {
                    path: "/announcements",
                    method: "POST",
                    body: { title, text },
                  },
                  {
                    onSuccess: () => {
                      toast.success("Announcement published");
                      done();
                    },
                  },
                )
              }
            />
          )}

          {active === "changelog" && (
            <ManageChangelog
              portal={portal}
              token={token}
              busy={edit.isPending}
              onSave={(path, body, method, done) =>
                edit.mutate(
                  { path, body, method },
                  {
                    onSuccess: () => {
                      toast.success("Changelog saved");
                      done();
                    },
                  },
                )
              }
              onDelete={(id, done) =>
                edit.mutate(
                  { path: `/releases/${id}`, method: "DELETE" },
                  {
                    onSuccess: () => {
                      toast.success("Changelog entry deleted");
                      done();
                    },
                  },
                )
              }
            />
          )}

          {(active === "branding" || active === "settings") && (
            <ManageBrandingSettings
              portal={portal}
              settings={settings}
              changedCount={changedCount}
              busy={edit.isPending}
              uploading={uploading}
              fileRef={fileRef}
              onChange={change}
              onDiscard={() => setDraft(null)}
              onUploadLogo={uploadLogo}
              onSubmit={handleSaveSettings}
            />
          )}

          {active === "domains" && (
            <ManageDomains
              portal={portal}
              busy={edit.isPending}
              verifyingId={verifyingDomainId}
              onCopy={copy}
              onAdd={(hostname, done) =>
                edit.mutate(
                  {
                    path: "/domains",
                    method: "POST",
                    body: { hostname },
                  },
                  {
                    onSuccess: (result) => {
                      const createdId =
                        result &&
                        typeof result === "object" &&
                        "id" in result &&
                        typeof (result as { id?: unknown }).id === "string"
                          ? (result as { id: string }).id
                          : undefined;
                      done(createdId);
                      toast.success(
                        "Domain added. Configure the DNS records to continue.",
                      );
                    },
                  },
                )
              }
              onVerify={(id) => {
                setVerifyingDomainId(id);
                edit.mutate(
                  { path: `/domains/${id}/verify`, method: "POST" },
                  {
                    onSuccess: (result) => {
                      const domain = result as ThreadDomain;
                      if (
                        domain.status === "active" &&
                        domain.tlsStatus === "active"
                      ) {
                        toast.success("Domain verified and HTTPS active");
                      } else if (domain.status === "provisioning") {
                        toast.info(
                          domain.lastError ||
                            "DNS verified. HTTPS is provisioning.",
                        );
                      } else if (domain.status === "verified") {
                        toast.info(
                          domain.lastError ||
                            "DNS verified. HTTPS is not active yet.",
                        );
                      } else {
                        toast.warning(
                          domain.lastError ||
                            "Domain verification is still pending",
                        );
                      }
                    },
                    onSettled: () => setVerifyingDomainId(null),
                  },
                );
              }}
              onRemove={(id, done) =>
                edit.mutate(
                  { path: `/domains/${id}`, method: "DELETE" },
                  {
                    onSuccess: () => {
                      toast.success("Domain removed");
                      done();
                    },
                  },
                )
              }
            />
          )}

          <ThreadDetailDrawer
            thread={inspectedThread}
            portal={portal}
            busy={edit.isPending}
            onClose={() => setInspectedSnapshot(null)}
            onUpdate={handleUpdateThread}
          />
        </main>
      )}
    </div>
  );
}

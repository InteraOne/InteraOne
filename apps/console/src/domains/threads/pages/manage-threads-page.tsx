import { useRef, useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router";
import { ArrowUpRight, Inbox } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/shared/ui/button";
import { storageApi } from "@/shared/lib/storage.api";
import { useManageThreads, useUpdateManageThreads } from "../hooks";
import { ManageBrandingSettings } from "../components/manage/manage-branding-settings";
import { ManageChangelog } from "../components/manage/manage-changelog";
import { ManageDomains } from "../components/manage/manage-domains";
import { ManageOverview } from "../components/manage/manage-overview";
import {
  NoticeBanner,
  PortalStateText,
  WorkspaceSkeleton,
} from "../components/manage/manage-shared";
import { ManageThreadsTable } from "../components/manage/manage-threads-table";
import type {
  ManageThreadsSection as Section,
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
  const [draft, setDraft] = useState<Settings | null>(null);
  const [domainInput, setDomainInput] = useState("");
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const data = useManageThreads(token, {
    section: active,
    page,
    search,
    category,
    status,
    visibility,
  });
  const edit = useUpdateManageThreads(token);
  const portal = data.data;
  const settings: Settings | undefined =
    draft ??
    (portal && {
      enabled: portal.enabled,
      aiEnabled: portal.aiEnabled,
      title: portal.title,
      logoUrl: portal.logoUrl,
      logoKey: portal.logoKey,
      accent: portal.accent,
    });

  const change = (patch: Partial<Settings>) =>
    settings && setDraft({ ...settings, ...patch });

  const navigateSection = (value: Section) => {
    setPage(0);
    setSearch("");
    setCategory("");
    setStatus("");
    setVisibility("");
    setParams(value === "overview" ? {} : { section: value });
  };

  const clearThreadFilters = () => {
    setPage(0);
    setSearch("");
    setCategory("");
    setStatus("");
    setVisibility("");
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

  return (
    <div className="mx-auto w-full max-w-7xl pb-8">
      {/* Header matching IntegrationsPage editorial structure */}
      <header className="border-b border-border pb-0 pt-1">
        <div className="flex flex-wrap items-start justify-between gap-4 pb-6">
          <div className="min-w-0">
            <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.15em] text-muted-foreground">
              Workspace / Threads
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="text-[26px] font-semibold leading-tight tracking-[-0.035em] text-foreground">
                Threads
              </h1>
              {portal && <PortalStateText enabled={portal.enabled} />}
            </div>
            <p className="mt-2 text-sm text-muted-foreground">
              Support conversations, community discussions, and product
              feedback.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" asChild className="cursor-pointer">
              <Link to="/dashboard/conversations/inbox/open?channel=threads">
                <Inbox className="h-4 w-4" />
                Open inbox
              </Link>
            </Button>
            {portal?.enabled && (
              <Button asChild className="cursor-pointer">
                <a href={portal.hostedUrl} target="_blank" rel="noreferrer">
                  View portal
                  <ArrowUpRight className="h-4 w-4" />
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
            return (
              <button
                key={tab.id}
                type="button"
                aria-current={isCurrent ? "page" : undefined}
                onClick={() => navigateSection(tab.targetSection)}
                className={`relative shrink-0 cursor-pointer border-b-2 pb-3 text-sm font-medium transition-colors ${
                  isCurrent
                    ? "border-primary text-foreground"
                    : "border-transparent text-muted-foreground hover:text-foreground"
                }`}
              >
                {tab.label}
                {tab.id === "threads" &&
                  portal &&
                  portal.overview.escalations > 0 && (
                    <span className="ml-1.5 text-xs tabular-nums text-primary-emphasis">
                      ({portal.overview.escalations})
                    </span>
                  )}
              </button>
            );
          })}
        </nav>
      </header>

      {(data.error || edit.error) && (
        <div className="mt-6 border border-destructive/30">
          <NoticeBanner
            tone="destructive"
            title="Could not update Threads"
            description={
              (data.error || edit.error)?.message ||
              "An unexpected error occurred."
            }
          />
        </div>
      )}

      {data.isPending && <WorkspaceSkeleton />}

      {portal && settings && (
        <main>
          {active === "overview" && (
            <ManageOverview
              portal={portal}
              onNavigate={navigateSection}
              onCopy={copy}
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
              busy={edit.isPending}
              onModeChange={navigateSection}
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
              onClearFilters={clearThreadFilters}
              onUpdate={(thread, body) =>
                edit.mutate(
                  { path: `/${thread.id}`, body },
                  { onSuccess: () => toast.success("Thread updated") },
                )
              }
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
            />
          )}

          {(active === "branding" || active === "settings") && (
            <ManageBrandingSettings
              portal={portal}
              settings={settings}
              hasDraft={Boolean(draft)}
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
              value={domainInput}
              setValue={setDomainInput}
              busy={edit.isPending}
              onCopy={copy}
              onAdd={() =>
                edit.mutate(
                  {
                    path: "/domains",
                    method: "POST",
                    body: { hostname: domainInput },
                  },
                  {
                    onSuccess: () => {
                      setDomainInput("");
                      toast.success(
                        "Domain added. Add the DNS records to continue.",
                      );
                    },
                  },
                )
              }
              onVerify={(id) =>
                edit.mutate(
                  { path: `/domains/${id}/verify`, method: "POST" },
                  { onSuccess: () => toast.success("Domain check complete") },
                )
              }
              onRemove={(id) =>
                edit.mutate(
                  { path: `/domains/${id}`, method: "DELETE" },
                  { onSuccess: () => toast.success("Domain removed") },
                )
              }
            />
          )}
        </main>
      )}
    </div>
  );
}

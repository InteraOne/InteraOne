import { useEffect, useState, type FormEvent } from "react";
import { format } from "date-fns";
import { ArrowRight, Bell, Search, X } from "lucide-react";
import { Button } from "@/shared/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/shared/ui/dialog";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/shared/ui/select";
import { Textarea } from "@/shared/ui/textarea";
import { threadsApi } from "../../api/threads.api";
import type { ThreadManagement, ThreadRelease } from "../../types/types";
import { RELEASE_KIND_LABELS } from "./manage-constants";
import { ToggleSwitch } from "./manage-shared";

interface ChangelogEditorDialogProps {
  open: boolean;
  editing: ThreadRelease | null;
  portal: ThreadManagement;
  token: string;
  busy: boolean;
  onOpenChange: (open: boolean) => void;
  onSave: (
    path: string,
    body: {
      title: string;
      description: string;
      kind: ThreadRelease["kind"];
      linkedThreadIds: string[];
      published: boolean;
    },
    method: "POST" | "PATCH",
    done: () => void,
  ) => void;
}

export function ChangelogEditorDialog({
  open,
  editing,
  portal,
  token,
  busy,
  onOpenChange,
  onSave,
}: ChangelogEditorDialogProps) {
  const [title, setTitle] = useState(editing?.title || "");
  const [description, setDescription] = useState(editing?.description || "");
  const [kind, setKind] = useState<ThreadRelease["kind"]>(
    editing?.kind || "release",
  );
  const [links, setLinks] = useState<Array<{ id: string; title: string }>>(
    editing?.linkedThreads || [],
  );
  const [linkQuery, setLinkQuery] = useState("");
  const [choices, setChoices] = useState<Array<{ id: string; title: string }>>(
    [],
  );
  const [loadedQuery, setLoadedQuery] = useState<string | null>(null);
  const [linkError, setLinkError] = useState("");
  const [published, setPublished] = useState(Boolean(editing?.publishedAt));
  const [mobilePane, setMobilePane] = useState<"write" | "preview">("write");

  useEffect(() => {
    if (!open) return;
    let active = true;
    const timer = window.setTimeout(() => {
      void threadsApi
        .findLinkable(token, linkQuery)
        .then((rows) => {
          if (active) {
            setChoices(rows);
            setLinkError("");
            setLoadedQuery(linkQuery);
          }
        })
        .catch(() => {
          if (active) {
            setLinkError("Could not load public feature requests");
            setLoadedQuery(linkQuery);
          }
        });
    }, 220);

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [open, token, linkQuery]);

  const loadingChoices = open && loadedQuery !== linkQuery;

  const availableChoices = choices.filter(
    (thread) => !links.some((item) => item.id === thread.id),
  );

  const previouslyLinkedIds = new Set(
    (editing?.linkedThreads ?? []).map((item) => item.id),
  );
  const willNotifyCount = published
    ? editing?.publishedAt
      ? links.filter((item) => !previouslyLinkedIds.has(item.id)).length
      : links.length
    : 0;

  const previewDate = editing?.publishedAt
    ? format(new Date(editing.publishedAt), "MMM d, yyyy")
    : format(new Date(), "MMM d, yyyy");

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!title.trim() || !description.trim()) return;
    onSave(
      editing ? `/releases/${editing.id}` : "/releases",
      {
        title: title.trim(),
        description: description.trim(),
        kind,
        linkedThreadIds: links.map((thread) => thread.id),
        published,
      },
      editing ? "PATCH" : "POST",
      () => onOpenChange(false),
    );
  };

  const submitLabel = busy
    ? "Saving…"
    : editing
      ? published && !editing.publishedAt
        ? "Save & publish"
        : "Save changes"
      : published
        ? "Publish entry"
        : "Save draft";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[90vh] flex-col gap-0 p-0 sm:max-w-4xl">
        <DialogHeader className="border-b border-border px-6 py-4">
          <div className="flex flex-wrap items-center justify-between gap-3 pr-6">
            <div>
              <DialogTitle className="text-base">
                {editing ? "Edit changelog entry" : "New changelog entry"}
              </DialogTitle>
              <DialogDescription className="mt-0.5 text-xs">
                Draft release notes, link shipped feature requests, and preview
                how it renders on your customer portal.
              </DialogDescription>
            </div>

            <div
              role="tablist"
              aria-label="Editor view"
              className="inline-flex rounded border border-border bg-muted/40 p-0.5 lg:hidden"
            >
              {(["write", "preview"] as const).map((pane) => (
                <button
                  key={pane}
                  type="button"
                  role="tab"
                  aria-selected={mobilePane === pane}
                  onClick={() => setMobilePane(pane)}
                  className={`cursor-pointer rounded-xs px-2.5 py-1 text-xs font-medium capitalize ${
                    mobilePane === pane
                      ? "bg-card text-foreground shadow-2xs"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {pane}
                </button>
              ))}
            </div>
          </div>
        </DialogHeader>

        <form
          onSubmit={handleSubmit}
          className="flex min-h-0 flex-1 flex-col overflow-hidden"
        >
          <div className="grid min-h-0 flex-1 divide-border overflow-y-auto lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] lg:divide-x lg:overflow-hidden">
            {/* Write Pane */}
            <div
              className={`space-y-4 px-6 py-5 lg:overflow-y-auto ${
                mobilePane === "preview" ? "hidden lg:block" : "block"
              }`}
            >
              <div className="grid gap-3.5 sm:grid-cols-[minmax(0,1fr)_160px]">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <Label htmlFor="changelog-title" className="text-xs">
                      Title
                    </Label>
                    <span className="text-[11px] tabular-nums text-muted-foreground">
                      {title.length}/180
                    </span>
                  </div>
                  <Input
                    id="changelog-title"
                    value={title}
                    maxLength={180}
                    placeholder="e.g. Custom domains for Threads"
                    onChange={(event) => setTitle(event.target.value)}
                    required
                    className="h-9 bg-background text-sm shadow-none"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs">Category</Label>
                  <Select
                    value={kind}
                    onValueChange={(value) =>
                      setKind(value as ThreadRelease["kind"])
                    }
                  >
                    <SelectTrigger className="h-9 bg-background text-xs shadow-none">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="release">Release</SelectItem>
                      <SelectItem value="improvement">Improvement</SelectItem>
                      <SelectItem value="fix">Bug fix</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label htmlFor="changelog-description" className="text-xs">
                    Description
                  </Label>
                  <span className="text-[11px] tabular-nums text-muted-foreground">
                    {description.length.toLocaleString()}/12,000
                  </span>
                </div>
                <Textarea
                  id="changelog-description"
                  value={description}
                  maxLength={12000}
                  placeholder="Summarize what shipped, why it matters, and any steps for customers…"
                  onChange={(event) => setDescription(event.target.value)}
                  className="min-h-36 bg-background text-sm leading-relaxed shadow-none"
                  required
                />
              </div>

              {/* Linked Feature Requests */}
              <div className="space-y-2.5 border-t border-border pt-4">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <Label
                      htmlFor="changelog-link-search"
                      className="text-xs font-medium"
                    >
                      Linked feature requests
                    </Label>
                    <p className="text-[11px] text-muted-foreground">
                      Link public feature requests addressed by this release.
                    </p>
                  </div>
                  <span className="text-xs tabular-nums text-muted-foreground">
                    {links.length}/20
                  </span>
                </div>

                {links.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {links.map((thread) => (
                      <button
                        key={thread.id}
                        type="button"
                        onClick={() =>
                          setLinks((current) =>
                            current.filter((item) => item.id !== thread.id),
                          )
                        }
                        className="inline-flex cursor-pointer items-center gap-1.5 border border-border bg-muted/60 px-2 py-1 text-xs font-medium text-foreground transition-colors hover:bg-muted"
                      >
                        <span className="max-w-[210px] truncate">
                          {thread.title}
                        </span>
                        <X className="h-3 w-3 shrink-0 text-muted-foreground" />
                      </button>
                    ))}
                  </div>
                )}

                <div className="relative">
                  <Search
                    className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground"
                    aria-hidden="true"
                  />
                  <Input
                    id="changelog-link-search"
                    placeholder="Search public feature requests…"
                    value={linkQuery}
                    onChange={(event) => setLinkQuery(event.target.value)}
                    className="h-8.5 bg-background pl-8.5 text-xs shadow-none"
                  />
                </div>

                <div className="max-h-36 overflow-y-auto border border-border bg-muted/15 p-1.5">
                  {loadingChoices && !choices.length ? (
                    <p className="px-2 py-2 text-xs text-muted-foreground">
                      Searching feature requests…
                    </p>
                  ) : linkError ? (
                    <p
                      role="alert"
                      className="px-2 py-1.5 text-xs text-destructive"
                    >
                      {linkError}
                    </p>
                  ) : availableChoices.length > 0 ? (
                    <div className="space-y-0.5">
                      {availableChoices.map((thread) => (
                        <label
                          key={thread.id}
                          className="flex cursor-pointer items-center gap-2.5 px-2 py-1.5 text-xs hover:bg-card"
                        >
                          <input
                            type="checkbox"
                            className="crm-checkbox"
                            checked={false}
                            disabled={links.length >= 20}
                            onChange={(event) =>
                              setLinks((current) =>
                                event.target.checked
                                  ? [...current, thread]
                                  : current.filter(
                                      (item) => item.id !== thread.id,
                                    ),
                              )
                            }
                          />
                          <span className="truncate text-foreground">
                            {thread.title}
                          </span>
                        </label>
                      ))}
                    </div>
                  ) : (
                    <p className="px-2 py-2 text-xs text-muted-foreground">
                      No matching public feature requests.
                    </p>
                  )}
                </div>
              </div>
            </div>

            {/* Publishing Preview Pane */}
            <div
              className={`flex flex-col bg-muted/15 lg:overflow-y-auto ${
                mobilePane === "write" ? "hidden lg:flex" : "flex"
              }`}
            >
              <div className="flex items-center justify-between border-b border-border px-5 py-3">
                <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
                  Publishing preview
                </span>
                <span
                  className={`inline-flex items-center gap-1.5 text-xs font-medium ${
                    published
                      ? "text-emerald-700 dark:text-emerald-300"
                      : "text-muted-foreground"
                  }`}
                >
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      published ? "bg-emerald-500" : "bg-muted-foreground/60"
                    }`}
                  />
                  {published ? "Will be live on portal" : "Saved as draft"}
                </span>
              </div>

              <div className="flex-1 p-5">
                <div className="border border-border bg-card p-5">
                  <div className="flex items-center gap-2 border-b border-border/70 pb-3">
                    {portal.logoUrl || portal.organizationLogoUrl ? (
                      <img
                        src={portal.logoUrl || portal.organizationLogoUrl}
                        alt=""
                        className="h-5 w-5 shrink-0 object-contain"
                      />
                    ) : (
                      <span
                        className="flex h-5 w-5 shrink-0 items-center justify-center text-[10px] font-bold text-white"
                        style={{ backgroundColor: portal.accent }}
                      >
                        {(portal.name || "T")[0].toUpperCase()}
                      </span>
                    )}
                    <span className="truncate text-xs font-semibold text-foreground">
                      {portal.name || "Threads"}
                    </span>
                    <span className="text-xs text-muted-foreground">
                      / Changelog
                    </span>
                  </div>

                  <article className="pt-4">
                    <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
                      <span
                        className="font-semibold uppercase tracking-wider"
                        style={{ color: portal.accent }}
                      >
                        {RELEASE_KIND_LABELS[kind]}
                      </span>
                      <span>·</span>
                      <time>{previewDate}</time>
                    </div>

                    <h3 className="mt-2 text-base font-semibold leading-snug text-foreground">
                      {title.trim() || "Untitled changelog entry"}
                    </h3>

                    <p className="mt-2 whitespace-pre-wrap break-words text-xs leading-relaxed text-muted-foreground">
                      {description.trim() ||
                        "Write your release notes to preview how customers will read this update on your portal."}
                    </p>

                    {links.length > 0 && (
                      <div className="mt-4 space-y-1.5 border-t border-border/60 pt-3">
                        <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                          Related feature requests
                        </p>
                        <div className="flex flex-wrap gap-x-3 gap-y-1">
                          {links.map((thread) => (
                            <span
                              key={thread.id}
                              className="inline-flex items-center gap-1 text-xs font-medium"
                              style={{ color: portal.accent }}
                            >
                              <span className="max-w-[200px] truncate">
                                {thread.title}
                              </span>
                              <ArrowRight
                                className="h-3 w-3 shrink-0"
                                aria-hidden="true"
                              />
                            </span>
                          ))}
                        </div>
                      </div>
                    )}
                  </article>
                </div>

                {willNotifyCount > 0 && (
                  <div className="mt-4 flex items-start gap-2 border border-border bg-card px-3.5 py-2.5 text-xs text-muted-foreground">
                    <Bell
                      className="mt-0.5 h-3.5 w-3.5 shrink-0 text-foreground"
                      aria-hidden="true"
                    />
                    <span>
                      Publishing will notify followers of{" "}
                      <strong className="font-medium text-foreground">
                        {willNotifyCount}
                      </strong>{" "}
                      linked feature{" "}
                      {willNotifyCount === 1 ? "request" : "requests"}.
                    </span>
                  </div>
                )}
              </div>
            </div>
          </div>

          <DialogFooter className="flex flex-col-reverse gap-3 border-t border-border bg-muted/20 px-6 py-3.5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-2.5">
              <ToggleSwitch
                checked={published}
                onChange={setPublished}
                label="Publish to customer portal"
              />
              <div>
                <p className="text-xs font-medium text-foreground">
                  Publish to customer portal
                </p>
                <p className="text-[11px] text-muted-foreground">
                  {published
                    ? "Visible on your public changelog"
                    : "Visible only to workspace admins"}
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => onOpenChange(false)}
                className="cursor-pointer"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                size="sm"
                disabled={busy || !title.trim() || !description.trim()}
                className="cursor-pointer"
              >
                {submitLabel}
              </Button>
            </div>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

import { useEffect, useState, type FormEvent } from "react";
import { Pencil, Plus, ScrollText, Search, X } from "lucide-react";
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
import { EmptyState } from "./manage-shared";

interface ManageChangelogProps {
  portal: ThreadManagement;
  token: string;
  busy: boolean;
  onSave: (
    path: string,
    body: unknown,
    method: "POST" | "PATCH",
    done: () => void,
  ) => void;
}

const KIND_LABELS: Record<ThreadRelease["kind"], string> = {
  release: "Release",
  improvement: "Improvement",
  fix: "Bug fix",
};

export function ManageChangelog({
  portal,
  token,
  busy,
  onSave,
}: ManageChangelogProps) {
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<ThreadRelease | null>(null);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [kind, setKind] = useState<ThreadRelease["kind"]>("release");
  const [links, setLinks] = useState<Array<{ id: string; title: string }>>([]);
  const [linkQuery, setLinkQuery] = useState("");
  const [choices, setChoices] = useState<Array<{ id: string; title: string }>>(
    [],
  );
  const [linkError, setLinkError] = useState("");
  const [published, setPublished] = useState(false);

  useEffect(() => {
    if (!dialogOpen) return;
    let active = true;
    const timer = window.setTimeout(() => {
      void threadsApi
        .findLinkable(token, linkQuery)
        .then((rows) => {
          if (active) {
            setChoices(rows);
            setLinkError("");
          }
        })
        .catch(() => {
          if (active) setLinkError("Could not load feature requests");
        });
    }, 250);

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [dialogOpen, token, linkQuery]);

  const openEditor = (release: ThreadRelease | null) => {
    setEditing(release);
    setTitle(release?.title || "");
    setDescription(release?.description || "");
    setKind(release?.kind || "release");
    setLinks(release?.linkedThreads || []);
    setPublished(Boolean(release?.publishedAt));
    setLinkQuery("");
    setDialogOpen(true);
  };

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
      () => {
        setDialogOpen(false);
        setEditing(null);
      },
    );
  };

  const availableChoices = choices.filter(
    (thread) => !links.some((item) => item.id === thread.id),
  );

  return (
    <section className="mt-6 border border-border bg-card">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border px-5 py-4">
        <div>
          <h2 className="text-[15px] font-semibold text-foreground">
            Changelog
          </h2>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Publish releases, improvements, and fixes. Linked feature followers
            are notified on first publish.
          </p>
        </div>

        <Button
          size="sm"
          onClick={() => openEditor(null)}
          className="cursor-pointer"
        >
          <Plus className="h-3.5 w-3.5" />
          New entry
        </Button>
      </div>

      {portal.releases.length > 0 ? (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] border-collapse text-left">
            <thead>
              <tr className="border-b border-border bg-muted/25 text-xs font-medium text-muted-foreground">
                <th className="px-5 py-2.5 font-medium">Entry</th>
                <th className="px-3 py-2.5 font-medium">Category</th>
                <th className="px-3 py-2.5 font-medium">Status</th>
                <th className="px-3 py-2.5 font-medium">Linked features</th>
                <th className="px-5 py-2.5 text-right font-medium">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/70 text-sm">
              {portal.releases.map((release) => (
                <tr
                  key={release.id}
                  className="transition-colors hover:bg-muted/20"
                >
                  <td className="max-w-lg px-5 py-3.5">
                    <p className="truncate font-medium text-foreground">
                      {release.title}
                    </p>
                    <p className="mt-0.5 line-clamp-1 text-xs text-muted-foreground">
                      {release.description}
                    </p>
                  </td>
                  <td className="whitespace-nowrap px-3 py-3.5 text-xs text-muted-foreground">
                    {KIND_LABELS[release.kind]}
                  </td>
                  <td className="whitespace-nowrap px-3 py-3.5">
                    <span
                      className={`inline-flex items-center gap-1.5 text-xs font-medium ${
                        release.publishedAt
                          ? "text-emerald-700 dark:text-emerald-300"
                          : "text-muted-foreground"
                      }`}
                    >
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${
                          release.publishedAt
                            ? "bg-emerald-500"
                            : "bg-muted-foreground/60"
                        }`}
                      />
                      {release.publishedAt ? "Published" : "Draft"}
                    </span>
                  </td>
                  <td className="whitespace-nowrap px-3 py-3.5 text-xs text-muted-foreground">
                    {release.linkedThreads.length > 0
                      ? `${release.linkedThreads.length} linked`
                      : "—"}
                  </td>
                  <td className="whitespace-nowrap px-5 py-3.5 text-right">
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => openEditor(release)}
                      className="cursor-pointer"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      Edit
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <EmptyState
          icon={ScrollText}
          title="No changelog entries yet"
          text="Create your first release note to keep customers informed."
        />
      )}

      {/* Create / Edit Changelog Entry Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="gap-0 p-0 sm:max-w-2xl">
          <DialogHeader className="border-b border-border/60 px-6 py-4">
            <DialogTitle>
              {editing ? "Edit changelog entry" : "New changelog entry"}
            </DialogTitle>
            <DialogDescription>
              Share product releases, improvements, and bug fixes on your
              portal.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSubmit}>
            <div className="space-y-4 px-6 py-5">
              <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_180px]">
                <div className="space-y-1.5">
                  <Label htmlFor="changelog-title">Title</Label>
                  <Input
                    id="changelog-title"
                    value={title}
                    maxLength={180}
                    placeholder="e.g. Custom domains for Threads"
                    onChange={(event) => setTitle(event.target.value)}
                    required
                    className="h-9 bg-background shadow-none"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label>Category</Label>
                  <Select
                    value={kind}
                    onValueChange={(value) =>
                      setKind(value as ThreadRelease["kind"])
                    }
                  >
                    <SelectTrigger className="h-9 bg-background shadow-none">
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
                <Label htmlFor="changelog-description">Description</Label>
                <Textarea
                  id="changelog-description"
                  value={description}
                  maxLength={12000}
                  placeholder="Describe what changed for your customers…"
                  onChange={(event) => setDescription(event.target.value)}
                  className="min-h-28 bg-background shadow-none"
                  required
                />
              </div>

              <div className="space-y-2 border-t border-border/60 pt-4">
                <div className="flex items-center justify-between gap-2">
                  <Label htmlFor="changelog-link-search">
                    Linked feature requests
                  </Label>
                  {links.length > 0 && (
                    <span className="text-xs text-muted-foreground">
                      {links.length} linked
                    </span>
                  )}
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
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded bg-muted px-2 py-1 text-xs font-medium text-foreground hover:bg-muted/80"
                      >
                        <span className="max-w-[220px] truncate">
                          {thread.title}
                        </span>
                        <X className="h-3 w-3 shrink-0 text-muted-foreground" />
                      </button>
                    ))}
                  </div>
                )}

                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    id="changelog-link-search"
                    placeholder="Search public feature requests…"
                    value={linkQuery}
                    onChange={(event) => setLinkQuery(event.target.value)}
                    className="h-9 bg-background pl-9 shadow-none"
                  />
                </div>

                <div className="max-h-36 space-y-1 overflow-y-auto rounded-md border border-border/70 bg-muted/20 p-2">
                  {availableChoices.map((thread) => (
                    <label
                      key={thread.id}
                      className="flex cursor-pointer items-center gap-2.5 rounded px-2 py-1.5 text-sm hover:bg-card"
                    >
                      <input
                        type="checkbox"
                        className="crm-checkbox"
                        checked={false}
                        onChange={(event) =>
                          setLinks((current) =>
                            event.target.checked
                              ? [...current, thread]
                              : current.filter((item) => item.id !== thread.id),
                          )
                        }
                      />
                      <span className="truncate">{thread.title}</span>
                    </label>
                  ))}
                  {linkError && (
                    <p
                      role="alert"
                      className="px-2 py-1 text-xs text-destructive"
                    >
                      {linkError}
                    </p>
                  )}
                  {!availableChoices.length && !linkError && (
                    <p className="px-2 py-2 text-xs text-muted-foreground">
                      No matching public feature requests.
                    </p>
                  )}
                </div>
              </div>
            </div>

            <DialogFooter className="flex flex-col-reverse gap-3 border-t border-border/60 bg-muted/20 px-6 py-3.5 sm:flex-row sm:items-center sm:justify-between">
              <label className="flex cursor-pointer items-center gap-2.5 text-sm font-medium">
                <input
                  type="checkbox"
                  className="crm-checkbox"
                  checked={published}
                  onChange={(event) => setPublished(event.target.checked)}
                />
                <span>Publish to customer portal</span>
              </label>

              <div className="flex items-center justify-end gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setDialogOpen(false)}
                  className="cursor-pointer"
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={busy || !title.trim() || !description.trim()}
                  className="cursor-pointer"
                >
                  {editing ? "Save entry" : "Create entry"}
                </Button>
              </div>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </section>
  );
}

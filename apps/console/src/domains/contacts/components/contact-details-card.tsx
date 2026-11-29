import { useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  BadgeCheck,
  Building2,
  MessageSquare,
  NotebookPen,
  Phone,
  Pencil,
  Sparkles,
  Tags,
  Trash2,
  Loader2,
  CalendarClock,
  UserRound,
  Cable,
} from "lucide-react";
import { toast } from "sonner";
import { ChannelIcon, EmailIcon } from "@/shared/ui/channel-icon";
import { Input } from "@/shared/ui/input";
import { Button } from "@/shared/ui/button";
import { Textarea } from "@/shared/ui/textarea";
import { Badge } from "@/shared/ui/badge";
import { contactsApi } from "../api/contacts.api";
import type { Contact, ContactNote } from "../types/types";
import { useNavigate } from "react-router";
import { ContactDialog } from "./contact-form";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/shared/ui/dialog";

interface ContactDetailsCardProps {
  contact: Contact;
  onResolveConflictsClick?: () => void;
  conversationId?: string;
  onGenerateNote?: () => Promise<string | undefined>;
  isGeneratingNote?: boolean;
  canGenerateNote?: boolean;
  showEditAction?: boolean;
}

export function ContactDetailsCard({
  contact,
  onResolveConflictsClick,
  conversationId,
  onGenerateNote,
  isGeneratingNote = false,
  canGenerateNote = true,
  showEditAction = true,
}: ContactDetailsCardProps) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [newTag, setNewTag] = useState("");
  const [noteDraft, setNoteDraft] = useState("");
  const noteComposerRef = useRef<HTMLTextAreaElement>(null);
  const [isConversationsDialogOpen, setIsConversationsDialogOpen] =
    useState(false);
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [noteToDelete, setNoteToDelete] = useState<ContactNote | null>(null);
  const [isSavingNote, setIsSavingNote] = useState(false);
  const [isDeletingNote, setIsDeletingNote] = useState(false);

  const handleAddTag = async () => {
    if (!newTag.trim()) return;
    const tag = newTag.trim();
    try {
      await contactsApi.addTag(contact.id, tag);
      setNewTag("");
      await queryClient.invalidateQueries({
        queryKey: ["contacts"],
      });
      toast.success("Tag added");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to add tag");
    }
  };

  const handleRemoveTag = async (tag: string) => {
    try {
      await contactsApi.removeTag(contact.id, tag);
      await queryClient.invalidateQueries({
        queryKey: ["contacts"],
      });
      toast.success("Tag removed");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to remove tag");
    }
  };

  const handleAddNote = async () => {
    if (!noteDraft.trim()) return;
    const content = noteDraft.trim();
    try {
      await contactsApi.addNote(contact.id, content);
      setNoteDraft("");
      await queryClient.invalidateQueries({
        queryKey: ["contacts"],
      });
      toast.success("Note added");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to add note");
    }
  };

  const startEditingNote = (note: ContactNote) => {
    setEditingNoteId(note.id);
    setNoteDraft(note.content);
    requestAnimationFrame(() => {
      noteComposerRef.current?.focus();
      noteComposerRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "center",
      });
    });
  };

  const cancelEditingNote = () => {
    setEditingNoteId(null);
    setNoteDraft("");
  };

  const handleUpdateNote = async () => {
    if (!editingNoteId || !noteDraft.trim()) return;
    setIsSavingNote(true);
    try {
      await contactsApi.updateNote(contact.id, editingNoteId, noteDraft.trim());
      await queryClient.invalidateQueries({
        queryKey: ["contacts"],
      });
      cancelEditingNote();
      toast.success("Note updated");
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Failed to update note");
    } finally {
      setIsSavingNote(false);
    }
  };

  const handleDeleteNote = async () => {
    if (!noteToDelete) return;
    setIsDeletingNote(true);
    try {
      await contactsApi.deleteNote(contact.id, noteToDelete.id);
      await queryClient.invalidateQueries({
        queryKey: ["contacts"],
      });
      if (editingNoteId === noteToDelete.id) cancelEditingNote();
      setNoteToDelete(null);
      toast.success("Note deleted");
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Failed to delete note");
    } finally {
      setIsDeletingNote(false);
    }
  };

  const handleGenerateNote = async () => {
    if (!onGenerateNote) return;
    const generatedNote = await onGenerateNote();
    if (generatedNote?.trim()) {
      setNoteDraft(generatedNote);
    }
  };

  const formatRelative = (iso?: string) => {
    if (!iso) return "";
    const diff = Date.now() - new Date(iso).getTime();
    const mins = Math.floor(diff / 60000);
    if (mins < 1) return "Just now";
    if (mins < 60) return `${mins}m ago`;
    const hrs = Math.floor(mins / 60);
    if (hrs < 24) return `${hrs}h ago`;
    return `${Math.floor(hrs / 24)}d ago`;
  };

  const getChannelIcon = (channel: string) => {
    return <ChannelIcon channel={channel} className="h-3 w-3 shrink-0" />;
  };

  const getChannelBadge = (channel: string) => {
    const label = channel?.toLowerCase() === "widget" ? "web" : channel;
    return (
      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-xs bg-[#F1EFEC] text-[10px] font-medium text-[#1C1917] capitalize leading-none shrink-0 [&_svg]:text-[#6B6661]">
        {getChannelIcon(channel)}
        <span>{label}</span>
      </span>
    );
  };

  const initials = contact.name
    .split(" ")
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
  const displayPhone =
    contact.phone && contact.phone !== "Not provided" ? contact.phone : "";
  const displayCompany = contact.company || "Independent";

  return (
    <>
      <div className="space-y-5">
        <section className="space-y-3">
          <div className="flex items-start gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-primary text-sm font-semibold text-primary-foreground">
              {initials || "?"}
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <h2 className="truncate text-base font-semibold text-foreground">
                    {contact.name}
                  </h2>
                  <p className="truncate text-xs text-muted-foreground">
                    {contact.email || displayPhone || "No contact info"}
                  </p>
                </div>
                {showEditAction && (
                  <ContactDialog
                    mode="update"
                    contactId={contact.id}
                    conversationId={conversationId}
                    contact={{
                      name: contact.name,
                      email: contact.email || "",
                      phone: displayPhone,
                      company: contact.company || "",
                      accountId: contact.account?.id || null,
                      tags: contact.tags,
                      lifecycleStage: contact.lifecycleStage,
                      leadStatus: contact.leadStatus,
                      ownerId: contact.owner?.id || null,
                      acquisitionSource: contact.acquisitionSource,
                      preferredChannel: contact.preferredChannel,
                      nextFollowUpAt: contact.nextFollowUpAt,
                      customFields: contact.customFields,
                    }}
                    triggerType="icon"
                  />
                )}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 text-xs">
            <div className="rounded-md border border-border bg-background p-2.5">
              <span className="text-muted-foreground">Lifecycle</span>
              <p className="mt-1 font-semibold capitalize">
                {contact.lifecycleStage}
              </p>
            </div>
            <div className="rounded-md border border-border bg-background p-2.5">
              <span className="text-muted-foreground">Lead status</span>
              <p className="mt-1 font-semibold capitalize">
                {contact.leadStatus.replace("_", " ")}
              </p>
            </div>
            <div className="rounded-md border border-border bg-background p-2.5">
              <span className="flex items-center gap-1 text-muted-foreground">
                <UserRound className="h-3 w-3" /> Owner
              </span>
              <p className="mt-1 truncate font-semibold">
                {contact.owner?.name || "Unassigned"}
              </p>
            </div>
            <div className="rounded-md border border-border bg-background p-2.5">
              <span className="flex items-center gap-1 text-muted-foreground">
                <CalendarClock className="h-3 w-3" /> Next follow-up
              </span>
              <p className="mt-1 font-semibold">
                {contact.nextFollowUpAt
                  ? new Date(contact.nextFollowUpAt).toLocaleString(undefined, {
                      month: "short",
                      day: "numeric",
                      hour: "numeric",
                      minute: "2-digit",
                    })
                  : "Not scheduled"}
              </p>
            </div>
          </div>

          <div className="space-y-2 rounded-md bg-muted/30 p-3 text-xs text-muted-foreground">
            {contact.email && (
              <div className="flex items-center gap-2">
                <EmailIcon className="h-3.5 w-3.5 shrink-0" />
                <span className="min-w-0 truncate">{contact.email}</span>
              </div>
            )}
            {displayPhone && (
              <div className="flex items-center gap-2">
                <Phone className="h-3.5 w-3.5 shrink-0" />
                <span className="min-w-0 truncate">{displayPhone}</span>
              </div>
            )}
            <div className="flex items-center gap-2">
              <Building2 className="h-3.5 w-3.5 shrink-0" />
              {contact.account ? (
                <button
                  type="button"
                  onClick={() =>
                    navigate(`/dashboard/crm/organizations/${contact.account!.id}`)
                  }
                  className="min-w-0 cursor-pointer truncate text-primary-emphasis hover:underline"
                >
                  {displayCompany}
                </button>
              ) : (
                <span className="min-w-0 truncate">{displayCompany}</span>
              )}
            </div>
            <div className="flex items-start gap-2">
              <Cable className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <div className="min-w-0">
                <span className="block truncate">
                  {contact.integrationSources[0]?.providerLabel ||
                    contact.acquisitionSource.replaceAll("_", " ")}
                </span>
                {contact.integrationSources[0] && (
                  <span className="block truncate text-[11px] text-muted-foreground/80">
                    Form: {contact.integrationSources[0].formName}
                  </span>
                )}
              </div>
            </div>
          </div>

          {contact.conflicts &&
            contact.conflicts.length > 0 &&
            onResolveConflictsClick && (
              <div className="flex items-center justify-between gap-2 rounded-md border border-amber-200 bg-amber-50 p-2.5 dark:border-amber-900 dark:bg-amber-950/20">
                <div className="flex items-center gap-2 text-xs font-semibold text-amber-800 dark:text-amber-300">
                  <AlertTriangle className="h-4 w-4 text-amber-600 dark:text-amber-500" />
                  <span>{contact.conflicts.length} pending conflicts</span>
                </div>
                <Button
                  size="xs"
                  variant="outline"
                  onClick={onResolveConflictsClick}
                  className="h-7 cursor-pointer border-amber-300 px-2 text-[11px] hover:bg-amber-100/50"
                >
                  Resolve
                </Button>
              </div>
            )}
        </section>

        <section className="border-t border-border pt-4">
          <div className="mb-2 flex items-center justify-between">
            <h3 className="flex items-center gap-2 text-sm font-semibold">
              <Tags className="h-4 w-4 text-muted-foreground" />
              Tags
            </h3>
            <span className="text-xs text-muted-foreground">
              {contact.tags.length}
            </span>
          </div>
          <div className="mb-3 flex flex-wrap gap-1.5">
            {contact.tags.map((tag) => (
              <button
                key={tag}
                onClick={() => handleRemoveTag(tag)}
                className="rounded-full border border-border bg-background px-2.5 py-1 text-xs text-muted-foreground transition-colors hover:bg-muted hover:text-foreground cursor-pointer"
              >
                {tag}
              </button>
            ))}
            {contact.tags.length === 0 && (
              <span className="text-xs text-muted-foreground">
                No tags yet.
              </span>
            )}
          </div>
          <div className="flex gap-2">
            <Input
              placeholder="Add tag"
              value={newTag}
              onChange={(event) => setNewTag(event.target.value)}
              className="h-8 cursor-text text-xs"
            />
            <Button
              variant="outline"
              size="sm"
              onClick={handleAddTag}
              className="cursor-pointer"
            >
              Add
            </Button>
          </div>
        </section>

        <section className="border-t border-border pt-4">
          <h3 className="mb-2 flex items-center gap-2 text-sm font-semibold">
            <Sparkles className="h-4 w-4 text-[#6B6661]" />
            AI insights
          </h3>
          <div className="space-y-2 text-sm text-muted-foreground">
            <div className="flex items-center gap-2 text-xs">
              <BadgeCheck className={`h-4 w-4 ${contact.insights.sentiment === "positive" ? "text-[#3B7A57]" : contact.insights.sentiment === "negative" ? "text-[#B34037]" : "text-[#6B6661]"}`} />
              <span className="capitalize">
                {contact.insights.sentiment} sentiment
              </span>
            </div>
            <p className="text-xs leading-relaxed">
              {contact.insights.summary}
            </p>
            {contact.insights.topics.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {contact.insights.topics.map((topic) => (
                  <Badge key={topic} variant="outline" className="rounded-xs border-0 bg-[#F1EFEC] text-xs text-[#1C1917]">
                    {topic}
                  </Badge>
                ))}
              </div>
            )}
          </div>
        </section>

        <section className="border-t border-border pt-4">
          <div className="mb-2 flex items-center justify-between">
            <h3 className="flex items-center gap-2 text-sm font-semibold">
              <NotebookPen className="h-4 w-4 text-muted-foreground" />
              Notes
            </h3>
            <span className="text-xs text-muted-foreground">
              {contact.notes.length}
            </span>
          </div>
          <Textarea
            ref={noteComposerRef}
            placeholder={
              editingNoteId ? "Edit internal note" : "Add internal note"
            }
            value={noteDraft}
            onChange={(event) => setNoteDraft(event.target.value)}
            className="min-h-20 cursor-text resize-none text-sm"
          />
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              onClick={editingNoteId ? handleUpdateNote : handleAddNote}
              disabled={!noteDraft.trim() || isSavingNote}
              className="cursor-pointer"
            >
              {editingNoteId ? (isSavingNote ? "Saving…" : "Save") : "Add note"}
            </Button>
            {editingNoteId && (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={cancelEditingNote}
                disabled={isSavingNote}
                className="cursor-pointer text-muted-foreground"
              >
                Cancel
              </Button>
            )}
            {onGenerateNote && !editingNoteId && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={handleGenerateNote}
                disabled={isGeneratingNote || !canGenerateNote}
                className="cursor-pointer rounded-xs border-0 bg-[#F1EFEC] text-[#1C1917] hover:bg-[#EAE7E2] hover:text-[#1C1917] focus-visible:ring-[#6B6661] [&_svg]:text-[#6B6661]"
              >
                {isGeneratingNote ? (
                  <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Sparkles className="mr-1.5 h-3.5 w-3.5" />
                )}
                {isGeneratingNote ? "Generating" : "Generate"}
              </Button>
            )}
          </div>
          <div className="mt-3 space-y-2">
            {contact.notes
              .filter((note) => note.id !== editingNoteId)
              .map((note) => (
                <div
                  key={note.id}
                  className="group rounded-md bg-muted/25 p-2.5 text-sm transition-colors hover:bg-muted/40"
                >
                  <div className="mb-1.5 flex min-w-0 items-center gap-2 text-xs text-muted-foreground">
                    <span
                      className="min-w-0 flex-1 truncate"
                      title={note.author}
                    >
                      {note.author}
                    </span>
                    <div className="flex shrink-0 items-center gap-0.5">
                      <time
                        className="mr-0.5 whitespace-nowrap text-[11px]"
                        dateTime={note.createdAt}
                        title={new Date(note.createdAt).toLocaleString()}
                      >
                        {formatRelative(note.createdAt)}
                      </time>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-6 w-6 cursor-pointer opacity-0 transition-opacity hover:opacity-100 focus-visible:opacity-100 group-focus-within:opacity-100 group-hover:opacity-100 [@media(hover:none)]:opacity-60"
                        onClick={() => startEditingNote(note)}
                        title="Edit note"
                        aria-label="Edit note"
                      >
                        <Pencil className="h-3 w-3" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-6 w-6 cursor-pointer text-muted-foreground opacity-0 transition-opacity hover:bg-destructive/10 hover:text-destructive hover:opacity-100 focus-visible:opacity-100 group-focus-within:opacity-100 group-hover:opacity-100 [@media(hover:none)]:opacity-60"
                        onClick={() => setNoteToDelete(note)}
                        title="Delete note"
                        aria-label="Delete note"
                      >
                        <Trash2 className="h-3 w-3" />
                      </Button>
                    </div>
                  </div>
                  <p className="whitespace-pre-wrap break-words leading-relaxed">
                    {note.content}
                  </p>
                </div>
              ))}
            {contact.notes.length === 0 && (
              <p className="text-xs text-muted-foreground">No notes yet.</p>
            )}
          </div>
        </section>

        <section className="border-t border-border pt-4">
          <div className="mb-2 flex items-center justify-between">
            <h3 className="flex items-center gap-2 text-sm font-semibold">
              <MessageSquare className="h-4 w-4 text-muted-foreground" />
              Recent conversations
            </h3>
            <span className="text-xs text-muted-foreground">
              {contact.conversations.length}
            </span>
          </div>
          <div className="space-y-2">
            {contact.conversations.slice(0, 3).map((conversation) => (
              <button
                key={conversation.id}
                onClick={() =>
                  navigate(
                    `/dashboard/conversations/inbox/chat/${conversation.id}`,
                  )
                }
                className="w-full rounded-md border border-border bg-background/60 p-2.5 text-left text-sm transition-colors hover:bg-muted/40 cursor-pointer"
              >
                <div className="mb-1 flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-1.5">
                    <Badge variant="secondary" className={`gap-1.5 rounded-xs border-0 capitalize before:block before:size-[6px] before:rounded-full ${conversation.status === "open" ? "bg-[#EDF4F0] text-[#245940] before:bg-[#3B7A57]" : conversation.status === "pending" ? "bg-[#FBF4E9] text-[#7C4A15] before:bg-[#B4691E]" : conversation.status === "resolved" ? "bg-[#EEF2F6] text-[#334E68] before:bg-[#486581]" : "bg-[#F2F0ED] text-[#57534E] before:bg-[#78716C]"}`}>
                      {conversation.status}
                    </Badge>
                    {getChannelBadge(conversation.channel)}
                  </div>
                  <span className="shrink-0 text-xs text-muted-foreground">
                    {formatRelative(conversation.updatedAt)}
                  </span>
                </div>
                <p className="truncate text-xs text-muted-foreground">
                  {conversation.lastMessage}
                </p>
              </button>
            ))}
            {contact.conversations.length === 0 && (
              <p className="text-xs text-muted-foreground">
                No recent conversations.
              </p>
            )}
            {contact.conversations.length > 3 && (
              <Button
                variant="ghost"
                size="sm"
                className="mt-1 flex w-full cursor-pointer items-center justify-center gap-1 text-xs text-primary-emphasis hover:underline"
                onClick={() => setIsConversationsDialogOpen(true)}
              >
                View all ({contact.conversations.length})
              </Button>
            )}
          </div>
        </section>
      </div>

      <Dialog
        open={isConversationsDialogOpen}
        onOpenChange={setIsConversationsDialogOpen}
      >
        <DialogContent className="sm:max-w-[500px] max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <MessageSquare className="h-5 w-5 text-primary-emphasis" />
              All Conversations
            </DialogTitle>
            <DialogDescription>
              Browse all conversation history for {contact.name}.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-4">
            {contact.conversations.map((conversation) => (
              <div
                key={conversation.id}
                onClick={() => {
                  setIsConversationsDialogOpen(false);
                  navigate(
                    `/dashboard/conversations/inbox/chat/${conversation.id}`,
                  );
                }}
                className="rounded-lg border border-border p-3 text-sm cursor-pointer hover:bg-muted/40 transition-all select-none duration-150"
              >
                <div className="flex items-center justify-between mb-1.5">
                  <div className="flex items-center gap-1.5">
                    <span
                      className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-xs text-[11px] font-semibold capitalize leading-none shrink-0 before:block before:size-[6px] before:rounded-full ${
                        (conversation.status as string) === "open"
                          ? "bg-[#EDF4F0] text-[#245940] before:bg-[#3B7A57]"
                          : (conversation.status as string) === "pending"
                            ? "bg-[#FBF4E9] text-[#7C4A15] before:bg-[#B4691E]"
                            : (conversation.status as string) === "resolved"
                              ? "bg-[#EEF2F6] text-[#334E68] before:bg-[#486581]"
                              : "bg-[#F2F0ED] text-[#57534E] before:bg-[#78716C]"
                      }`}
                    >
                      {conversation.status}
                    </span>
                    {getChannelBadge(conversation.channel)}
                  </div>
                  <span className="text-xs text-muted-foreground">
                    {formatRelative(conversation.updatedAt)}
                  </span>
                </div>
                <p className="text-muted-foreground line-clamp-2">
                  {conversation.lastMessage}
                </p>
              </div>
            ))}
          </div>
        </DialogContent>
      </Dialog>

      <Dialog
        open={Boolean(noteToDelete)}
        onOpenChange={(open) => {
          if (!open && !isDeletingNote) setNoteToDelete(null);
        }}
      >
        <DialogContent className="sm:max-w-[420px]">
          <DialogHeader>
            <DialogTitle>Delete this note?</DialogTitle>
            <DialogDescription>
              This action cannot be undone. The note will be permanently removed
              from the contact.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setNoteToDelete(null)}
              disabled={isDeletingNote}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={handleDeleteNote}
              disabled={isDeletingNote}
            >
              {isDeletingNote ? "Deleting…" : "Delete note"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

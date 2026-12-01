import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Settings2, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/shared/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/shared/ui/select";
import { contactsApi, type AiTaggingLimits, type AiTaggingSettings } from "../api/contacts.api";
import {
  useContactFieldDefinitions,
  useContactTags,
} from "../hooks/use-contacts";
import type { ContactFieldDefinition } from "../types/types";

const emptyField: ContactFieldDefinition = {
  key: "",
  label: "",
  type: "text",
  required: false,
  options: [],
};

export function ContactSettingsDialog() {
  const queryClient = useQueryClient();
  const { data: tags = [] } = useContactTags();
  const { data: fields = [] } = useContactFieldDefinitions();
  const [tab, setTab] = useState<"tags" | "fields">("tags");
  const [tagName, setTagName] = useState("");
  const [editingTag, setEditingTag] = useState<string | null>(null);
  const [nextTagName, setNextTagName] = useState("");
  const [field, setField] = useState<ContactFieldDefinition>(emptyField);
  const [optionsText, setOptionsText] = useState("");
  const [editingField, setEditingField] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [aiSettings, setAiSettings] = useState<AiTaggingSettings | null>(null);
  const [aiLimits, setAiLimits] = useState<AiTaggingLimits>({
    maxWorkspaceTags: 30,
    maxTagsPerContact: 5,
    maxNewTagsPerConversation: 2,
  });

  useEffect(() => {
    let active = true;
    void contactsApi.getAiTaggingSettings().then((settings) => {
      if (!active) return;
      setAiSettings(settings);
      setAiLimits(settings.limits);
    }).catch(() => {
      if (active) toast.error("Could not load AI tagging limits");
    });
    return () => { active = false; };
  }, []);

  const refresh = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["contacts"] }),
      queryClient.invalidateQueries({ queryKey: ["contacts", "tags"] }),
      queryClient.invalidateQueries({
        queryKey: ["contacts", "field-definitions"],
      }),
    ]);
  };
  const run = async (action: () => Promise<void>, success: string) => {
    setBusy(true);
    try {
      await action();
      await refresh();
      toast.success(success);
      return true;
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Could not save changes",
      );
      return false;
    } finally {
      setBusy(false);
    }
  };
  const submitField = async () => {
    const normalized = {
      ...field,
      key: field.key.trim().toLowerCase(),
      label: field.label.trim(),
      options:
        field.type === "select"
          ? optionsText
              .split(",")
              .map((option) => option.trim())
              .filter(Boolean)
          : [],
    };
    if (
      !normalized.label ||
      (!editingField && !/^[a-z][a-z0-9_]{0,39}$/.test(normalized.key))
    ) {
      toast.error(
        "Enter a label and a key using lowercase letters, numbers, or underscores.",
      );
      return;
    }
    if (normalized.type === "select" && normalized.options.length === 0) {
      toast.error("Add at least one option for a select field.");
      return;
    }
    const saved = await run(
      () =>
        editingField
          ? contactsApi.updateFieldDefinition(editingField, {
              label: normalized.label,
              required: normalized.required,
              options: normalized.options,
            })
          : contactsApi.createFieldDefinition(normalized),
      editingField ? "Contact field updated" : "Contact field created",
    );
    if (saved) {
      setField(emptyField);
      setOptionsText("");
      setEditingField(null);
    }
  };

  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm">
          <Settings2 className="size-4" /> Manage
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Manage contacts</DialogTitle>
          <DialogDescription>
            Workspace tags and contact fields are shared with everyone on your
            team.
          </DialogDescription>
        </DialogHeader>
        <div className="flex gap-1 border-b border-border pb-2">
          <Button
            type="button"
            size="sm"
            variant={tab === "tags" ? "secondary" : "ghost"}
            onClick={() => setTab("tags")}
          >
            Tags
          </Button>
          <Button
            type="button"
            size="sm"
            variant={tab === "fields" ? "secondary" : "ghost"}
            onClick={() => setTab("fields")}
          >
            Custom fields
          </Button>
        </div>
        {tab === "tags" ? (
          <div className="space-y-4">
            <div className="space-y-3 rounded-md border border-border p-4">
              <div>
                <p className="text-sm font-medium">AI tagging limits</p>
                <p className="text-xs text-muted-foreground">
                  {aiSettings ? `${aiSettings.aiCreatedTagCount} AI-created workspace tags in use.` : "Loading limits…"} Manual tags are unrestricted.
                </p>
              </div>
              {([
                ["maxWorkspaceTags", "AI-created tags per workspace", 500],
                ["maxTagsPerContact", "AI-assigned tags per contact", 100],
                ["maxNewTagsPerConversation", "New tags per conversation", 20],
              ] as const).map(([key, label, max]) => (
                <div key={key} className="flex items-center justify-between gap-4">
                  <Label htmlFor={key} className="text-sm font-normal">{label}</Label>
                  <Input
                    id={key}
                    type="number"
                    min={0}
                    max={max}
                    step={1}
                    className="w-20"
                    value={aiLimits[key]}
                    onChange={(event) => setAiLimits((current) => ({ ...current, [key]: event.target.value === "" ? 0 : Number(event.target.value) }))}
                  />
                </div>
              ))}
              <Button
                type="button"
                size="sm"
                disabled={busy || !aiSettings || Object.entries(aiLimits).some(([key, value]) => !Number.isInteger(value) || value < 0 || value > ({ maxWorkspaceTags: 500, maxTagsPerContact: 100, maxNewTagsPerConversation: 20 } as AiTaggingLimits)[key as keyof AiTaggingLimits])}
                onClick={() => void run(async () => {
                  const settings = await contactsApi.updateAiTaggingLimits(aiLimits);
                  setAiSettings(settings);
                }, "AI tagging limits saved")}
              >
                Save AI limits
              </Button>
            </div>
            <div className="flex gap-2">
              <Input
                aria-label="New tag name"
                placeholder="New tag"
                value={tagName}
                onChange={(event) => setTagName(event.target.value)}
                maxLength={40}
              />
              <Button
                type="button"
                disabled={busy || !tagName.trim()}
                onClick={() =>
                  void run(async () => {
                    await contactsApi.createTag(tagName);
                    setTagName("");
                  }, "Tag created")
                }
              >
                Add
              </Button>
            </div>
            <div className="max-h-64 divide-y divide-border overflow-y-auto border-y border-border">
              {tags.map((tag) => (
                <div key={tag} className="flex items-center gap-2 py-2">
                  {editingTag === tag ? (
                    <>
                      <Input
                        aria-label={`Rename ${tag}`}
                        value={nextTagName}
                        onChange={(event) => setNextTagName(event.target.value)}
                        maxLength={40}
                      />
                      <Button
                        size="sm"
                        disabled={busy || !nextTagName.trim()}
                        onClick={() =>
                          void run(async () => {
                            await contactsApi.renameTag(tag, nextTagName);
                            setEditingTag(null);
                          }, "Tag renamed")
                        }
                      >
                        Save
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => setEditingTag(null)}
                      >
                        Cancel
                      </Button>
                    </>
                  ) : (
                    <>
                      <span className="min-w-0 flex-1 truncate text-sm">
                        {tag}
                      </span>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => {
                          setEditingTag(tag);
                          setNextTagName(tag);
                        }}
                      >
                        Rename
                      </Button>
                      <Button
                        size="icon-sm"
                        variant="ghost"
                        aria-label={`Delete ${tag}`}
                        disabled={busy}
                        onClick={() => {
                          if (
                            window.confirm(`Remove ${tag} from all contacts?`)
                          )
                            void run(
                              () => contactsApi.deleteTag(tag),
                              "Tag deleted",
                            );
                        }}
                      >
                        <Trash2 className="size-4" />
                      </Button>
                    </>
                  )}
                </div>
              ))}
              {tags.length === 0 && (
                <p className="py-4 text-sm text-muted-foreground">
                  No tags yet.
                </p>
              )}
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="space-y-2">
              {fields.map((item) => (
                <div
                  key={item.key}
                  className="flex items-center gap-2 rounded-md border border-border px-3 py-2"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{item.label}</p>
                    <p className="text-xs text-muted-foreground">
                      {item.key} · {item.type}
                      {item.required ? " · Required" : ""}
                    </p>
                  </div>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      setField(item);
                      setOptionsText(item.options.join(", "));
                      setEditingField(item.key);
                    }}
                  >
                    Edit
                  </Button>
                  <Button
                    size="icon-sm"
                    variant="ghost"
                    aria-label={`Delete ${item.label}`}
                    disabled={busy}
                    onClick={() => {
                      if (
                        window.confirm(
                          `Delete ${item.label} and its saved values from all contacts?`,
                        )
                      )
                        void run(
                          () => contactsApi.deleteFieldDefinition(item.key),
                          "Field deleted",
                        );
                    }}
                  >
                    <Trash2 className="size-4" />
                  </Button>
                </div>
              ))}
            </div>
            <div className="space-y-3 border-t border-border pt-4">
              <p className="text-sm font-medium">
                {editingField ? "Edit field" : "New field"}
              </p>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="grid gap-1">
                  <Label htmlFor="field-label">Label</Label>
                  <Input
                    id="field-label"
                    value={field.label}
                    maxLength={80}
                    onChange={(event) => {
                      const label = event.target.value;
                      setField((current) => ({
                        ...current,
                        label,
                        key: editingField
                          ? current.key
                          : label
                              .trim()
                              .toLowerCase()
                              .replace(/[^a-z0-9]+/g, "_")
                              .replace(/^_+|_+$/g, "")
                              .slice(0, 40),
                      }));
                    }}
                  />
                </div>
                <div className="grid gap-1">
                  <Label htmlFor="field-key">Key</Label>
                  <Input
                    id="field-key"
                    value={field.key}
                    maxLength={40}
                    disabled={Boolean(editingField)}
                    onChange={(event) =>
                      setField((current) => ({
                        ...current,
                        key: event.target.value,
                      }))
                    }
                  />
                </div>
                <div className="grid gap-1">
                  <Label>Type</Label>
                  <Select
                    value={field.type}
                    onValueChange={(value) => {
                      setField((current) => ({
                        ...current,
                        type: value as ContactFieldDefinition["type"],
                        options: [],
                      }));
                      setOptionsText("");
                    }}
                    disabled={Boolean(editingField)}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {["text", "number", "date", "boolean", "select"].map(
                        (type) => (
                          <SelectItem key={type} value={type}>
                            {type}
                          </SelectItem>
                        ),
                      )}
                    </SelectContent>
                  </Select>
                </div>
                <label className="flex items-end gap-2 pb-2 text-sm">
                  <input
                    type="checkbox"
                    checked={field.required}
                    onChange={(event) =>
                      setField((current) => ({
                        ...current,
                        required: event.target.checked,
                      }))
                    }
                  />
                  Required
                </label>
              </div>
              {field.type === "select" && (
                <div className="grid gap-1">
                  <Label htmlFor="field-options">
                    Options (comma separated)
                  </Label>
                  <Input
                    id="field-options"
                    value={optionsText}
                    onChange={(event) => setOptionsText(event.target.value)}
                  />
                </div>
              )}
              <div className="flex gap-2">
                <Button disabled={busy} onClick={() => void submitField()}>
                  {editingField ? "Save field" : "Create field"}
                </Button>
                {editingField && (
                  <Button
                    variant="ghost"
                    onClick={() => {
                      setEditingField(null);
                      setField(emptyField);
                    }}
                  >
                    Cancel
                  </Button>
                )}
              </div>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

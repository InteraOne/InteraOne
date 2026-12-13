import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router";
import { DropdownMenu } from "radix-ui";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { Card, CardContent, CardHeader } from "@/shared/ui/card";
import { Badge } from "@/shared/ui/badge";
import { Label } from "@/shared/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/shared/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/shared/ui/select";
import {
  Plus,
  Search,
  Users,
  AlertTriangle,
  Loader2,
  Tag,
  Download,
  Mail,
  MoreHorizontal,
  SlidersHorizontal,
  Trash2,
  X,
} from "lucide-react";
import { ContactDialog } from "@/domains/contacts/components/contact-form";
import { ContactSettingsDialog } from "@/domains/contacts/components/contact-settings-dialog";
import { LabelBadge } from "@/shared/components/label-editor";
import { authApi } from "@/domains/auth/api/auth.api";
import {
  usePendingConflicts,
  useResolveConflict,
  useDeleteContacts,
  useBulkAddTags,
  useCreateContact,
  useContactsPage,
  useContactTags,
  useContactOwners,
  useContactFieldDefinitions,
} from "../hooks/use-contacts";
import type {
  ContactListItem,
  Contact,
  ContactLifecycleStage,
  ContactWritePayload,
} from "../types/types";
import {
  Pagination,
  PaginationContent,
  PaginationItem,
  PaginationLink,
  PaginationPrevious,
  PaginationNext,
  PaginationEllipsis,
} from "@/shared/ui/pagination";
import { DeleteConfirmDialog } from "@/shared/components/delete-confirm-dialog";
const SORT_OPTIONS = [
  { value: "name", label: "Name" },
  { value: "recent", label: "Recently updated" },
];
const PAGE_SIZE = 20;
const STATUS_TONES: Record<ContactLifecycleStage, string> = {
  new: "bg-foreground/[0.05] text-muted-foreground",
  prospect: "bg-blue-500/[0.09] text-blue-700 dark:text-blue-300",
  customer: "bg-emerald-500/[0.09] text-emerald-700 dark:text-emerald-300",
  churned: "bg-destructive/[0.08] text-destructive",
};

const SOURCE_OPTIONS = [
  { value: "facebook_lead_ads", label: "Facebook Lead Ads" },
  { value: "google_forms", label: "Google Forms" },
  { value: "manual", label: "Manually added" },
  { value: "widget", label: "Website widget" },
  { value: "email", label: "Email" },
  { value: "whatsapp", label: "WhatsApp" },
  { value: "telegram", label: "Telegram" },
  { value: "slack", label: "Slack" },
  { value: "discord", label: "Discord" },
  { value: "phone", label: "Phone" },
  { value: "qr", label: "QR code" },
];

const formatSourceLabel = (value: string) =>
  SOURCE_OPTIONS.find((option) => option.value === value)?.label ||
  value.replaceAll("_", " ");

const toContactViewModel = (item: ContactListItem): Contact => ({
  id: item.id,
  name: item.name,
  email: item.email,
  phone: item.phone,
  company: item.company,
  tags: item.tags || [],
  lifecycleStage: item.lifecycleStage || "new",
  owner: item.owner || null,
  acquisitionSource: item.acquisitionSource || "unknown",
  integrationSources: item.integrationSources || [],
  preferredChannel: item.preferredChannel || null,
  nextFollowUpAt: item.nextFollowUpAt || null,
  lastContactedAt: item.lastContactedAt || null,
  lastActivity: item.lastActivity,
  createdAt: item.createdAt,
  isOnline: false,
  conversationCount: item.conversationCount,
  notes: item.notes || [],
  conversations:
    item.conversations && item.conversations.length > 0
      ? item.conversations
      : [
          {
            id: `conv-${item.id}`,
            status: "open",
            lastMessage: "Conversation context is still syncing.",
            channel: "widget",
            updatedAt: item.updatedAt,
          },
        ],
  insights: {
    summary:
      item.insights?.summary ||
      "No insights yet. Continue conversations to generate AI insights.",
    sentiment: item.insights?.sentiment || "neutral",
    topics: item.insights?.topics || [],
  },
  conflicts: item.conflicts || [],
  customFields: item.customFields || {},
});

const formatInteraction = (contact: Contact) => {
  const timestamps = [
    contact.lastContactedAt,
    ...contact.conversations
      .filter((conversation) => !conversation.id.startsWith("conv-"))
      .map((conversation) => conversation.updatedAt),
  ]
    .filter((value): value is string => Boolean(value))
    .map((value) => new Date(value).getTime())
    .filter(Number.isFinite);
  if (timestamps.length === 0) return "Never";
  return new Date(Math.max(...timestamps)).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
};

function ContactIdentity({
  contact,
  onOpen,
  compact = false,
}: {
  contact: Contact;
  onOpen: () => void;
  compact?: boolean;
}) {
  const initials = contact.name
    .split(" ")
    .filter(Boolean)
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  return (
    <div className="flex min-w-0 items-center gap-2.5">
      <span
        aria-hidden="true"
        className={`${compact ? "size-8" : "size-9"} flex shrink-0 items-center justify-center rounded-full border border-primary/10 bg-primary/[0.09] text-[11px] font-semibold text-primary-emphasis`}
      >
        {initials || "?"}
      </span>
      <span className="block min-w-0">
        <span className="flex min-w-0 items-center gap-1.5">
          <button
            type="button"
            onClick={onOpen}
            className="block min-w-0 truncate text-left font-medium text-foreground hover:text-primary-emphasis hover:underline focus-visible:rounded-sm focus-visible:outline-2 focus-visible:outline-ring"
            title={contact.name}
          >
            {contact.name}
          </button>
          {contact.conflicts.length > 0 && (
            <AlertTriangle
              className="size-3.5 shrink-0 text-muted-foreground"
              aria-label="Profile conflict"
            />
          )}
        </span>
        <span className="block truncate text-xs text-muted-foreground" title={contact.email}>
          {contact.email || "No email"}
        </span>
      </span>
    </div>
  );
}

function ContactStatus({ status }: { status: ContactLifecycleStage }) {
  return (
    <span className={`inline-flex max-w-full items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium capitalize ${STATUS_TONES[status]}`}>
      <span className="size-1.5 shrink-0 rounded-full bg-current" aria-hidden="true" />
      <span className="truncate">{status}</span>
    </span>
  );
}

function ContactTags({ tags }: { tags: string[] }) {
  if (tags.length === 0) return <span className="text-muted-foreground">—</span>;
  return (
    <div className="flex min-w-0 items-center gap-1" title={tags.join(", ")}>
      {tags.slice(0, 2).map((tag) => (
        <span key={tag} className="block min-w-0 max-w-20"><LabelBadge label={tag} /></span>
      ))}
      {tags.length > 2 && <span className="shrink-0 text-xs text-muted-foreground">+{tags.length - 2}</span>}
    </div>
  );
}

function ContactRowActions({ contact, onOpen }: { contact: Contact; onOpen: () => void }) {
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>
        <button
          type="button"
          aria-label={`Actions for ${contact.name}`}
          className="grid size-7 place-items-center rounded-md text-muted-foreground outline-none hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring lg:opacity-0 lg:group-hover:opacity-100 lg:group-focus-within:opacity-100 data-[state=open]:opacity-100"
        >
          <MoreHorizontal className="size-4" />
        </button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="end"
          sideOffset={4}
          className="z-50 min-w-40 rounded-lg border border-border bg-popover p-1 text-popover-foreground shadow-lg outline-none"
        >
          <DropdownMenu.Item
            onSelect={onOpen}
            className="cursor-pointer rounded-md px-3 py-2 text-sm outline-none data-[highlighted]:bg-accent data-[highlighted]:text-accent-foreground"
          >
            View contact
          </DropdownMenu.Item>
          {contact.email && (
            <DropdownMenu.Item asChild>
              <a
                href={`mailto:${contact.email}`}
                className="flex cursor-pointer items-center gap-2 rounded-md px-3 py-2 text-sm outline-none data-[highlighted]:bg-accent data-[highlighted]:text-accent-foreground"
              >
                <Mail className="size-3.5" /> Email contact
              </a>
            </DropdownMenu.Item>
          )}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

export function ContactsPage() {
  const navigate = useNavigate();
  const [isConflictSheetOpen, setIsConflictSheetOpen] = useState(false);
  const [focusedConflictContactId, setFocusedConflictContactId] = useState<
    string | null
  >(null);
  const [searchValue, setSearchValue] = useState("");
  const [lifecycleFilter, setLifecycleFilter] = useState<string>("all");
  const [tagFilters, setTagFilters] = useState<string[]>([]);
  const [organizationFilter, setOrganizationFilter] = useState("");
  const [ownerFilter, setOwnerFilter] = useState("all");
  const [interactionFilter, setInteractionFilter] = useState("all");
  const [customFieldKey, setCustomFieldKey] = useState("all");
  const [customFieldValue, setCustomFieldValue] = useState("");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [sortValue, setSortValue] = useState("name");
  const [currentPage, setCurrentPage] = useState(1);
  const [selectedContacts, setSelectedContacts] = useState<string[]>([]);
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  const [isBulkTagDialogOpen, setIsBulkTagDialogOpen] = useState(false);
  const [bulkTagsInput, setBulkTagsInput] = useState("");
  const {
    data: contactsPage,
    isLoading: isLoadingContacts,
    error: loadErrorData,
  } = useContactsPage({
    search: searchValue,
    page: currentPage,
    limit: PAGE_SIZE,
    lifecycleStage: lifecycleFilter,
    tags: tagFilters,
    organization: organizationFilter,
    ownerId: ownerFilter,
    interactionRange: interactionFilter === "all" ? undefined : interactionFilter as "7d" | "30d" | "90d" | "never",
    customFieldKey: customFieldKey === "all" ? undefined : customFieldKey,
    customFieldValue: customFieldKey === "all" ? undefined : customFieldValue,
    sort: sortValue,
  });
  const { data: conflicts = [] } = usePendingConflicts();
  const { data: availableTags = [] } = useContactTags();
  const { data: ownerOptions = [] } = useContactOwners();
  const { data: fieldDefinitions = [] } = useContactFieldDefinitions();
  const canManageMetadata = authApi.getOrgRole() === "admin" || authApi.getOrgRole() === "owner";

  const resolveConflictMutation = useResolveConflict();
  const deleteContactsMutation = useDeleteContacts();
  const bulkAddTagsMutation = useBulkAddTags();
  const createContactMutation = useCreateContact();

  const loadError = loadErrorData ? loadErrorData.message : "";

  const contacts = useMemo(
    () => (contactsPage?.contacts || []).map(toContactViewModel),
    [contactsPage?.contacts],
  );

  const filteredContacts = contacts;
  const totalItems = contactsPage?.total || 0;
  const totalPages = contactsPage?.totalPages || 1;
  const startItem = totalItems === 0 ? 0 : (currentPage - 1) * PAGE_SIZE + 1;
  const endItem = Math.min(currentPage * PAGE_SIZE, totalItems);
  const pageNumbers = useMemo(() => {
    if (totalPages <= 7) {
      return Array.from({ length: totalPages }, (_, index) => index + 1);
    }
    const pages: Array<number | string> = [1];
    if (currentPage > 3) pages.push("...");
    for (
      let page = Math.max(2, currentPage - 1);
      page <= Math.min(totalPages - 1, currentPage + 1);
      page += 1
    ) {
      pages.push(page);
    }
    if (currentPage < totalPages - 2) pages.push("...");
    pages.push(totalPages);
    return pages;
  }, [currentPage, totalPages]);
  const goToPage = (page: number) =>
    setCurrentPage(Math.max(1, Math.min(page, totalPages)));
  const goToNext = () => goToPage(currentPage + 1);
  const goPrev = () => goToPage(currentPage - 1);

  useEffect(() => {
    const timeout = setTimeout(() => setCurrentPage(1), 0);
    return () => clearTimeout(timeout);
  }, [
    searchValue,
    lifecycleFilter,
    tagFilters,
    organizationFilter,
    ownerFilter,
    interactionFilter,
    customFieldKey,
    customFieldValue,
    sortValue,
  ]);

  useEffect(() => {
    const timeout = setTimeout(() => setSelectedContacts([]), 0);
    return () => clearTimeout(timeout);
  }, [
    currentPage,
    searchValue,
    lifecycleFilter,
    tagFilters,
    organizationFilter,
    ownerFilter,
    interactionFilter,
    customFieldKey,
    customFieldValue,
    sortValue,
  ]);

  useEffect(() => {
    if (!contactsPage || contactsPage.page === currentPage) return;
    const timeout = setTimeout(() => setCurrentPage(contactsPage.page), 0);
    return () => clearTimeout(timeout);
  }, [contactsPage, currentPage]);

  const toggleBulkSelect = (id: string) => {
    setSelectedContacts((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const toggleSelectAll = () => {
    const allFilteredSelected = filteredContacts.every((contact) =>
      selectedContacts.includes(contact.id),
    );
    if (allFilteredSelected) {
      const filteredIds = new Set(
        filteredContacts.map((contact) => contact.id),
      );
      setSelectedContacts((current) =>
        current.filter((contactId) => !filteredIds.has(contactId)),
      );
    } else {
      setSelectedContacts((current) => [
        ...new Set([
          ...current,
          ...filteredContacts.map((contact) => contact.id),
        ]),
      ]);
    }
  };

  const handleAddContact = async (
    payload: ContactWritePayload & { name: string; tags: string[] },
  ) => {
    try {
      const created = await createContactMutation.mutateAsync(payload);
      const createdId = created?._id || created?.id;
      if (createdId) navigate(`/dashboard/crm/contacts/${createdId}`);
    } catch (err) {
      throw err instanceof Error ? err : new Error("Failed to create contact");
    }
  };

  const clearFilters = () => {
    setSearchValue("");
    setLifecycleFilter("all");
    setTagFilters([]);
    setOrganizationFilter("");
    setOwnerFilter("all");
    setInteractionFilter("all");
    setCustomFieldKey("all");
    setCustomFieldValue("");
    setCurrentPage(1);
  };

  const hasActiveFilters = Boolean(searchValue.trim() || lifecycleFilter !== "all" || tagFilters.length || organizationFilter.trim() || ownerFilter !== "all" || interactionFilter !== "all" || (customFieldKey !== "all" && customFieldValue));
  const advancedFilterCount = tagFilters.length + Number(Boolean(organizationFilter.trim())) + Number(ownerFilter !== "all") + Number(interactionFilter !== "all") + Number(customFieldKey !== "all" && Boolean(customFieldValue));

  const handleBulkDelete = async () => {
    if (selectedContacts.length === 0) return;
    try {
      await deleteContactsMutation.mutateAsync(selectedContacts);
      setSelectedContacts([]);
      setIsDeleteDialogOpen(false);
    } catch (err) {
      alert(err instanceof Error ? err.message : "Failed to delete contacts");
    }
  };

  const handleBulkAddTags = async () => {
    if (selectedContacts.length === 0) return;
    const tagsToAdd = bulkTagsInput
      .split(",")
      .map((t) => t.trim())
      .filter(Boolean);
    if (tagsToAdd.length === 0) return;
    try {
      await bulkAddTagsMutation.mutateAsync({
        ids: selectedContacts,
        tags: tagsToAdd,
      });
      setSelectedContacts([]);
      setBulkTagsInput("");
      setIsBulkTagDialogOpen(false);
    } catch (err) {
      alert(err instanceof Error ? err.message : "Failed to add tags");
    }
  };

  const handleBulkExport = () => {
    if (selectedContacts.length === 0) return;
    const selected = contacts.filter((c) => selectedContacts.includes(c.id));
    const headers = [
      "Name",
      "Email",
      "Phone",
      "Organization",
      "Source",
      "Source form",
      "Tags",
      "Conversation Count",
      "Last Activity",
      "Created At",
    ];
    const csvRows = [headers.join(",")];

    for (const c of selected) {
      const row = [
        `"${(c.name || "").replace(/"/g, '""')}"`,
        `"${(c.email || "").replace(/"/g, '""')}"`,
        `"${(c.phone || "").replace(/"/g, '""')}"`,
        `"${(c.company || "").replace(/"/g, '""')}"`,
        `"${(c.integrationSources[0]?.providerLabel || formatSourceLabel(c.acquisitionSource)).replace(/"/g, '""')}"`,
        `"${(c.integrationSources[0]?.formName || "").replace(/"/g, '""')}"`,
        `"${(c.tags || []).join("; ").replace(/"/g, '""')}"`,
        c.conversationCount || 0,
        c.lastActivity,
        c.createdAt,
      ];
      csvRows.push(row.join(","));
    }

    const csvContent = "\uFEFF" + csvRows.join("\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", url);
    link.setAttribute("download", `contacts_export_${Date.now()}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleResolveConflict = async (
    conflictId: string,
    action: "apply" | "dismiss",
  ) => {
    try {
      await resolveConflictMutation.mutateAsync({ conflictId, action });
    } catch (err) {
      alert(err instanceof Error ? err.message : "Failed to resolve conflict");
    }
  };

  return (
    <div className="crm-workspace space-y-4 pb-8">
      <header
        className="flex flex-col gap-3 border-b border-border/60 pb-4 sm:flex-row sm:items-end sm:justify-between"
        data-tour-id="page-contacts-heading"
      >
        <div className="min-w-0">
          <div className="flex items-center gap-3">
            <h1 className="text-[28px] font-semibold leading-tight tracking-[-0.025em]">
              Contacts
            </h1>
          </div>
          {loadError && (
            <p className="mt-1.5 text-xs text-muted-foreground">
              Contacts could not be refreshed: {loadError}
            </p>
          )}
        </div>
        <div className="flex items-center gap-2" data-tour-id="page-contacts-primary-action">
          {canManageMetadata && <ContactSettingsDialog />}
          <ContactDialog
            mode="create"
            onSubmit={handleAddContact}
            triggerType="custom"
            customTrigger={
              <Button
                size="lg"
                className="w-full cursor-pointer rounded-lg px-4 shadow-sm sm:w-auto"
              >
                <Plus className="mr-1 h-4 w-4" />
                New contact
              </Button>
            }
          />
        </div>
      </header>

      <Card
        className="min-w-0 gap-0 rounded-xl border border-border/70 bg-transparent py-0 shadow-none ring-0"
        data-tour-id="page-contacts-list"
      >
        <CardHeader className="space-y-0 border-b border-border/60 p-0">
          <div className="flex flex-col gap-2 p-3 lg:flex-row lg:items-center lg:justify-between">
            <div
              className="relative min-w-0 flex-1 lg:max-w-md"
              data-tour-id="page-contacts-search"
            >
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                aria-label="Search contacts"
                placeholder="Search contacts…"
                value={searchValue}
                onChange={(event) => setSearchValue(event.target.value)}
                className="h-9 pl-9 pr-9 shadow-none"
              />
              {searchValue && (
                <button
                  type="button"
                  aria-label="Clear search"
                  onClick={() => setSearchValue("")}
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-1 text-muted-foreground hover:text-foreground"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
            <div className="flex gap-2">
              <Button
                type="button"
                variant="outline"
                size="lg"
                onClick={() => setFiltersOpen((open) => !open)}
                aria-expanded={filtersOpen}
                aria-controls="contact-advanced-filters"
                className="h-9"
              >
                <SlidersHorizontal className="size-4" /> Filters
                {advancedFilterCount > 0 && <span className="rounded-full bg-primary px-1.5 text-xs text-primary-foreground">{advancedFilterCount}</span>}
              </Button>
              <Select value={lifecycleFilter} onValueChange={setLifecycleFilter}>
                <SelectTrigger aria-label="Filter by status" className="h-9 min-w-0 flex-1 shadow-none lg:w-36 lg:flex-none">
                  <SelectValue placeholder="Status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All statuses</SelectItem>
                  <SelectItem value="new">New</SelectItem>
                  <SelectItem value="prospect">Prospect</SelectItem>
                  <SelectItem value="customer">Customer</SelectItem>
                  <SelectItem value="churned">Churned</SelectItem>
                </SelectContent>
              </Select>
              <Select value={sortValue} onValueChange={setSortValue}>
                <SelectTrigger aria-label="Sort contacts" className="h-9 min-w-0 flex-1 shadow-none lg:w-44 lg:flex-none">
                  <SelectValue placeholder="Sort by" />
                </SelectTrigger>
                <SelectContent>
                  {SORT_OPTIONS.map((option) => (
                    <SelectItem key={option.value} value={option.value}>
                      {option.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          {filtersOpen && (
            <div id="contact-advanced-filters" className="grid gap-3 border-t border-border/60 px-3 py-3 sm:grid-cols-2 lg:grid-cols-3">
              <div className="grid gap-1.5">
                <Label htmlFor="contact-organization-filter" className="text-xs">Organization</Label>
                <Input id="contact-organization-filter" value={organizationFilter} onChange={(event) => setOrganizationFilter(event.target.value)} placeholder="Search organization" className="h-9" />
              </div>
              <div className="grid gap-1.5">
                <Label className="text-xs">Owner</Label>
                <Select value={ownerFilter} onValueChange={setOwnerFilter}>
                  <SelectTrigger className="h-9"><SelectValue /></SelectTrigger>
                  <SelectContent><SelectItem value="all">All owners</SelectItem><SelectItem value="unassigned">Unassigned</SelectItem>{ownerOptions.map((owner) => <SelectItem key={owner.id} value={owner.id}>{owner.name}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div className="grid gap-1.5">
                <Label className="text-xs">Last interaction</Label>
                <Select value={interactionFilter} onValueChange={setInteractionFilter}>
                  <SelectTrigger className="h-9"><SelectValue /></SelectTrigger>
                  <SelectContent><SelectItem value="all">Any time</SelectItem><SelectItem value="7d">Last 7 days</SelectItem><SelectItem value="30d">Last 30 days</SelectItem><SelectItem value="90d">Last 90 days</SelectItem><SelectItem value="never">Never</SelectItem></SelectContent>
                </Select>
              </div>
              <div className="grid gap-1.5 sm:col-span-2 lg:col-span-3">
                <Label className="text-xs">Tags <span className="font-normal text-muted-foreground">(match any)</span></Label>
                <div className="flex flex-wrap gap-2">
                  {availableTags.map((tag) => (
                    <label key={tag} className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-border px-2 py-1 text-xs">
                      <input type="checkbox" checked={tagFilters.includes(tag)} onChange={() => setTagFilters((current) => current.includes(tag) ? current.filter((item) => item !== tag) : [...current, tag])} />
                      {tag}
                    </label>
                  ))}
                  {availableTags.length === 0 && <span className="text-xs text-muted-foreground">No tags yet</span>}
                </div>
              </div>
              {fieldDefinitions.length > 0 && (
                <div className="grid gap-1.5 sm:col-span-2 lg:col-span-3">
                  <Label className="text-xs">Custom field</Label>
                  <div className="flex gap-2">
                    <Select value={customFieldKey} onValueChange={(value) => { setCustomFieldKey(value); setCustomFieldValue(""); }}>
                      <SelectTrigger className="h-9 w-44"><SelectValue placeholder="Choose field" /></SelectTrigger>
                      <SelectContent><SelectItem value="all">Choose field</SelectItem>{fieldDefinitions.map((field) => <SelectItem key={field.key} value={field.key}>{field.label}</SelectItem>)}</SelectContent>
                    </Select>
                    {customFieldKey !== "all" && (() => {
                      const field = fieldDefinitions.find((item) => item.key === customFieldKey);
                      if (!field) return null;
                      if (field.type === "select" || field.type === "boolean") return (
                        <Select value={customFieldValue || "any"} onValueChange={(value) => setCustomFieldValue(value === "any" ? "" : value)}>
                          <SelectTrigger className="h-9 min-w-0 flex-1"><SelectValue /></SelectTrigger>
                          <SelectContent><SelectItem value="any">Any value</SelectItem>{(field.type === "boolean" ? ["true", "false"] : field.options).map((value) => <SelectItem key={value} value={value}>{value}</SelectItem>)}</SelectContent>
                        </Select>
                      );
                      return <Input aria-label={`${field.label} value`} type={field.type === "number" ? "number" : field.type === "date" ? "date" : "text"} value={customFieldValue} onChange={(event) => setCustomFieldValue(event.target.value)} className="h-9 min-w-0 flex-1" />;
                    })()}
                  </div>
                </div>
              )}
              <div className="sm:col-span-2 lg:col-span-3">
                <Button variant="ghost" size="sm" disabled={!hasActiveFilters} onClick={clearFilters}>Clear filters</Button>
              </div>
            </div>
          )}
        </CardHeader>
        <CardContent className="space-y-0 p-0">
          {conflicts.length > 0 && (
            <button
              onClick={() => {
                setFocusedConflictContactId(null);
                setIsConflictSheetOpen(true);
              }}
              className="m-3 mb-0 flex w-[calc(100%-1.5rem)] cursor-pointer items-center justify-between rounded-lg border border-border/70 bg-foreground/[0.025] p-3 text-sm font-medium text-foreground transition-colors hover:bg-foreground/[0.05]"
            >
              <div className="flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 text-muted-foreground" />
                <span>{conflicts.length} Pending Profile Conflicts</span>
              </div>
              <span className="text-xs underline">Review conflicts</span>
            </button>
          )}

          {selectedContacts.length > 0 && (
            <div className="m-3 mb-0 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-foreground/[0.03] px-3 py-2.5">
              <div className="flex items-center gap-2 text-sm font-medium">
                <span className="flex h-5 min-w-5 items-center justify-center rounded-md bg-primary px-1 text-[11px] text-primary-foreground">
                  {selectedContacts.length}
                </span>
                selected
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setIsBulkTagDialogOpen(true)}
                  className="cursor-pointer"
                >
                  <Tag className="h-3.5 w-3.5" /> Add tags
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleBulkExport}
                  className="cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5" /> Export
                </Button>
                <Button
                  variant="destructive"
                  size="sm"
                  onClick={() => setIsDeleteDialogOpen(true)}
                  className="cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" /> Delete
                </Button>
              </div>
            </div>
          )}

          <div className="border-b border-border/60 px-4 py-2 text-xs text-muted-foreground">
            {isLoadingContacts && totalItems === 0
              ? "Loading contacts…"
              : totalItems === 0
              ? "No contacts"
              : `${startItem}–${endItem} of ${totalItems} contacts`}
          </div>

          <table className="hidden w-full table-fixed border-collapse text-sm lg:table">
            <colgroup>
              <col className="w-11" />
              <col className="w-[24%]" />
              <col className="w-[15%]" />
              <col className="w-[11%]" />
              <col className="w-[14%]" />
              <col className="w-[17%]" />
              <col />
              <col className="w-12" />
            </colgroup>
            <thead className="border-b border-border/60 text-left text-xs text-muted-foreground">
              <tr>
                <th scope="col" className="px-3 py-2.5">
                  <input
                    type="checkbox"
                    aria-label="Select all contacts on this page"
                    checked={
                      contacts.length > 0 &&
                      contacts.every((contact) => selectedContacts.includes(contact.id))
                    }
                    onChange={toggleSelectAll}
                    className="crm-checkbox cursor-pointer"
                  />
                </th>
                <th scope="col" className="px-3 py-2.5 font-medium">Contact</th>
                <th scope="col" className="px-3 py-2.5 font-medium">Organization</th>
                <th scope="col" className="px-3 py-2.5 font-medium">Status</th>
                <th scope="col" className="px-3 py-2.5 font-medium">Last interaction</th>
                <th scope="col" className="px-3 py-2.5 font-medium">Tags</th>
                <th scope="col" className="px-3 py-2.5 font-medium">Owner</th>
                <th scope="col" className="px-2 py-2.5"><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60">
              {contacts.map((contact) => (
                <tr key={contact.id} className="group">
                  <td className="px-3 py-2.5">
                    <input
                      type="checkbox"
                      aria-label={`Select ${contact.name} for bulk actions`}
                      checked={selectedContacts.includes(contact.id)}
                      onChange={() => toggleBulkSelect(contact.id)}
                      className="crm-checkbox cursor-pointer"
                    />
                  </td>
                  <td className="min-w-0 px-3 py-2.5">
                    <ContactIdentity
                      contact={contact}
                      onOpen={() => navigate(`/dashboard/crm/contacts/${contact.id}`)}
                    />
                  </td>
                  <td className="truncate px-3 py-2.5 text-muted-foreground" title={contact.company || undefined}>
                    {contact.company || "—"}
                  </td>
                  <td className="px-3 py-2.5"><ContactStatus status={contact.lifecycleStage} /></td>
                  <td className="truncate px-3 py-2.5 tabular-nums text-muted-foreground">
                    {formatInteraction(contact)}
                  </td>
                  <td className="min-w-0 px-3 py-2.5"><ContactTags tags={contact.tags} /></td>
                  <td className="truncate px-3 py-2.5 text-muted-foreground" title={contact.owner?.name || undefined}>
                    {contact.owner?.name || "Unassigned"}
                  </td>
                  <td className="px-2 py-2.5">
                    <ContactRowActions
                      contact={contact}
                      onOpen={() => navigate(`/dashboard/crm/contacts/${contact.id}`)}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          <table className="w-full table-fixed border-collapse text-sm lg:hidden">
            <colgroup>
              <col className="w-10" />
              <col />
              <col className="w-10" />
            </colgroup>
            <thead className="border-b border-border/60 text-left text-xs text-muted-foreground">
              <tr>
                <th scope="col" className="px-3 py-2.5">
                  <input
                    type="checkbox"
                    aria-label="Select all contacts on this page"
                    checked={
                      contacts.length > 0 &&
                      contacts.every((contact) => selectedContacts.includes(contact.id))
                    }
                    onChange={toggleSelectAll}
                    className="crm-checkbox cursor-pointer"
                  />
                </th>
                <th scope="col" className="px-2 py-2.5 font-medium">Contact</th>
                <th scope="col" className="px-1 py-2.5"><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60">
              {contacts.map((contact) => (
                <tr key={contact.id} className="group">
                  <td className="px-3 py-3 align-top">
                    <input
                      type="checkbox"
                      aria-label={`Select ${contact.name} for bulk actions`}
                      checked={selectedContacts.includes(contact.id)}
                      onChange={() => toggleBulkSelect(contact.id)}
                      className="crm-checkbox cursor-pointer"
                    />
                  </td>
                  <td className="min-w-0 px-2 py-2.5 align-top">
                    <ContactIdentity
                      contact={contact}
                      compact
                      onOpen={() => navigate(`/dashboard/crm/contacts/${contact.id}`)}
                    />
                    <p className="ml-[42px] truncate text-xs text-muted-foreground" title={contact.company}>
                      {contact.company || "No organization"}
                    </p>
                    {contact.tags.length > 0 && <div className="ml-[42px] mt-1.5"><ContactTags tags={contact.tags} /></div>}
                    <div className="ml-[42px] mt-1.5 flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-muted-foreground">
                      <ContactStatus status={contact.lifecycleStage} />
                      <span className="max-w-full truncate" title={contact.owner?.name || undefined}>
                        {contact.owner?.name || "Unassigned"}
                      </span>
                      <span className="tabular-nums">
                        <span className="sr-only">Last interaction: </span>{formatInteraction(contact)}
                      </span>
                    </div>
                  </td>
                  <td className="px-1 py-2.5 align-top">
                    <ContactRowActions
                      contact={contact}
                      onOpen={() => navigate(`/dashboard/crm/contacts/${contact.id}`)}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          {!isLoadingContacts && contacts.length === 0 && (
            <div className="m-4 rounded-xl border border-dashed border-border/80 p-8 text-center">
              <span className="mx-auto mb-4 flex h-11 w-11 items-center justify-center rounded-xl bg-foreground/[0.05]">
                <Users className="h-5 w-5 text-muted-foreground" />
              </span>
              <p className="font-medium">No contacts found</p>
              <p className="mt-1 text-sm text-muted-foreground">
                {hasActiveFilters
                  ? "No contacts match the current search and filters."
                  : "Create the first contact to begin building your CRM."}
              </p>
              {hasActiveFilters && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={clearFilters}
                  className="mt-4 cursor-pointer"
                >
                  Clear filters
                </Button>
              )}
            </div>
          )}

          {totalPages > 1 && (
            <div className="border-t border-border/60 px-4 py-3">
              <Pagination>
                <PaginationContent>
                  <PaginationItem className="cursor-pointer">
                    <PaginationPrevious
                      onClick={(e) => {
                        e.preventDefault();
                        goPrev();
                      }}
                      className={
                        currentPage === 1
                          ? "pointer-events-none opacity-50"
                          : ""
                      }
                    />
                  </PaginationItem>
                  {pageNumbers.map((page, idx) => (
                    <PaginationItem key={idx} className="cursor-pointer">
                      {page === "..." ? (
                        <PaginationEllipsis />
                      ) : (
                        <PaginationLink
                          isActive={page === currentPage}
                          onClick={(e) => {
                            e.preventDefault();
                            goToPage(page as number);
                          }}
                        >
                          {page}
                        </PaginationLink>
                      )}
                    </PaginationItem>
                  ))}
                  <PaginationItem className="cursor-pointer">
                    <PaginationNext
                      onClick={(e) => {
                        e.preventDefault();
                        goToNext();
                      }}
                      className={
                        currentPage === totalPages
                          ? "pointer-events-none opacity-50"
                          : ""
                      }
                    />
                  </PaginationItem>
                </PaginationContent>
              </Pagination>
            </div>
          )}
        </CardContent>
      </Card>

      <DeleteConfirmDialog
        isOpen={isDeleteDialogOpen}
        onClose={() => setIsDeleteDialogOpen(false)}
        onConfirm={handleBulkDelete}
        title="Delete Contacts"
        itemName={`${selectedContacts.length} selected contact(s)`}
        isDeleting={deleteContactsMutation.isPending}
      />

      <Dialog open={isBulkTagDialogOpen} onOpenChange={setIsBulkTagDialogOpen}>
        <DialogContent className="sm:max-w-[450px]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Tag className="h-5 w-5 text-primary-emphasis" />
              Add Tags in Bulk
            </DialogTitle>
            <DialogDescription>
              Apply tags to the {selectedContacts.length} selected contacts.
              Enter tags separated by commas.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label htmlFor="bulk-tags-input">Tags</Label>
              <Input
                id="bulk-tags-input"
                placeholder="e.g. VIP, Enterprise, At Risk"
                value={bulkTagsInput}
                onChange={(e) => setBulkTagsInput(e.target.value)}
                autoFocus
                className="cursor-text"
              />
            </div>
          </div>
          <div className="flex justify-end gap-3">
            <Button
              variant="outline"
              onClick={() => {
                setIsBulkTagDialogOpen(false);
                setBulkTagsInput("");
              }}
              disabled={bulkAddTagsMutation.isPending}
              className="cursor-pointer"
            >
              Cancel
            </Button>
            <Button
              onClick={handleBulkAddTags}
              disabled={bulkAddTagsMutation.isPending || !bulkTagsInput.trim()}
              className="cursor-pointer bg-primary hover:bg-primary/95 text-primary-foreground border-0"
            >
              {bulkAddTagsMutation.isPending && (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              )}
              Add Tags
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={isConflictSheetOpen} onOpenChange={setIsConflictSheetOpen}>
        <DialogContent className="sm:max-w-[600px] max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <AlertTriangle className="h-5 w-5 text-muted-foreground" />
              Pending Profile Conflicts
            </DialogTitle>
            <DialogDescription>
              {focusedConflictContactId
                ? "Review and resolve conflicting profile details captured for this contact."
                : "Multiple conflicting profile details were captured during user conversations. Resolve them below to maintain profile integrity."}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            {(focusedConflictContactId
              ? conflicts.filter(
                  (c) => c.contactId === focusedConflictContactId,
                )
              : conflicts
            ).map((conflict) => (
              <div
                key={conflict.id}
                className="border border-border rounded-lg p-4 space-y-3 bg-muted/20"
              >
                <div className="flex justify-between items-start">
                  <div>
                    <h4 className="font-semibold text-sm">
                      {conflict.contactName}
                    </h4>
                    <p className="text-xs text-muted-foreground">
                      {conflict.contactEmail || "No email"}
                    </p>
                  </div>
                  <Badge variant="outline" className="capitalize text-xs">
                    {conflict.field} Mismatch
                  </Badge>
                </div>

                <div className="grid grid-cols-2 gap-4 text-sm bg-background border border-border rounded-md p-3">
                  <div>
                    <span className="text-xs text-muted-foreground block mb-1">
                      Current Value
                    </span>
                    <span className="font-medium text-foreground block truncate">
                      {conflict.currentValue || (
                        <em className="text-muted-foreground text-xs">
                          Not set
                        </em>
                      )}
                    </span>
                  </div>
                  <div>
                    <span className="mb-1 block text-xs text-muted-foreground">
                      Proposed Value
                    </span>
                    <span className="block truncate font-medium text-foreground">
                      {conflict.proposedValue}
                    </span>
                  </div>
                </div>

                <div className="flex justify-between items-center gap-3 pt-1">
                  <button
                    onClick={() => {
                      setIsConflictSheetOpen(false);
                      navigate(
                        `/dashboard/conversations/inbox/chat/${conflict.conversationId}`,
                      );
                    }}
                    className="text-xs text-primary-emphasis hover:underline flex items-center gap-1 cursor-pointer bg-transparent border-0 p-0"
                  >
                    View Chat Session
                  </button>
                  <div className="flex gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        handleResolveConflict(conflict.id, "dismiss")
                      }
                      className="cursor-pointer text-xs"
                    >
                      Keep Current
                    </Button>
                    <Button
                      size="sm"
                      onClick={() =>
                        handleResolveConflict(conflict.id, "apply")
                      }
                      className="cursor-pointer border-0 bg-primary text-xs text-primary-foreground hover:bg-primary/85"
                    >
                      Apply Proposed
                    </Button>
                  </div>
                </div>
              </div>
            ))}
            {conflicts.length === 0 && (
              <div className="text-center py-6 text-sm text-muted-foreground">
                All conflicts have been resolved!
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

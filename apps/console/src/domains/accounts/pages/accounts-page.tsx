import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router";
import {
  Building2,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  GripVertical,
  MoreHorizontal,
  Plus,
  Search,
  TriangleAlert,
  Download,
  Tag,
} from "lucide-react";
import { toast } from "sonner";
import {
  useAccounts,
  useCreateAccount,
  useUpdateAccount,
} from "../hooks/use-accounts";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/shared/ui/dialog";
import { Loader } from "@/shared/ui/loader";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/shared/ui/select";
import { useContactOwners } from "@/domains/contacts/hooks/use-contacts";
import { useAuth } from "@/domains/auth/hooks/useAuth";
import { LabelPicker } from "@/shared/components/label-editor";
import { Card, CardContent, CardHeader } from "@/shared/ui/card";
import type { AccountSummary } from "../types/types";

const DEFAULT_ORGANIZATION_LABELS = [
  "Customer",
  "VIP",
];

const emptyForm = {
  name: "",
  labels: [] as string[],
  ownerId: "",
  address: "",
};

type OrganizationColumnId =
  | "name"
  | "address"
  | "owner"
  | "people"
  | "closedDeals"
  | "openDeals"
  | "nextActivity";

const ORGANIZATION_COLUMNS: Record<
  OrganizationColumnId,
  { label: string; width: string }
> = {
  name: { label: "Name", width: "22%" },
  address: { label: "Address", width: "18%" },
  owner: { label: "Owner", width: "14%" },
  people: { label: "People", width: "8%" },
  closedDeals: { label: "Closed deals", width: "10%" },
  openDeals: { label: "Open deals", width: "9%" },
  nextActivity: { label: "Next activity", width: "11%" },
};
const DEFAULT_ORGANIZATION_COLUMN_ORDER = Object.keys(
  ORGANIZATION_COLUMNS,
) as OrganizationColumnId[];

const formatNextActivity = (date: string | null) =>
  date ? new Date(date).toLocaleDateString() : "—";

function renderOrganizationCell(
  organization: AccountSummary,
  columnId: OrganizationColumnId,
) {
  if (columnId === "name") {
    return (
      <Link
        to={`/dashboard/crm/organizations/${organization.id}`}
        className="block truncate font-medium text-foreground hover:text-primary-emphasis hover:underline"
        title={organization.name}
      >
        {organization.name}
      </Link>
    );
  }
  if (columnId === "address") return organization.address || "—";
  if (columnId === "owner") return organization.owner?.name || "Unassigned";
  if (columnId === "people") return organization.contactCount;
  if (columnId === "closedDeals") return organization.closedDeals;
  if (columnId === "openDeals") return organization.openDeals;
  return formatNextActivity(organization.nextActivityAt);
}

export function AccountsPage() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [duplicateSearch, setDuplicateSearch] = useState("");
  const [showDuplicateMatches, setShowDuplicateMatches] = useState(true);
  const [selectedOrganizations, setSelectedOrganizations] = useState<string[]>(
    [],
  );
  const [bulkTagsOpen, setBulkTagsOpen] = useState(false);
  const [bulkTagsInput, setBulkTagsInput] = useState("");
  const [draggedColumn, setDraggedColumn] =
    useState<OrganizationColumnId | null>(null);
  const [columnOrder, setColumnOrder] = useState<OrganizationColumnId[]>(() => {
    try {
      const saved = JSON.parse(
        window.localStorage.getItem("organizations-column-order") || "[]",
      ) as OrganizationColumnId[];
      return saved.length === DEFAULT_ORGANIZATION_COLUMN_ORDER.length &&
        DEFAULT_ORGANIZATION_COLUMN_ORDER.every((id) => saved.includes(id))
        ? saved
        : DEFAULT_ORGANIZATION_COLUMN_ORDER;
    } catch {
      return DEFAULT_ORGANIZATION_COLUMN_ORDER;
    }
  });
  const { data, isLoading } = useAccounts(search, 100);
  const { data: duplicateData } = useAccounts(duplicateSearch, 10, {
    enabled: open && duplicateSearch.length >= 2,
  });
  const { data: ownerOptions = [] } = useContactOwners();
  const createAccount = useCreateAccount();
  const updateAccount = useUpdateAccount();
  const organizations = useMemo(() => data?.accounts || [], [data?.accounts]);
  const duplicateMatches = useMemo(() => {
    const normalizedName = form.name.trim().toLocaleLowerCase();
    if (normalizedName.length < 2) return [];
    return (duplicateData?.accounts || []).filter((organization) =>
      organization.name.toLocaleLowerCase().includes(normalizedName),
    );
  }, [duplicateData?.accounts, form.name]);
  const labelOptions = useMemo(
    () =>
      Array.from(
        new Set([
          ...DEFAULT_ORGANIZATION_LABELS,
          ...organizations.flatMap((organization) => [
            ...(organization.labels || []),
            ...(organization.tags || []),
          ]),
          ...form.labels,
        ]),
      ),
    [form.labels, organizations],
  );

  useEffect(() => {
    window.localStorage.setItem(
      "organizations-column-order",
      JSON.stringify(columnOrder),
    );
  }, [columnOrder]);

  useEffect(() => {
    const timeout = window.setTimeout(
      () => setDuplicateSearch(form.name.trim()),
      250,
    );
    return () => window.clearTimeout(timeout);
  }, [form.name]);

  const openCreateOrganization = () => {
    setForm({ ...emptyForm, ownerId: user?.id || "" });
    setDuplicateSearch("");
    setShowDuplicateMatches(true);
    setOpen(true);
  };

  const moveColumn = (source: OrganizationColumnId, targetIndex: number) => {
    setColumnOrder((current) => {
      const sourceIndex = current.indexOf(source);
      if (sourceIndex < 0) return current;
      const next = [...current];
      next.splice(sourceIndex, 1);
      next.splice(Math.max(0, Math.min(targetIndex, next.length)), 0, source);
      return next;
    });
  };
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    try {
      const created = await createAccount.mutateAsync({
        name: form.name.trim(),
        labels: form.labels,
        ownerId: form.ownerId || null,
        address: form.address.trim(),
      });
      toast.success("Organization created");
      setOpen(false);
      setForm(emptyForm);
      navigate(`/dashboard/crm/organizations/${created._id}`);
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "Failed to create organization",
      );
    }
  };

  const toggleSelectPage = () => {
    const pageIds = organizations.map((organization) => organization.id);
    const allSelected = pageIds.every((id) =>
      selectedOrganizations.includes(id),
    );
    setSelectedOrganizations((current) =>
      allSelected
        ? current.filter((id) => !pageIds.includes(id))
        : [...new Set([...current, ...pageIds])],
    );
  };

  const toggleOrganization = (id: string) => {
    setSelectedOrganizations((current) =>
      current.includes(id)
        ? current.filter((selectedId) => selectedId !== id)
        : [...current, id],
    );
  };

  const exportSelectedOrganizations = () => {
    const selected = organizations.filter((organization) =>
      selectedOrganizations.includes(organization.id),
    );
    if (!selected.length) return;
    const rows = [
      [
        "Name",
        "Address",
        "Website",
        "Industry",
        "Owner",
        "People",
        "Open deals",
        "Closed deals",
        "Tags",
      ],
      ...selected.map((organization) => [
        organization.name,
        organization.address || "",
        organization.website || "",
        organization.industry || "",
        organization.owner?.name || "",
        String(organization.contactCount),
        String(organization.openDeals),
        String(organization.closedDeals),
        (organization.tags || []).join("; "),
      ]),
    ];
    const csv = rows
      .map((row) =>
        row.map((value) => `"${value.replace(/"/g, '""')}"`).join(","),
      )
      .join("\n");
    const url = URL.createObjectURL(
      new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8" }),
    );
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "selected-organizations.csv";
    anchor.click();
    URL.revokeObjectURL(url);
  };

  const addTagsToSelectedOrganizations = async () => {
    const tagsToAdd = bulkTagsInput
      .split(",")
      .map((tag) => tag.trim())
      .filter(Boolean);
    if (!tagsToAdd.length) return;
    try {
      await Promise.all(
        organizations
          .filter((organization) =>
            selectedOrganizations.includes(organization.id),
          )
          .map((organization) =>
            updateAccount.mutateAsync({
              id: organization.id,
              payload: {
                tags: [
                  ...new Set([...(organization.tags || []), ...tagsToAdd]),
                ],
              },
            }),
          ),
      );
      setBulkTagsInput("");
      setBulkTagsOpen(false);
      toast.success("Tags added to selected organizations");
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Failed to add tags",
      );
    }
  };

  return (
    <div className="crm-workspace space-y-4 pb-8">
      <header className="flex flex-col gap-3 border-b border-border/60 pb-4 sm:flex-row sm:items-end sm:justify-between">
        <h1 className="text-[28px] font-semibold leading-tight tracking-[-0.025em]">
          Organizations
        </h1>
        <Button
          size="lg"
          className="w-full cursor-pointer rounded-lg px-4 shadow-sm sm:w-auto"
          onClick={openCreateOrganization}
        >
          <Plus className="mr-1 h-4 w-4" /> New organization
        </Button>
      </header>

      <Card className="min-w-0 gap-0 rounded-xl border border-border/70 bg-transparent py-0 shadow-none ring-0">
        <CardHeader className="space-y-0 border-b border-border/60 p-0">
          <div className="p-3">
            <div className="relative max-w-sm">
              <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search organizations…"
                aria-label="Search organizations"
                className="h-9 pl-9 shadow-none"
              />
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-0 p-0">
          {selectedOrganizations.length > 0 && (
            <div className="m-3 mb-0 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-foreground/[0.03] px-3 py-2.5">
              <div className="flex items-center gap-2 text-sm font-medium">
                <span className="tabular-nums">
                  {selectedOrganizations.length}
                </span>
                selected
              </div>
              <div className="flex flex-wrap gap-2">
                <Button variant="outline" size="sm" onClick={() => setBulkTagsOpen(true)} className="cursor-pointer">
                  <Tag className="h-3.5 w-3.5" /> Add tags
                </Button>
                <Button variant="outline" size="sm" onClick={exportSelectedOrganizations} className="cursor-pointer">
                  <Download className="h-3.5 w-3.5" /> Export
                </Button>
              </div>
            </div>
          )}

          <div className="border-b border-border/60 px-4 py-2 text-xs text-muted-foreground">
            {isLoading ? "Loading organizations…" : organizations.length === 0
              ? "No organizations"
              : `Showing ${organizations.length} of ${data?.total || 0} organizations`}
          </div>

          {isLoading ? (
            <div className="flex justify-center py-16"><Loader size="lg" /></div>
          ) : (
            <>
              <div className="hidden lg:block">
                <table className="w-full table-fixed border-collapse text-sm">
                  <colgroup>
                    <col className="w-11" />
                    {columnOrder.map((columnId, index) => (
                      <col
                        key={columnId}
                        style={
                          index === columnOrder.length - 1
                            ? undefined
                            : { width: ORGANIZATION_COLUMNS[columnId].width }
                        }
                      />
                    ))}
                    <col className="w-12" />
                  </colgroup>
                  <thead className="border-b border-border/60 text-left text-xs text-muted-foreground">
                    <tr>
                      <th scope="col" className="px-3 py-2.5">
                        <input
                          type="checkbox"
                          aria-label="Select all organizations on this page"
                          checked={organizations.length > 0 && organizations.every((organization) => selectedOrganizations.includes(organization.id))}
                          onChange={toggleSelectPage}
                          className="crm-checkbox cursor-pointer"
                        />
                      </th>
                      {columnOrder.map((columnId, index) => (
                        <th
                          key={columnId}
                          scope="col"
                          draggable
                          onDragStart={(event) => {
                            setDraggedColumn(columnId);
                            event.dataTransfer.effectAllowed = "move";
                          }}
                          onDragEnd={() => setDraggedColumn(null)}
                          onDragOver={(event) => {
                            event.preventDefault();
                            event.dataTransfer.dropEffect = "move";
                          }}
                          onDrop={(event) => {
                            event.preventDefault();
                            if (draggedColumn && draggedColumn !== columnId) moveColumn(draggedColumn, index);
                            setDraggedColumn(null);
                          }}
                          className="group relative px-3 py-2.5 font-medium select-none"
                        >
                          <div className="flex min-w-0 items-center gap-1">
                            <GripVertical
                              className="hidden size-3.5 shrink-0 cursor-grab text-muted-foreground/70 group-hover:block group-focus-within:block"
                              aria-hidden="true"
                            />
                            <span className="truncate">{ORGANIZATION_COLUMNS[columnId].label}</span>
                            <span className="ml-auto hidden shrink-0 group-hover:flex group-focus-within:flex">
                              <button type="button" disabled={index === 0} onClick={() => moveColumn(columnId, index - 1)} className="rounded p-0.5 hover:bg-muted disabled:opacity-20" aria-label={`Move ${ORGANIZATION_COLUMNS[columnId].label} left`}>
                                <ChevronLeft className="size-3.5" />
                              </button>
                              <button type="button" disabled={index === columnOrder.length - 1} onClick={() => moveColumn(columnId, index + 1)} className="rounded p-0.5 hover:bg-muted disabled:opacity-20" aria-label={`Move ${ORGANIZATION_COLUMNS[columnId].label} right`}>
                                <ChevronRight className="size-3.5" />
                              </button>
                            </span>
                          </div>
                        </th>
                      ))}
                      <th scope="col" className="px-2 py-2.5"><span className="sr-only">Actions</span></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/60">
                    {organizations.map((organization) => (
                      <tr key={organization.id} className="group transition-colors hover:bg-foreground/[0.02]">
                        <td className="px-3 py-2.5">
                          <input
                            type="checkbox"
                            aria-label={`Select ${organization.name} for bulk actions`}
                            checked={selectedOrganizations.includes(organization.id)}
                            onChange={() => toggleOrganization(organization.id)}
                            className="crm-checkbox cursor-pointer"
                          />
                        </td>
                        {columnOrder.map((columnId) => (
                          <td
                            key={columnId}
                            className={`min-w-0 truncate px-3 py-2.5 text-muted-foreground ${
                              columnId === "people" ||
                              columnId === "closedDeals" ||
                              columnId === "openDeals" ||
                              columnId === "nextActivity"
                                ? "tabular-nums"
                                : ""
                            }`}
                          >
                            {renderOrganizationCell(organization, columnId)}
                          </td>
                        ))}
                        <td className="px-2 py-2.5">
                          <Button variant="ghost" size="icon-xs" aria-label={`View ${organization.name}`} onClick={() => navigate(`/dashboard/crm/organizations/${organization.id}`)} className="text-muted-foreground lg:opacity-0 lg:group-hover:opacity-100 lg:group-focus-within:opacity-100">
                            <MoreHorizontal className="size-4" />
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <table className="w-full table-fixed border-collapse text-sm lg:hidden">
                <colgroup><col className="w-10" /><col /><col className="w-10" /></colgroup>
                <thead className="border-b border-border/60 text-left text-xs text-muted-foreground">
                  <tr>
                    <th scope="col" className="px-3 py-2.5">
                      <input type="checkbox" aria-label="Select all organizations on this page" checked={organizations.length > 0 && organizations.every((organization) => selectedOrganizations.includes(organization.id))} onChange={toggleSelectPage} className="crm-checkbox cursor-pointer" />
                    </th>
                    <th scope="col" className="px-2 py-2.5 font-medium">Organization</th>
                    <th scope="col" className="px-1 py-2.5"><span className="sr-only">Actions</span></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60">
                  {organizations.map((organization) => (
                    <tr key={organization.id} className="group">
                      <td className="px-3 py-3 align-top">
                        <input type="checkbox" aria-label={`Select ${organization.name} for bulk actions`} checked={selectedOrganizations.includes(organization.id)} onChange={() => toggleOrganization(organization.id)} className="crm-checkbox cursor-pointer" />
                      </td>
                      <td className="min-w-0 px-2 py-2.5 align-top">
                        {renderOrganizationCell(organization, "name")}
                        <p className="mt-1 truncate text-xs text-muted-foreground">{organization.address || "No address"}</p>
                        <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
                          <span>{organization.owner?.name || "Unassigned"}</span>
                          <span>{organization.contactCount} people</span>
                          <span>{organization.openDeals} open deals</span>
                          <span>{organization.closedDeals} closed deals</span>
                        </div>
                        {organization.nextActivityAt && <p className="mt-1 text-xs text-muted-foreground">Next activity: {formatNextActivity(organization.nextActivityAt)}</p>}
                      </td>
                      <td className="px-1 py-2.5 align-top">
                        <Button variant="ghost" size="icon-xs" aria-label={`View ${organization.name}`} onClick={() => navigate(`/dashboard/crm/organizations/${organization.id}`)} className="text-muted-foreground">
                          <MoreHorizontal className="size-4" />
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

              {organizations.length === 0 && (
                <div className="m-4 rounded-xl border border-dashed border-border/80 p-8 text-center">
                  <span className="mx-auto mb-4 flex size-11 items-center justify-center rounded-xl bg-foreground/[0.05]">
                    <Building2 className="size-5 text-muted-foreground" />
                  </span>
                  <p className="font-medium">No organizations found</p>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {search ? "No organizations match your search." : "Create the first organization to begin building your CRM."}
                  </p>
                </div>
              )}
            </>
          )}
        </CardContent>
      </Card>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Add organization</DialogTitle>
          </DialogHeader>
          <form onSubmit={submit} className="space-y-3">
            <div className="grid gap-2">
              <Label htmlFor="organization-name">Name</Label>
              <div className="relative">
                <Input
                  id="organization-name"
                  required
                  autoFocus
                  value={form.name}
                  onChange={(event) =>
                    setForm({ ...form, name: event.target.value })
                  }
                  className={duplicateMatches.length ? "pr-9" : undefined}
                />
                {duplicateMatches.length > 0 && (
                  <TriangleAlert className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-amber-500" />
                )}
              </div>
            </div>
            <div className="grid gap-2">
              <Label>Labels</Label>
              <LabelPicker
                value={form.labels.join(", ")}
                options={labelOptions}
                onChange={(value) =>
                  setForm((current) => ({
                    ...current,
                    labels: value
                      .split(",")
                      .map((label) => label.trim())
                      .filter(Boolean),
                  }))
                }
                disabled={createAccount.isPending}
              />
            </div>
            <div className="grid gap-2">
              <Label>Owner</Label>
              <Select
                value={form.ownerId || "unassigned"}
                onValueChange={(ownerId) =>
                  setForm({
                    ...form,
                    ownerId: ownerId === "unassigned" ? "" : ownerId,
                  })
                }
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select owner" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="unassigned">Unassigned</SelectItem>
                  {ownerOptions.map((owner) => (
                    <SelectItem key={owner.id} value={owner.id}>
                      {owner.name}
                      {owner.id === user?.id ? " (You)" : ""}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-2">
              <Label htmlFor="organization-address">Address</Label>
              <Input
                id="organization-address"
                value={form.address}
                onChange={(event) =>
                  setForm({ ...form, address: event.target.value })
                }
              />
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setOpen(false)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={createAccount.isPending || !form.name.trim()}
              >
                {createAccount.isPending ? "Saving…" : "Save"}
              </Button>
            </DialogFooter>
          </form>
          {duplicateMatches.length > 0 && (
            <aside className="absolute left-[calc(100%+12px)] top-16 hidden w-72 overflow-hidden rounded-xl border bg-popover text-popover-foreground shadow-xl sm:block">
              <div className="border-b px-4 py-3 font-semibold">
                Possible duplicate
              </div>
              <div className="divide-y">
                {showDuplicateMatches &&
                  duplicateMatches.slice(0, 5).map((organization) => (
                    <button
                      key={organization.id}
                      type="button"
                      onClick={() =>
                        navigate(
                          `/dashboard/crm/organizations/${organization.id}`,
                        )
                      }
                      className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left text-sm hover:bg-muted"
                    >
                      <span className="truncate font-medium">
                        {organization.name}
                      </span>
                      <ExternalLink className="h-4 w-4 shrink-0 text-muted-foreground" />
                    </button>
                  ))}
              </div>
              <label className="flex cursor-pointer items-center gap-2 border-t px-4 py-3 text-sm">
                <input
                  type="checkbox"
                  checked={showDuplicateMatches}
                  onChange={(event) =>
                    setShowDuplicateMatches(event.target.checked)
                  }
                  className="accent-primary"
                />
                Show matches as I type
              </label>
            </aside>
          )}
        </DialogContent>
      </Dialog>
      <Dialog open={bulkTagsOpen} onOpenChange={setBulkTagsOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Add tags</DialogTitle>
            <DialogDescription>
              Apply comma-separated tags to {selectedOrganizations.length}{" "}
              selected organization(s).
            </DialogDescription>
          </DialogHeader>
          <Input
            autoFocus
            value={bulkTagsInput}
            onChange={(event) => setBulkTagsInput(event.target.value)}
            placeholder="Customer, VIP"
          />
          <DialogFooter>
            <Button variant="outline" onClick={() => setBulkTagsOpen(false)}>
              Cancel
            </Button>
            <Button
              onClick={() => void addTagsToSelectedOrganizations()}
              disabled={!bulkTagsInput.trim() || updateAccount.isPending}
            >
              Add tags
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

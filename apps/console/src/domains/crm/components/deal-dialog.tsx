import {
  useEffect,
  useMemo,
  useState,
  type FocusEvent,
  type FormEvent,
} from "react";
import {
  Briefcase,
  Building2,
  Check,
  Loader2,
  Mail,
  Phone,
  Plus,
  Sparkles,
  UserCheck,
  UserPlus,
  UserRound,
  X,
} from "lucide-react";
import { toast } from "sonner";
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
import { LabelPicker } from "@/shared/components/label-editor";
import type {
  ContactListItem,
  ContactMethodType,
  ContactOwner,
} from "@/domains/contacts/types/types";
import {
  useContactsPage,
  useCreateContact,
} from "@/domains/contacts/hooks/use-contacts";
import { useAccounts } from "@/domains/accounts/hooks/use-accounts";
import {
  useCreateCrmRecord,
  useUpdateCrmRecord,
} from "../hooks/use-crm-records";
import type {
  CreateCrmRecordPayload,
  CrmRecord,
  PipelineStage,
} from "../types/types";

interface DealDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialStage?: string;
  stages: PipelineStage[];
  owners: ContactOwner[];
  deal?: CrmRecord;
}

const emptyForm: CreateCrmRecordPayload = {
  contactId: "",
  primaryContactId: null,
  accountId: null,
  title: "",
  company: "",
  value: 0,
  currency: "INR",
  stage: "",
  labels: [],
  ownerId: null,
  expectedCloseAt: null,
  nextAction: "",
  customFields: {},
};
const methodTypes: ContactMethodType[] = ["work", "mobile", "home", "other"];

export function DealDialog({
  open,
  onOpenChange,
  initialStage,
  stages,
  owners,
  deal,
}: DealDialogProps) {
  const isEditing = Boolean(deal);
  const createDeal = useCreateCrmRecord();
  const updateDeal = useUpdateCrmRecord();
  const createContact = useCreateContact();
  const { data: accountsData } = useAccounts("", 100);
  const [form, setForm] = useState<CreateCrmRecordPayload>(emptyForm);
  const [contactPickerOpen, setContactPickerOpen] = useState(false);
  const [contactSearch, setContactSearch] = useState("");
  const [debouncedContactSearch, setDebouncedContactSearch] = useState("");
  const [selectedContact, setSelectedContact] =
    useState<ContactListItem | null>(null);
  const [creatingContact, setCreatingContact] = useState(false);
  const [phone, setPhone] = useState("");
  const [phoneType, setPhoneType] = useState<ContactMethodType>("work");
  const [email, setEmail] = useState("");
  const [emailType, setEmailType] = useState<ContactMethodType>("work");

  const { data: contactResults, isFetching: contactsLoading } = useContactsPage(
    { search: debouncedContactSearch, page: 1, limit: 10, sort: "name" },
    {
      enabled:
        open && contactPickerOpen && debouncedContactSearch.trim().length > 0,
    },
  );
  const labelOptions = useMemo(
    () =>
      Array.from(
        new Set([
          "Customer",
          "VIP",
          ...(accountsData?.accounts || []).flatMap((account) => [
            ...(account.labels || []),
            ...(account.tags || []),
          ]),
          ...(form.labels || []),
        ]),
      ),
    [accountsData?.accounts, form.labels],
  );

  useEffect(() => {
    const timeout = window.setTimeout(
      () => setDebouncedContactSearch(contactSearch.trim()),
      250,
    );
    return () => window.clearTimeout(timeout);
  }, [contactSearch]);

  useEffect(() => {
    if (!open) return;
    const firstOpen = stages.find((stage) => stage.type === "open");
    const timeout = window.setTimeout(() => {
      setContactPickerOpen(false);
      setCreatingContact(false);
      setSelectedContact(null);
      setContactSearch(deal?.contact?.name || "");
      setPhone(deal?.contact?.phone || "");
      setEmail(deal?.contact?.email || "");
      setPhoneType("work");
      setEmailType("work");
      setForm(
        deal
          ? {
              contactId: deal.contact?.id || "",
              primaryContactId: deal.contact?.id || null,
              accountId: deal.account?.id || null,
              title: deal.title,
              company: deal.company || deal.account?.name || "",
              value: deal.value,
              currency: deal.currency,
              stage: deal.stage,
              labels: deal.labels || [],
              ownerId: deal.owner?.id || null,
              expectedCloseAt: deal.expectedCloseAt?.slice(0, 10) || null,
              nextAction: deal.nextAction || "",
              customFields: deal.customFields || {},
            }
          : {
              ...emptyForm,
              stage: initialStage || firstOpen?.id || stages[0]?.id || "",
            },
      );
    }, 0);
    return () => window.clearTimeout(timeout);
  }, [initialStage, open, deal, stages]);

  const selectContact = (contact: ContactListItem) => {
    const organizationName = contact.account?.name || contact.company || "";
    setSelectedContact(contact);
    setCreatingContact(false);
    setContactSearch(contact.name);
    setPhone(contact.phone || contact.phones?.[0]?.value || "");
    setEmail(contact.email || contact.emails?.[0]?.value || "");
    setPhoneType(contact.phones?.[0]?.type || "work");
    setEmailType(contact.emails?.[0]?.type || "work");
    setContactPickerOpen(false);
    setForm((current) => ({
      ...current,
      contactId: contact.id,
      primaryContactId: contact.id,
      accountId: contact.account?.id || current.accountId,
      company: organizationName || current.company,
      title: current.title || organizationName || contact.name,
      ownerId: contact.owner?.id || current.ownerId,
    }));
  };
  const closeContactPickerOnBlur = (event: FocusEvent<HTMLDivElement>) => {
    if (!event.currentTarget.contains(event.relatedTarget as Node | null))
      setContactPickerOpen(false);
  };
  const chooseNewContact = () => {
    setSelectedContact(null);
    setCreatingContact(true);
    setContactPickerOpen(false);
    setForm((current) => ({
      ...current,
      contactId: null,
      primaryContactId: null,
      title: current.title || current.company || contactSearch.trim(),
    }));
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    try {
      let contactId = form.primaryContactId || form.contactId || null;
      if (!isEditing && creatingContact && contactSearch.trim()) {
        const created = await createContact.mutateAsync({
          name: contactSearch.trim(),
          email: email.trim(),
          phone: phone.trim(),
          emails: email.trim()
            ? [{ value: email.trim(), type: emailType }]
            : [],
          phones: phone.trim()
            ? [{ value: phone.trim(), type: phoneType }]
            : [],
          accountId: form.accountId || null,
          company: form.company || "",
          ownerId: form.ownerId || null,
          acquisitionSource: "manual",
        });
        contactId = created.id || created._id;
      }
      const expectedCloseAt = form.expectedCloseAt
        ? new Date(form.expectedCloseAt).toISOString()
        : null;
      const payload = {
        ...form,
        contactId,
        primaryContactId: contactId,
        expectedCloseAt,
      };
      if (deal) {
        await updateDeal.mutateAsync({
          id: deal.id,
          title: payload.title,
          company: payload.company,
          accountId: payload.accountId,
          primaryContactId: payload.primaryContactId,
          value: payload.value,
          currency: payload.currency,
          labels: payload.labels,
          ownerId: payload.ownerId,
          expectedCloseAt,
          nextAction: payload.nextAction,
          customFields: payload.customFields,
        });
        toast.success("Deal updated");
      } else {
        await createDeal.mutateAsync(payload);
        toast.success("Deal created");
      }
      onOpenChange(false);
    } catch (error: unknown) {
      toast.error(
        error instanceof Error
          ? error.message
          : `Failed to ${isEditing ? "update" : "create"} deal`,
      );
    }
  };

  const saving =
    createDeal.isPending || updateDeal.isPending || createContact.isPending;
  const selectedStageIndex = stages.findIndex(
    (stage) => stage.id === form.stage,
  );
  const hasLinkedContact = Boolean(selectedContact || form.contactId);
  const canSubmit =
    !saving &&
    Boolean(form.title.trim()) &&
    Boolean(form.stage) &&
    Boolean(form.accountId || form.contactId || creatingContact);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="gap-0 overflow-visible rounded-xl border-border/80 bg-card p-0 shadow-xl sm:max-w-[820px]">
        <DialogHeader className="rounded-t-xl border-b border-border/60 bg-card px-6 py-4">
          <div className="flex items-center justify-between gap-3 pr-8 text-left">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-border/80 bg-muted/60 text-primary-emphasis">
                <Briefcase className="h-5 w-5" />
              </div>
              <div className="space-y-1">
                <DialogTitle>{isEditing ? "Edit deal" : "Add deal"}</DialogTitle>
                <DialogDescription>
                  {isEditing
                    ? "Update deal details, value, and ownership."
                    : "Create a new deal and link it to a contact or organization."}
                </DialogDescription>
              </div>
            </div>
            <span className="hidden rounded-md border border-border/80 bg-muted/50 px-2.5 py-1 text-xs font-medium text-muted-foreground sm:inline-flex">
              Sales pipeline
            </span>
          </div>
        </DialogHeader>

        <form onSubmit={submit} className="flex flex-col">
          <div className="space-y-4 px-6 py-5">
            <div className="grid gap-x-6 gap-y-4 sm:grid-cols-2">
              {/* Title */}
              <div className="space-y-1.5">
                <Label htmlFor="deal-title">
                  Title <span className="text-destructive">*</span>
                </Label>
                <div className="relative">
                  <Briefcase className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    id="deal-title"
                    required
                    autoFocus={!isEditing}
                    value={form.title}
                    onChange={(event) =>
                      setForm((current) => ({
                        ...current,
                        title: event.target.value,
                      }))
                    }
                    placeholder="e.g. Acme Corp Annual Plan"
                    disabled={saving}
                    className="h-9 bg-background pl-9 shadow-none"
                  />
                </div>
              </div>

              {/* Value & Currency */}
              <div className="space-y-1.5">
                <Label htmlFor="deal-value">Value</Label>
                <div className="grid grid-cols-[minmax(0,1fr)_116px] gap-2">
                  <Input
                    id="deal-value"
                    type="number"
                    min="0"
                    value={form.value || ""}
                    onChange={(event) =>
                      setForm((current) => ({
                        ...current,
                        value: Number(event.target.value),
                      }))
                    }
                    placeholder="0"
                    disabled={saving}
                    className="h-9 bg-background shadow-none"
                  />
                  <Select
                    value={form.currency}
                    onValueChange={(currency) =>
                      setForm((current) => ({
                        ...current,
                        currency: currency as CrmRecord["currency"],
                      }))
                    }
                    disabled={saving}
                  >
                    <SelectTrigger className="h-9 bg-background shadow-none">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="INR">INR (₹)</SelectItem>
                      <SelectItem value="USD">USD ($)</SelectItem>
                      <SelectItem value="EUR">EUR (€)</SelectItem>
                      <SelectItem value="GBP">GBP (£)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              {/* Pipeline stage (full width) */}
              <div className="space-y-1.5 sm:col-span-2">
                <div className="flex items-center justify-between gap-2">
                  <Label>
                    Pipeline stage <span className="text-destructive">*</span>
                  </Label>
                  {isEditing && (
                    <span className="text-xs text-muted-foreground">
                      Stage is updated from the pipeline board
                    </span>
                  )}
                </div>
                <div className="overflow-hidden rounded-lg border border-input bg-muted/20 p-1">
                  <div className="flex w-full items-center">
                    {stages.map((stage, index) => (
                      <button
                        key={stage.id}
                        type="button"
                        disabled={isEditing || saving}
                        onClick={() =>
                          setForm((current) => ({
                            ...current,
                            stage: stage.id,
                          }))
                        }
                        style={{
                          clipPath:
                            index === 0
                              ? "polygon(0 0, calc(100% - 10px) 0, 100% 50%, calc(100% - 10px) 100%, 0 100%)"
                              : "polygon(0 0, calc(100% - 10px) 0, 100% 50%, calc(100% - 10px) 100%, 0 100%, 10px 50%)",
                        }}
                        className={`relative min-w-0 flex-1 cursor-pointer whitespace-nowrap py-2 pl-3.5 pr-4 text-center text-xs font-medium transition-colors first:pl-2.5 disabled:cursor-default ${index > 0 ? "-ml-2" : ""} ${
                          index === selectedStageIndex
                            ? "z-20 bg-primary text-primary-foreground"
                            : index < selectedStageIndex
                              ? "z-10 bg-primary/15 text-primary-emphasis hover:bg-primary/25"
                              : "bg-muted/80 text-muted-foreground hover:bg-muted hover:text-foreground"
                        }`}
                      >
                        <span className="block truncate">{stage.label}</span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Contact person */}
              <div className="space-y-1.5" onBlur={closeContactPickerOnBlur}>
                <Label htmlFor="deal-contact">Contact person</Label>
                <div className="relative">
                  <UserRound className="pointer-events-none absolute left-3 top-1/2 z-10 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    id="deal-contact"
                    value={contactSearch}
                    onFocus={() =>
                      setContactPickerOpen(Boolean(contactSearch.trim()))
                    }
                    onChange={(event) => {
                      setContactSearch(event.target.value);
                      setSelectedContact(null);
                      setCreatingContact(false);
                      setForm((current) => ({
                        ...current,
                        contactId: null,
                        primaryContactId: null,
                      }));
                      setContactPickerOpen(Boolean(event.target.value.trim()));
                    }}
                    placeholder="Search or add contact"
                    disabled={saving}
                    className="h-9 bg-background pl-9 pr-20 shadow-none"
                  />
                  <div className="absolute right-2 top-1/2 flex -translate-y-1/2 items-center gap-1">
                    {hasLinkedContact && (
                      <>
                        <span className="rounded bg-emerald-500/12 px-1.5 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                          Linked
                        </span>
                        <button
                          type="button"
                          aria-label="Clear contact"
                          onMouseDown={(event) => event.preventDefault()}
                          onClick={() => {
                            setSelectedContact(null);
                            setCreatingContact(false);
                            setContactSearch("");
                            setPhone("");
                            setEmail("");
                            setForm((current) => ({
                              ...current,
                              contactId: null,
                              primaryContactId: null,
                            }));
                          }}
                          className="cursor-pointer rounded-sm p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </>
                    )}
                    {!isEditing && !hasLinkedContact && contactSearch.trim() && (
                      <span className="inline-flex items-center gap-1 rounded bg-primary/10 px-1.5 py-0.5 text-[11px] font-semibold text-primary-emphasis">
                        <Sparkles className="h-3 w-3" />
                        New
                      </span>
                    )}
                  </div>

                  {contactPickerOpen && contactSearch.trim() && (
                    <div className="absolute left-0 right-0 top-full z-50 mt-1.5 overflow-hidden rounded-lg border border-border bg-popover shadow-xl">
                      <div className="max-h-52 overflow-y-auto p-1">
                        {contactsLoading ||
                        debouncedContactSearch !== contactSearch.trim() ? (
                          <div className="flex items-center justify-center gap-2 py-5 text-sm text-muted-foreground">
                            <Loader2 className="h-4 w-4 animate-spin" />
                            Searching contacts…
                          </div>
                        ) : contactResults?.contacts.length ? (
                          contactResults.contacts.map((contact) => (
                            <button
                              key={contact.id}
                              type="button"
                              onClick={() => selectContact(contact)}
                              className="flex w-full cursor-pointer items-center gap-2.5 rounded-md px-3 py-2 text-left hover:bg-muted"
                            >
                              <Check
                                className={`h-4 w-4 shrink-0 text-primary-emphasis ${
                                  form.contactId === contact.id
                                    ? "opacity-100"
                                    : "opacity-0"
                                }`}
                              />
                              <span className="min-w-0">
                                <span className="block truncate text-sm font-medium text-foreground">
                                  {contact.name}
                                </span>
                                <span className="block truncate text-xs text-muted-foreground">
                                  {contact.email ||
                                    contact.phone ||
                                    contact.company ||
                                    "No contact details"}
                                </span>
                              </span>
                            </button>
                          ))
                        ) : (
                          <p className="px-3 py-4 text-center text-sm text-muted-foreground">
                            No contacts found
                          </p>
                        )}
                      </div>
                      {contactSearch.trim() && (
                        <button
                          type="button"
                          onClick={chooseNewContact}
                          className="flex w-full cursor-pointer items-center gap-2 border-t border-border/60 px-3.5 py-2.5 text-left text-sm font-medium text-primary-emphasis hover:bg-muted"
                        >
                          <Plus className="h-4 w-4 shrink-0" />
                          <span>
                            Add &ldquo;{contactSearch.trim()}&rdquo; as new
                            contact
                          </span>
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>

              {/* Organization */}
              <div className="space-y-1.5">
                <Label>Organization</Label>
                <Select
                  value={form.accountId || "none"}
                  onValueChange={(value) => {
                    const accountId = value === "none" ? null : value;
                    const account = accountsData?.accounts.find(
                      (item) => item.id === accountId,
                    );
                    setForm((current) => ({
                      ...current,
                      accountId,
                      company: account?.name || "",
                      title: current.title || account?.name || "",
                      ownerId: current.ownerId || account?.owner?.id || null,
                    }));
                  }}
                  disabled={saving}
                >
                  <SelectTrigger className="h-9 bg-background shadow-none">
                    <div className="flex min-w-0 flex-1 items-center gap-2 [&>span]:truncate">
                      <Building2 className="h-4 w-4 shrink-0 text-muted-foreground" />
                      <SelectValue placeholder="Select organization" />
                    </div>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">No organization</SelectItem>
                    {(accountsData?.accounts || []).map((account) => (
                      <SelectItem key={account.id} value={account.id}>
                        {account.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {/* Email */}
              <div className="space-y-1.5">
                <Label htmlFor="deal-contact-email">Email</Label>
                <div className="grid grid-cols-[minmax(0,1fr)_108px] gap-2">
                  <div className="relative">
                    <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                    <Input
                      id="deal-contact-email"
                      type="email"
                      value={email}
                      onChange={(event) => setEmail(event.target.value)}
                      placeholder="Email address"
                      disabled={saving}
                      className="h-9 bg-background pl-9 shadow-none"
                    />
                  </div>
                  <Select
                    value={emailType}
                    onValueChange={(value) =>
                      setEmailType(value as ContactMethodType)
                    }
                    disabled={saving}
                  >
                    <SelectTrigger className="h-9 bg-background shadow-none">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {methodTypes.map((type) => (
                        <SelectItem key={type} value={type}>
                          {type[0].toUpperCase() + type.slice(1)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              {/* Phone */}
              <div className="space-y-1.5">
                <Label htmlFor="deal-contact-phone">Phone</Label>
                <div className="grid grid-cols-[minmax(0,1fr)_108px] gap-2">
                  <div className="relative">
                    <Phone className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                    <Input
                      id="deal-contact-phone"
                      type="tel"
                      value={phone}
                      onChange={(event) => setPhone(event.target.value)}
                      placeholder="Phone number"
                      disabled={saving}
                      className="h-9 bg-background pl-9 shadow-none"
                    />
                  </div>
                  <Select
                    value={phoneType}
                    onValueChange={(value) =>
                      setPhoneType(value as ContactMethodType)
                    }
                    disabled={saving}
                  >
                    <SelectTrigger className="h-9 bg-background shadow-none">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {methodTypes.map((type) => (
                        <SelectItem key={type} value={type}>
                          {type[0].toUpperCase() + type.slice(1)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              {/* Owner */}
              <div className="space-y-1.5">
                <Label>Owner</Label>
                <Select
                  value={form.ownerId || "none"}
                  onValueChange={(value) =>
                    setForm((current) => ({
                      ...current,
                      ownerId: value === "none" ? null : value,
                    }))
                  }
                  disabled={saving}
                >
                  <SelectTrigger className="h-9 bg-background shadow-none">
                    <div className="flex min-w-0 flex-1 items-center gap-2 [&>span]:truncate">
                      <UserCheck className="h-4 w-4 shrink-0 text-muted-foreground" />
                      <SelectValue />
                    </div>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">Unassigned</SelectItem>
                    {owners.map((owner) => (
                      <SelectItem key={owner.id} value={owner.id}>
                        {owner.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {/* Expected close date */}
              <div className="space-y-1.5">
                <Label htmlFor="deal-close-date">Expected close date</Label>
                <Input
                  id="deal-close-date"
                  type="date"
                  value={form.expectedCloseAt || ""}
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      expectedCloseAt: event.target.value || null,
                    }))
                  }
                  disabled={saving}
                  className="h-9 bg-background shadow-none"
                />
              </div>

              {/* Labels */}
              <div className="space-y-1.5">
                <Label>Labels</Label>
                <LabelPicker
                  value={(form.labels || []).join(", ")}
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
                  disabled={saving}
                />
              </div>

              {/* Next action */}
              <div className="space-y-1.5">
                <Label htmlFor="deal-next-action">Next action</Label>
                <Input
                  id="deal-next-action"
                  value={form.nextAction || ""}
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      nextAction: event.target.value,
                    }))
                  }
                  placeholder="Schedule product demo"
                  disabled={saving}
                  className="h-9 bg-background shadow-none"
                />
              </div>
            </div>
          </div>

          <DialogFooter className="flex flex-col-reverse gap-2 rounded-b-xl border-t border-border/60 bg-muted/20 px-6 py-3.5 sm:flex-row sm:items-center sm:justify-between">
            <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
              {creatingContact && contactSearch.trim() ? (
                <>
                  <UserPlus className="h-4 w-4 shrink-0 text-primary-emphasis" />
                  <span>
                    Will create contact &ldquo;{contactSearch.trim()}&rdquo;
                  </span>
                </>
              ) : !form.accountId && !form.contactId ? (
                <span>Link a contact or organization to save</span>
              ) : (
                <span>Fields marked * are required</span>
              )}
            </p>
            <div className="flex items-center justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => onOpenChange(false)}
                disabled={saving}
                className="cursor-pointer"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={!canSubmit}
                className="cursor-pointer"
              >
                {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                {saving
                  ? "Saving…"
                  : isEditing
                    ? "Save changes"
                    : "Create deal"}
              </Button>
            </div>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

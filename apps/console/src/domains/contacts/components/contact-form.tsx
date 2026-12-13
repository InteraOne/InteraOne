import { useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DialogFooter,
} from "@/shared/ui/dialog";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/shared/ui/select";
import {
  Building2,
  Check,
  Edit2,
  Loader2,
  Mail,
  Phone,
  Plus,
  Sparkles,
  User,
  UserCheck,
  UserPlus,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { useContactOwners, useContactTags, useContactFieldDefinitions, useUpdateContact } from "../hooks/use-contacts";
import { useUpdateContactAssociation } from "@/domains/conversation/hooks";
import {
  useAccounts,
  useCreateAccount,
} from "@/domains/accounts/hooks/use-accounts";
import { accountsApi } from "@/domains/accounts/api/accounts.api";
import type {
  ContactAcquisitionSource,
  ContactChannel,
  ContactLifecycleStage,
  ContactMethod,
  ContactMethodType,
  ContactWritePayload,
  ContactFieldDefinition,
} from "../types/types";
import { InlineCustomFields } from "@/domains/crm/components/inline-custom-fields";
import { LabelPicker } from "@/shared/components/label-editor";

type ContactFormPayload = ContactWritePayload & {
  name: string;
  tags: string[];
};

const toLocalDateTime = (value?: string | null) => {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const offset = date.getTimezoneOffset() * 60_000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 16);
};

const LIFECYCLE_STAGES: ReadonlyArray<{
  value: ContactLifecycleStage;
  label: string;
  dot: string;
}> = [
  { value: "new", label: "New", dot: "bg-muted-foreground/60" },
  { value: "prospect", label: "Prospect", dot: "bg-blue-500" },
  { value: "customer", label: "Customer", dot: "bg-emerald-500" },
  { value: "churned", label: "Churned", dot: "bg-destructive" },
];

interface ContactMethodSectionProps {
  label: string;
  kind: "email" | "phone";
  rows: ContactMethod[];
  onChange: React.Dispatch<React.SetStateAction<ContactMethod[]>>;
  types: readonly ContactMethodType[];
  placeholder: string;
  addLabel: string;
  disabled: boolean;
}

function ContactMethodSection({
  label,
  kind,
  rows,
  onChange,
  types,
  placeholder,
  addLabel,
  disabled,
}: ContactMethodSectionProps) {
  const Icon = kind === "email" ? Mail : Phone;

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <Label>{label}</Label>
        <button
          type="button"
          onClick={() =>
            onChange((current) => [...current, { value: "", type: "work" }])
          }
          disabled={disabled || rows.length >= 10}
          className="inline-flex cursor-pointer items-center gap-1 rounded px-1.5 py-0.5 text-sm font-medium text-primary-emphasis transition-colors hover:bg-muted disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Plus className="h-3.5 w-3.5" />
          {addLabel}
        </button>
      </div>

      <div className="space-y-2">
        {rows.map((row, index) => (
          <div
            key={`${kind}-${index}`}
            className={`grid items-center gap-2 ${
              rows.length > 1
                ? "grid-cols-[minmax(0,1fr)_108px_32px]"
                : "grid-cols-[minmax(0,1fr)_108px]"
            }`}
          >
            <div className="relative">
              <Icon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                type={kind === "email" ? "email" : "tel"}
                value={row.value}
                onChange={(event) =>
                  onChange((current) =>
                    current.map((item, itemIndex) =>
                      itemIndex === index
                        ? { ...item, value: event.target.value }
                        : item,
                    ),
                  )
                }
                placeholder={placeholder}
                disabled={disabled}
                className="h-9 bg-background pl-9 shadow-none"
              />
            </div>

            <Select
              value={row.type}
              onValueChange={(value) =>
                onChange((current) =>
                  current.map((item, itemIndex) =>
                    itemIndex === index
                      ? { ...item, type: value as ContactMethodType }
                      : item,
                  ),
                )
              }
              disabled={disabled}
            >
              <SelectTrigger className="h-9 bg-background px-3 text-sm shadow-none">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {types.map((type) => (
                  <SelectItem key={type} value={type}>
                    {type[0].toUpperCase() + type.slice(1)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            {rows.length > 1 && (
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                onClick={() =>
                  onChange((current) =>
                    current.filter((_, itemIndex) => itemIndex !== index),
                  )
                }
                disabled={disabled}
                aria-label={`Remove ${kind}`}
                className="h-8 w-8 cursor-pointer text-muted-foreground hover:text-destructive"
              >
                <X className="h-4 w-4" />
              </Button>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

interface ContactFormProps {
  mode: "create" | "update";
  initialValues?: {
    name?: string;
    email?: string;
    phone?: string;
    emails?: ContactMethod[];
    phones?: ContactMethod[];
    company?: string;
    accountId?: string | null;
    tags?: string[];
    lifecycleStage?: ContactLifecycleStage;
    ownerId?: string | null;
    acquisitionSource?: ContactAcquisitionSource;
    preferredChannel?: ContactChannel | null;
    nextFollowUpAt?: string | null;
    customFields?: Record<string, unknown>;
  };
  onSubmit: (payload: ContactFormPayload) => void | Promise<void>;
  onCancel: () => void;
  tagOptions: string[];
  fieldDefinitions?: ContactFieldDefinition[];
  loading?: boolean;
  ownerOptions?: Array<{ id: string; name: string }>;
}

export function ContactForm({
  mode,
  initialValues,
  onSubmit,
  onCancel,
  tagOptions,
  fieldDefinitions = [],
  loading = false,
  ownerOptions = [],
}: ContactFormProps) {
  const [name, setName] = useState(initialValues?.name || "");
  const [email, setEmail] = useState(initialValues?.email || "");
  const [phone, setPhone] = useState(initialValues?.phone || "");
  const [phoneRows, setPhoneRows] = useState<ContactMethod[]>(
    initialValues?.phones?.length
      ? initialValues.phones
      : [{ value: initialValues?.phone || "", type: "work" }],
  );
  const [emailRows, setEmailRows] = useState<ContactMethod[]>(
    initialValues?.emails?.length
      ? initialValues.emails
      : [{ value: initialValues?.email || "", type: "work" }],
  );
  const [company, setCompany] = useState(initialValues?.company || "");
  const [accountId, setAccountId] = useState(initialValues?.accountId || "");
  const [organizationOpen, setOrganizationOpen] = useState(false);
  const { data: accountsData, isFetching: organizationsLoading } = useAccounts(
    mode === "create" ? company : "",
    100,
  );
  const createAccount = useCreateAccount();
  const [tags, setTags] = useState<string[]>(initialValues?.tags || []);
  const [lifecycleStage, setLifecycleStage] = useState<ContactLifecycleStage>(
    initialValues?.lifecycleStage || "new",
  );
  const [ownerId, setOwnerId] = useState(initialValues?.ownerId || "");
  const [acquisitionSource, setAcquisitionSource] =
    useState<ContactAcquisitionSource>(
      initialValues?.acquisitionSource || "manual",
    );
  const [preferredChannel, setPreferredChannel] = useState<ContactChannel | "">(
    initialValues?.preferredChannel || "",
  );
  const [nextFollowUpAt, setNextFollowUpAt] = useState(
    toLocalDateTime(initialValues?.nextFollowUpAt),
  );
  const [customFields, setCustomFields] = useState<Record<string, unknown>>(
    initialValues?.customFields || {},
  );
  const isSubmitting = loading || createAccount.isPending;
  const organizationMatches = (accountsData?.accounts || []).filter(
    (account, index, accounts) =>
      accounts.findIndex(
        (candidate) =>
          candidate.name.trim().toLocaleLowerCase() ===
          account.name.trim().toLocaleLowerCase(),
      ) === index,
  );
  const exactOrganization = organizationMatches.find(
    (account) =>
      account.name.trim().toLocaleLowerCase() ===
      company.trim().toLocaleLowerCase(),
  );
  const willCreateNewOrg = Boolean(
    mode === "create" && company.trim() && !accountId && !exactOrganization,
  );
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    let resolvedAccountId = accountId;
    let resolvedCompany = company.trim();
    if (mode === "create" && resolvedCompany && !resolvedAccountId) {
      try {
        const latest = await accountsApi.list(resolvedCompany, 100);
        const existing = latest.accounts.find(
          (account) =>
            account.name.trim().toLocaleLowerCase() ===
            resolvedCompany.toLocaleLowerCase(),
        );
        if (existing) {
          resolvedAccountId = existing.id;
          resolvedCompany = existing.name;
        } else {
          const created = await createAccount.mutateAsync({
            name: resolvedCompany,
          });
          resolvedAccountId = created._id;
          toast.success("New organization created");
        }
      } catch (error) {
        toast.error(
          error instanceof Error
            ? error.message
            : "Could not create organization",
        );
        return;
      }
    }
    await onSubmit({
      name: name.trim(),
      email:
        (mode === "create" ? emailRows[0]?.value || "" : email).trim() ||
        undefined,
      phone:
        (mode === "create" ? phoneRows[0]?.value || "" : phone).trim() ||
        undefined,
      emails:
        mode === "create"
          ? emailRows
              .map((item) => ({ ...item, value: item.value.trim() }))
              .filter((item) => item.value)
          : undefined,
      phones:
        mode === "create"
          ? phoneRows
              .map((item) => ({ ...item, value: item.value.trim() }))
              .filter((item) => item.value)
          : undefined,
      company: resolvedCompany || undefined,
      accountId: resolvedAccountId || null,
      tags: Array.from(new Set(tags)),
      lifecycleStage,
      ownerId: ownerId || null,
      acquisitionSource,
      preferredChannel: preferredChannel || null,
      nextFollowUpAt: nextFollowUpAt
        ? new Date(nextFollowUpAt).toISOString()
        : null,
      customFields: {
        ...customFields,
        ...Object.fromEntries(fieldDefinitions.filter((field) => field.type === "boolean" && customFields[field.key] === undefined).map((field) => [field.key, false])),
      },
    });
  };

  const customFieldsSection = fieldDefinitions.length > 0 && (
    <section className="space-y-3 border-t border-border/60 pt-4">
      <h3 className="text-sm font-semibold">Custom fields</h3>
      <div className="grid gap-4 sm:grid-cols-2">
        {fieldDefinitions.map((field) => {
          const value = customFields[field.key];
          const setValue = (next: unknown) =>
            setCustomFields((current) => ({ ...current, [field.key]: next }));
          return (
            <div key={field.key} className="grid gap-1.5">
              <Label htmlFor={`contact-field-${field.key}`}>
                {field.label}
                {field.required ? (
                  <span className="text-destructive"> *</span>
                ) : null}
              </Label>
              {field.type === "select" ? (
                <Select
                  value={String(value ?? "unset")}
                  onValueChange={(next) =>
                    setValue(next === "unset" ? null : next)
                  }
                  disabled={isSubmitting}
                >
                  <SelectTrigger
                    id={`contact-field-${field.key}`}
                    className="h-9 bg-background shadow-none"
                  >
                    <SelectValue placeholder="Select value" />
                  </SelectTrigger>
                  <SelectContent>
                    {!field.required && (
                      <SelectItem value="unset">Not set</SelectItem>
                    )}
                    {field.options.map((option) => (
                      <SelectItem key={option} value={option}>
                        {option}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              ) : field.type === "boolean" ? (
                <label className="flex h-9 cursor-pointer items-center gap-2.5 rounded-lg border border-input bg-background px-3 text-sm">
                  <input
                    id={`contact-field-${field.key}`}
                    type="checkbox"
                    className="crm-checkbox"
                    checked={value === true}
                    onChange={(event) => setValue(event.target.checked)}
                    disabled={isSubmitting}
                  />
                  <span>{value === true ? "Yes" : "No"}</span>
                </label>
              ) : (
                <Input
                  id={`contact-field-${field.key}`}
                  type={
                    field.type === "number"
                      ? "number"
                      : field.type === "date"
                        ? "date"
                        : "text"
                  }
                  value={
                    value === null || value === undefined ? "" : String(value)
                  }
                  onChange={(event) =>
                    setValue(
                      event.target.value === ""
                        ? null
                        : field.type === "number"
                          ? Number(event.target.value)
                          : event.target.value,
                    )
                  }
                  maxLength={field.type === "text" ? 500 : undefined}
                  required={field.required}
                  disabled={isSubmitting}
                  className="h-9 bg-background shadow-none"
                />
              )}
            </div>
          );
        })}
      </div>
    </section>
  );

  return (
    <form
      onSubmit={handleSubmit}
      className={mode === "create" ? "flex flex-col" : "space-y-5"}
    >
      {mode === "create" ? (
        <div className="space-y-4 px-6 py-5">
          <div className="grid gap-x-6 gap-y-4 sm:grid-cols-2">
            {/* Full name */}
            <div className="space-y-1.5">
              <Label htmlFor="contact-name">
                Name <span className="text-destructive">*</span>
              </Label>
              <div className="relative">
                <User className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  id="contact-name"
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  placeholder="Enter name"
                  required
                  disabled={isSubmitting}
                  autoFocus
                  className="h-9 bg-background pl-9 shadow-none"
                />
              </div>
            </div>

            {/* Organization */}
            <div className="relative space-y-1.5">
              <Label htmlFor="contact-organization">Organization</Label>
              <div className="relative">
                <Building2 className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  id="contact-organization"
                  value={company}
                  onFocus={() => setOrganizationOpen(true)}
                  onBlur={() =>
                    window.setTimeout(() => setOrganizationOpen(false), 150)
                  }
                  onChange={(event) => {
                    setCompany(event.target.value);
                    setAccountId("");
                    setOrganizationOpen(true);
                  }}
                  placeholder="Search or add organization"
                  disabled={isSubmitting}
                  className="h-9 bg-background pl-9 pr-20 shadow-none"
                />
                <div className="absolute right-2 top-1/2 flex -translate-y-1/2 items-center gap-1">
                  {accountId && (
                    <>
                      <span className="rounded bg-emerald-500/12 px-1.5 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                        Linked
                      </span>
                      <button
                        type="button"
                        aria-label="Clear organization"
                        onMouseDown={(event) => event.preventDefault()}
                        onClick={() => {
                          setAccountId("");
                          setCompany("");
                        }}
                        className="cursor-pointer rounded-sm p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </>
                  )}
                  {willCreateNewOrg && (
                    <span className="inline-flex items-center gap-1 rounded bg-primary/10 px-1.5 py-0.5 text-[11px] font-semibold text-primary-emphasis">
                      <Sparkles className="h-3 w-3" />
                      New
                    </span>
                  )}
                </div>
              </div>

              {organizationOpen &&
                (organizationsLoading ||
                  organizationMatches.length > 0 ||
                  Boolean(company.trim())) && (
                  <div className="absolute left-0 right-0 top-full z-50 mt-1.5 max-h-56 overflow-y-auto rounded-lg border border-border bg-popover p-1 shadow-xl">
                    {organizationsLoading && (
                      <div className="flex items-center gap-2 px-3 py-2.5 text-sm text-muted-foreground">
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Searching organizations…
                      </div>
                    )}
                    {organizationMatches.map((account) => {
                      const isSelected = account.id === accountId;
                      const subtitle = account.domain || account.industry;
                      return (
                        <button
                          key={account.id}
                          type="button"
                          onMouseDown={(event) => event.preventDefault()}
                          onClick={() => {
                            setCompany(account.name);
                            setAccountId(account.id);
                            setOrganizationOpen(false);
                          }}
                          className={`flex w-full cursor-pointer items-center justify-between gap-3 rounded-md px-3 py-2.5 text-left text-sm transition-colors hover:bg-muted ${
                            isSelected ? "bg-muted/70" : ""
                          }`}
                        >
                          <div className="flex min-w-0 items-center gap-2.5">
                            <Building2 className="h-4 w-4 shrink-0 text-muted-foreground" />
                            <div className="min-w-0">
                              <p className="truncate font-medium text-foreground">
                                {account.name}
                              </p>
                              {subtitle && (
                                <p className="truncate text-xs text-muted-foreground">
                                  {subtitle}
                                </p>
                              )}
                            </div>
                          </div>
                          {isSelected && (
                            <Check className="h-4 w-4 shrink-0 text-primary-emphasis" />
                          )}
                        </button>
                      );
                    })}
                    {company.trim() &&
                      !exactOrganization &&
                      !organizationsLoading && (
                        <button
                          type="button"
                          onMouseDown={(event) => event.preventDefault()}
                          onClick={() => setOrganizationOpen(false)}
                          className={`flex w-full cursor-pointer items-center gap-2 rounded-md px-3 py-2.5 text-left text-sm font-medium text-primary-emphasis hover:bg-muted ${
                            organizationMatches.length > 0
                              ? "mt-1 border-t border-border/60 pt-2.5"
                              : ""
                          }`}
                        >
                          <Plus className="h-4 w-4 shrink-0" />
                          <span>
                            Add &ldquo;{company.trim()}&rdquo; as new organization
                          </span>
                        </button>
                      )}
                  </div>
                )}
            </div>

            {/* Email & Phone */}
            <ContactMethodSection
              label="Email"
              kind="email"
              rows={emailRows}
              onChange={setEmailRows}
              types={["work", "home", "other"]}
              placeholder="Email address"
              addLabel="Add email"
              disabled={isSubmitting}
            />

            <ContactMethodSection
              label="Phone"
              kind="phone"
              rows={phoneRows}
              onChange={setPhoneRows}
              types={["work", "mobile", "home", "other"]}
              placeholder="Phone number"
              addLabel="Add phone"
              disabled={isSubmitting}
            />

            {/* Owner & Lifecycle */}
            <div className="space-y-1.5">
              <Label>Owner</Label>
              <Select
                value={ownerId || "unassigned"}
                onValueChange={(value) =>
                  setOwnerId(value === "unassigned" ? "" : value)
                }
                disabled={isSubmitting}
              >
                <SelectTrigger className="h-9 bg-background shadow-none">
                  <div className="flex min-w-0 flex-1 items-center gap-2 [&>span]:truncate">
                    <UserCheck className="h-4 w-4 shrink-0 text-muted-foreground" />
                    <SelectValue />
                  </div>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="unassigned">Unassigned</SelectItem>
                  {ownerOptions.map((owner) => (
                    <SelectItem key={owner.id} value={owner.id}>
                      {owner.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label>Lifecycle stage</Label>
              <div
                role="radiogroup"
                aria-label="Lifecycle stage"
                className="grid h-9 grid-cols-4 items-center gap-0.5 rounded-lg border border-input bg-muted/40 p-0.5"
              >
                {LIFECYCLE_STAGES.map((stage) => {
                  const selected = lifecycleStage === stage.value;
                  return (
                    <button
                      key={stage.value}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      disabled={isSubmitting}
                      onClick={() => setLifecycleStage(stage.value)}
                      className={`flex h-full cursor-pointer items-center justify-center gap-1.5 rounded-md px-1.5 text-sm font-medium transition-all ${
                        selected
                          ? "bg-card text-foreground shadow-xs"
                          : "text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      <span
                        className={`h-1.5 w-1.5 shrink-0 rounded-full ${stage.dot}`}
                      />
                      <span className="truncate">{stage.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Labels & Preferred Channel */}
            <div className="space-y-1.5">
              <Label>Labels</Label>
              <LabelPicker
                value={tags.join(", ")}
                options={tagOptions}
                onChange={(value) =>
                  setTags(
                    value
                      .split(",")
                      .map((tag) => tag.trim())
                      .filter(Boolean)
                      .slice(0, 20),
                  )
                }
                disabled={isSubmitting}
              />
            </div>

            <div className="space-y-1.5">
              <Label>Preferred channel</Label>
              <Select
                value={preferredChannel || "not_set"}
                onValueChange={(value) =>
                  setPreferredChannel(
                    value === "not_set" ? "" : (value as ContactChannel),
                  )
                }
                disabled={isSubmitting}
              >
                <SelectTrigger className="h-9 bg-background shadow-none">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="not_set">Not set</SelectItem>
                  {(
                    [
                      ["widget", "Website widget"],
                      ["email", "Email"],
                      ["whatsapp", "WhatsApp"],
                      ["telegram", "Telegram"],
                      ["slack", "Slack"],
                      ["discord", "Discord"],
                      ["phone", "Phone"],
                    ] as const
                  ).map(([value, label]) => (
                    <SelectItem key={value} value={value}>
                      {label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          {customFieldsSection}
        </div>
      ) : (
        <InlineCustomFields
          entityType="contacts"
          values={customFields}
          onChange={setCustomFields}
          disabled={loading}
          alwaysShowFieldKeys={[
            "name",
            "company",
            "phone",
            "email",
            "tags",
            "ownerId",
          ]}
          systemFields={{
            name: (field) => (
              <div className="grid gap-2">
                <Label htmlFor="contact-name">
                  {field.label}
                  {field.required ? " *" : ""}
                </Label>
                <Input
                  id="contact-name"
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  placeholder={field.placeholder}
                  required={field.required}
                  disabled={loading}
                />
              </div>
            ),
            email: (field) => (
              <div className="grid gap-2">
                <Label htmlFor="contact-email">{field.label}</Label>
                <Input
                  id="contact-email"
                  type="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder={field.placeholder}
                  disabled={loading}
                />
              </div>
            ),
            phone: (field) => (
              <div className="grid gap-2">
                <Label htmlFor="contact-phone">{field.label}</Label>
                <Input
                  id="contact-phone"
                  value={phone}
                  onChange={(event) => setPhone(event.target.value)}
                  placeholder={field.placeholder}
                  disabled={loading}
                />
              </div>
            ),
            company: (field) => (
              <div className="grid gap-2">
                <Label>{field.label}</Label>
                <Select
                  value={accountId || "legacy"}
                  onValueChange={(value) => {
                    const nextId = value === "legacy" ? "" : value;
                    setAccountId(nextId);
                    const selected = accountsData?.accounts.find(
                      (item) => item.id === nextId,
                    );
                    if (selected) setCompany(selected.name);
                  }}
                  disabled={loading}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Select an organization" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="legacy">
                      No linked organization
                    </SelectItem>
                    {(accountsData?.accounts || []).map((account) => (
                      <SelectItem key={account.id} value={account.id}>
                        {account.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {!accountId && (
                  <Input
                    value={company}
                    onChange={(event) => setCompany(event.target.value)}
                    placeholder="Organization name (optional)"
                    disabled={loading}
                  />
                )}
              </div>
            ),
            lifecycleStage: (field) => (
              <div className="grid gap-2">
                <Label>{field.label}</Label>
                <Select
                  value={lifecycleStage}
                  onValueChange={(value) =>
                    setLifecycleStage(value as ContactLifecycleStage)
                  }
                  disabled={loading}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {[
                      ["new", "New"],
                      ["prospect", "Prospect"],
                      ["customer", "Customer"],
                      ["churned", "Churned"],
                    ].map(([value, label]) => (
                      <SelectItem key={value} value={value}>
                        {label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            ),
            ownerId: (field) => (
              <div className="grid gap-2">
                <Label>{field.label}</Label>
                <Select
                  value={ownerId || "unassigned"}
                  onValueChange={(value) =>
                    setOwnerId(value === "unassigned" ? "" : value)
                  }
                  disabled={loading}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="unassigned">Unassigned</SelectItem>
                    {ownerOptions.map((owner) => (
                      <SelectItem key={owner.id} value={owner.id}>
                        {owner.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            ),
            acquisitionSource: (field) => (
              <div className="grid gap-2">
                <Label>{field.label}</Label>
                <Select
                  value={acquisitionSource}
                  onValueChange={(value) =>
                    setAcquisitionSource(value as ContactAcquisitionSource)
                  }
                  disabled={loading}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {[
                      "manual",
                      "widget",
                      "email",
                      "whatsapp",
                      "telegram",
                      "slack",
                      "discord",
                      "phone",
                      "qr",
                      "unknown",
                    ].map((value) => (
                      <SelectItem key={value} value={value}>
                        {value}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            ),
            preferredChannel: (field) => (
              <div className="grid gap-2">
                <Label>{field.label}</Label>
                <Select
                  value={preferredChannel || "not_set"}
                  onValueChange={(value) =>
                    setPreferredChannel(
                      value === "not_set" ? "" : (value as ContactChannel),
                    )
                  }
                  disabled={loading}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="not_set">Not set</SelectItem>
                    {["widget", "email", "whatsapp", "telegram", "slack", "discord", "phone"].map(
                      (value) => (
                        <SelectItem key={value} value={value}>
                          {value}
                        </SelectItem>
                      ),
                    )}
                  </SelectContent>
                </Select>
              </div>
            ),
            nextFollowUpAt: (field) => (
              <div className="grid gap-2">
                <Label>{field.label}</Label>
                <Input
                  type="datetime-local"
                  value={nextFollowUpAt}
                  onChange={(event) => setNextFollowUpAt(event.target.value)}
                  disabled={loading}
                />
              </div>
            ),
            tags: (field) => (
              <div className="grid gap-2">
                <Label>{field.label}</Label>
                <LabelPicker
                  value={tags.join(", ")}
                  options={Array.from(
                    new Set([
                      ...field.options.map((option) => option.label),
                      ...tagOptions,
                      ...tags,
                    ]),
                  )}
                  onChange={(value) =>
                    setTags(
                      value
                        .split(",")
                        .map((tag) => tag.trim())
                        .filter(Boolean)
                        .slice(0, 20),
                    )
                  }
                  disabled={loading}
                />
                <p className="text-xs text-muted-foreground">
                  Select existing tags or create a new one. Up to 20 tags.
                </p>
              </div>
            ),
          }}
        />
      )}

      {mode === "update" && customFieldsSection}

      <DialogFooter
        className={
          mode === "create"
            ? "flex flex-col-reverse gap-2 rounded-b-xl border-t border-border/60 bg-muted/20 px-6 py-3.5 sm:flex-row sm:items-center sm:justify-between"
            : "flex items-center gap-2"
        }
      >
        {mode === "create" && (
          <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
            {willCreateNewOrg ? (
              <>
                <Building2 className="h-4 w-4 shrink-0 text-primary-emphasis" />
                <span>
                  Will create organization &ldquo;{company.trim()}&rdquo;
                </span>
              </>
            ) : (
              <span>Fields marked * are required</span>
            )}
          </p>
        )}
        <div className="flex items-center justify-end gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={onCancel}
            className="cursor-pointer"
            disabled={isSubmitting}
          >
            Cancel
          </Button>
          <Button
            type="submit"
            disabled={!name.trim() || isSubmitting}
            className="cursor-pointer"
          >
            {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            {mode === "create" ? "Create contact" : "Update"}
          </Button>
        </div>
      </DialogFooter>
    </form>
  );
}

interface ContactDialogProps {
  mode: "create" | "update";
  contactId?: string;
  conversationId?: string;
  contact?: {
    name?: string;
    email?: string;
    phone?: string;
    company?: string;
    accountId?: string | null;
    tags?: string[];
    lifecycleStage?: ContactLifecycleStage;
    ownerId?: string | null;
    acquisitionSource?: ContactAcquisitionSource;
    preferredChannel?: ContactChannel | null;
    nextFollowUpAt?: string | null;
    customFields?: Record<string, unknown>;
  };
  triggerType?: "button" | "icon" | "custom";
  customTrigger?: React.ReactNode;
  onSubmit?: (payload: ContactFormPayload) => void | Promise<void>;
  onSuccess?: (updatedContact: {
    name: string;
    email: string;
    phone: string;
    company: string;
    tags: string[];
  }) => void;
}

export function ContactDialog({
  mode,
  contactId,
  conversationId,
  contact,
  triggerType = "button",
  customTrigger,
  onSubmit,
  onSuccess,
}: ContactDialogProps) {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);

  const updateContactMutation = useUpdateContact();
  const associateContactMutation = useUpdateContactAssociation();
  const { data: ownerOptions = [] } = useContactOwners();
  const { data: tagOptions = [] } = useContactTags();
  const { data: fieldDefinitions = [] } = useContactFieldDefinitions();

  const handleFormSubmit = async (payload: ContactFormPayload) => {
    if (mode === "create") {
      setLoading(true);
      try {
        await onSubmit?.(payload);
        setOpen(false);
        toast.success("Contact created successfully");
      } catch (error: unknown) {
        toast.error(
          error instanceof Error ? error.message : "Failed to create contact",
        );
      } finally {
        setLoading(false);
      }
      return;
    }

    const trimmedName = payload.name.trim();
    const trimmedEmail = payload.email?.trim() || "";
    const trimmedPhone = payload.phone?.trim() || "";
    const trimmedCompany = payload.company?.trim() || "";
    const tags = payload.tags;

    if (
      !trimmedName &&
      !trimmedEmail &&
      !trimmedPhone &&
      !trimmedCompany &&
      tags.length === 0
    ) {
      toast.error(
        "Please provide at least a name, email address, phone number, company name, or tags to update.",
      );
      return;
    }

    setLoading(true);
    try {
      if (!contactId || contactId === "temp-contact") {
        if (!conversationId) {
          toast.error(
            "Cannot associate contact: conversation context is missing.",
          );
          setLoading(false);
          return;
        }
        await associateContactMutation.mutateAsync({
          conversationId,
          name: trimmedName || undefined,
          email: trimmedEmail || undefined,
          phone: trimmedPhone || undefined,
          company: trimmedCompany || undefined,
          tags,
        });
        toast.success("Contact associated successfully");
        setOpen(false);
        onSuccess?.({
          name: trimmedName,
          email: trimmedEmail,
          phone: trimmedPhone,
          company: trimmedCompany,
          tags,
        });
        return;
      }

      await updateContactMutation.mutateAsync({
        id: contactId,
        ...payload,
        name: trimmedName || undefined,
        email: trimmedEmail,
        phone: trimmedPhone,
        company: trimmedCompany,
      });

      toast.success("Details updated successfully");
      setOpen(false);
      onSuccess?.({
        name: trimmedName,
        email: trimmedEmail,
        phone: trimmedPhone,
        company: trimmedCompany,
        tags,
      });
    } catch (error: unknown) {
      toast.error(
        error instanceof Error ? error.message : "Failed to update details",
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {triggerType === "custom" && customTrigger ? (
          customTrigger
        ) : triggerType === "icon" ? (
          <Button
            variant="ghost"
            size="icon"
            className="h-7 w-7 text-muted-foreground hover:text-foreground cursor-pointer"
            title="Edit contact details"
          >
            <Edit2 className="h-4 w-4" />
          </Button>
        ) : (
          <Button variant="outline" size="sm" className="cursor-pointer">
            <User className="h-4 w-4 mr-2" />
            {mode === "create" ? "Add contact" : "Update Info"}
          </Button>
        )}
      </DialogTrigger>
      <DialogContent
        className={
          mode === "create"
            ? "gap-0 overflow-visible rounded-xl border-border/80 bg-card p-0 shadow-xl sm:max-w-[820px]"
            : "max-h-[90vh] overflow-x-hidden overflow-y-auto sm:max-w-180"
        }
      >
        <DialogHeader
          className={
            mode === "create"
              ? "rounded-t-xl border-b border-border/60 bg-card px-6 py-4"
              : ""
          }
        >
          {mode === "create" ? (
            <div className="flex items-center gap-3 pr-8 text-left">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-border/80 bg-muted/60 text-primary-emphasis">
                <UserPlus className="h-5 w-5" />
              </div>
              <div className="space-y-1">
                <DialogTitle>Create contact</DialogTitle>
                <DialogDescription>
                  Add a new person to your CRM workspace.
                </DialogDescription>
              </div>
            </div>
          ) : (
            <DialogTitle>Update contact</DialogTitle>
          )}
        </DialogHeader>
        <ContactForm
          key={`${mode}:${contactId || "new"}:${JSON.stringify(contact || {})}`}
          mode={mode}
          initialValues={contact}
          onSubmit={handleFormSubmit}
          onCancel={() => setOpen(false)}
          tagOptions={tagOptions}
          fieldDefinitions={contactId === "temp-contact" ? [] : fieldDefinitions}
          loading={loading}
          ownerOptions={ownerOptions}
        />
      </DialogContent>
    </Dialog>
  );
}

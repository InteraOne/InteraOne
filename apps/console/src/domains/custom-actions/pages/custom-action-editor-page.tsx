import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router";
import {
  ArrowLeft,
  Braces,
  CheckCircle2,
  FileText,
  FlaskConical,
  Globe2,
  KeyRound,
  Lock,
  Power,
  Save,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Terminal,
  UserCheck,
  Users,
} from "lucide-react";
import { Alert, AlertDescription } from "@/shared/ui/alert";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import { Loader } from "@/shared/ui/loader";
import { Textarea } from "@/shared/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/shared/ui/tabs";
import { cn } from "@/shared/lib/utils";
import {
  useCustomAction,
  useCustomActions,
  useSaveCustomAction,
  useTestCustomAction,
} from "../hooks/use-custom-actions";
import type {
  CustomActionAuthType,
  CustomActionMethod,
  CustomActionPayload,
} from "../types/types";

const DEFAULT_SCHEMA = { type: "object", properties: {}, required: [] };
const stringify = (value: unknown) => JSON.stringify(value, null, 2);

const METHOD_STYLES: Record<CustomActionMethod, string> = {
  GET: "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400",
  POST: "border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-400",
  PUT: "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-400",
  PATCH: "border-violet-500/30 bg-violet-500/10 text-violet-700 dark:text-violet-400",
  DELETE: "border-destructive/30 bg-destructive/10 text-destructive",
};

const HTTP_METHODS: CustomActionMethod[] = [
  "GET",
  "POST",
  "PUT",
  "PATCH",
  "DELETE",
];

const AUTH_OPTIONS: Array<{
  value: CustomActionAuthType;
  label: string;
  description: string;
}> = [
  {
    value: "none",
    label: "No authentication",
    description: "Public or unauthenticated HTTPS endpoint",
  },
  {
    value: "bearer",
    label: "Bearer token",
    description: "Authorization: Bearer <token> header",
  },
  {
    value: "api_key",
    label: "API key",
    description: "Custom header or query parameter",
  },
  {
    value: "basic",
    label: "Basic auth",
    description: "Username and password header",
  },
];

interface FormState {
  name: string;
  category: string;
  slug: string;
  description: string;
  enabled: boolean;
  audience: "public" | "restricted" | "verified";
  method: CustomActionMethod;
  url: string;
  headers: string;
  query: string;
  body: string;
  authType: CustomActionAuthType;
  authPlacement: "header" | "query";
  authKeyName: string;
  token: string;
  username: string;
  password: string;
  apiKey: string;
  credentialHint?: string;
  inputSchema: string;
  confirmation: "never" | "always";
  timeoutMs: number;
  maxResponseBytes: number;
  testInput: string;
}

const initialState: FormState = {
  name: "",
  category: "",
  slug: "",
  description: "",
  enabled: false,
  audience: "restricted",
  method: "POST",
  url: "",
  headers: "{}",
  query: "{}",
  body: "{}",
  authType: "none",
  authPlacement: "header",
  authKeyName: "X-API-Key",
  token: "",
  username: "",
  password: "",
  apiKey: "",
  inputSchema: stringify(DEFAULT_SCHEMA),
  confirmation: "never",
  timeoutMs: 10000,
  maxResponseBytes: 32768,
  testInput: "{}",
};

function JsonEditor({
  label,
  value,
  onChange,
  description,
  rows = 7,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  description?: string;
  rows?: number;
}) {
  const formatJson = () => {
    try {
      onChange(JSON.stringify(JSON.parse(value || "{}"), null, 2));
    } catch {
      // Leave invalid JSON untouched so the user can fix it.
    }
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <Label className="text-[13px] font-medium text-foreground">
          {label}
        </Label>
        <button
          type="button"
          onClick={formatJson}
          className="rounded-[6px] px-2 py-0.5 text-[11.5px] font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground cursor-pointer"
        >
          Format JSON
        </button>
      </div>
      {description && (
        <p className="text-[12.5px] leading-relaxed text-muted-foreground">
          {description}
        </p>
      )}
      <Textarea
        className="rounded-[9px] border-border bg-muted/25 px-3.5 py-3 font-mono text-[12.5px] leading-relaxed text-foreground focus-visible:bg-card"
        rows={rows}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        spellCheck={false}
      />
    </div>
  );
}

function SectionHeader({
  title,
  description,
}: {
  title: string;
  description: string;
}) {
  return (
    <div className="border-b border-border/80 pb-4">
      <h2 className="text-[15px] font-semibold tracking-[-0.01em] text-foreground">
        {title}
      </h2>
      <p className="mt-1 text-[13px] text-muted-foreground">{description}</p>
    </div>
  );
}

export function CustomActionEditorPage() {
  const { actionId } = useParams();
  const editing = Boolean(actionId);
  const navigate = useNavigate();
  const action = useCustomAction(actionId);
  const actions = useCustomActions();
  const save = useSaveCustomAction(actionId);
  const test = useTestCustomAction(actionId);
  const [form, setForm] = useState<FormState>(initialState);
  const [hydratedId, setHydratedId] = useState<string>();
  const [error, setError] = useState<string>();
  const [testEmail, setTestEmail] = useState("");

  useEffect(() => {
    if (!action.data || hydratedId === action.data._id) return;
    const value = action.data;
    setForm({
      ...initialState,
      name: value.name,
      category: value.category || "",
      slug: value.slug,
      description: value.description,
      enabled: value.enabled,
      audience: value.audience || "restricted",
      method: value.request.method,
      url: value.request.url,
      headers: stringify(value.request.headers || {}),
      query: stringify(value.request.query || {}),
      body:
        value.request.bodyTemplate === undefined
          ? ""
          : stringify(value.request.bodyTemplate),
      authType: value.authentication.type,
      authPlacement: value.authentication.placement || "header",
      authKeyName: value.authentication.keyName || "X-API-Key",
      credentialHint: value.authentication.credentialHint,
      inputSchema: stringify(value.inputSchema),
      confirmation: value.confirmation.mode,
      timeoutMs: value.execution.timeoutMs,
      maxResponseBytes: value.execution.maxResponseBytes,
    });
    setHydratedId(value._id);
  }, [action.data, hydratedId]);

  const update = <K extends keyof FormState>(key: K, value: FormState[K]) =>
    setForm((current) => ({ ...current, [key]: value }));

  const parseObject = (label: string, value: string) => {
    try {
      const parsed = JSON.parse(value || "{}");
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed))
        throw new Error();
      return parsed as Record<string, unknown>;
    } catch {
      throw new Error(`${label} must contain a JSON object.`);
    }
  };

  const payload = (): CustomActionPayload => {
    const authentication: CustomActionPayload["authentication"] = {
      type: form.authType,
    };
    if (form.authType === "api_key") {
      authentication.placement = form.authPlacement;
      authentication.keyName = form.authKeyName.trim();
      if (form.apiKey) authentication.credentials = { value: form.apiKey };
    } else if (form.authType === "bearer" && form.token)
      authentication.credentials = { token: form.token };
    else if (form.authType === "basic" && (form.username || form.password))
      authentication.credentials = {
        username: form.username,
        password: form.password,
      };
    const authChanged = Boolean(
      action.data && action.data.authentication.type !== form.authType,
    );
    if (
      form.authType !== "none" &&
      !authentication.credentials &&
      (!form.credentialHint || authChanged)
    ) {
      throw new Error("Enter credentials for the selected authentication type.");
    }
    if (
      form.authType === "basic" &&
      authentication.credentials &&
      (!form.username || !form.password)
    ) {
      throw new Error(
        "Basic authentication requires both username and password.",
      );
    }
    let bodyTemplate: unknown = undefined;
    if (form.body.trim()) {
      try {
        bodyTemplate = JSON.parse(form.body);
      } catch {
        throw new Error("JSON body template is invalid.");
      }
    }
    return {
      name: form.name.trim(),
      category: form.category.trim() || undefined,
      slug: form.slug.trim(),
      description: form.description.trim(),
      enabled: form.enabled,
      request: {
        method: form.method,
        url: form.url.trim(),
        headers: parseObject("Headers", form.headers) as Record<string, string>,
        query: parseObject("Query parameters", form.query) as Record<
          string,
          string
        >,
        ...(bodyTemplate !== undefined ? { bodyTemplate } : {}),
      },
      authentication,
      audience: form.audience,
      inputSchema: parseObject("Input schema", form.inputSchema),
      confirmation: { mode: form.confirmation },
      execution: {
        timeoutMs: Number(form.timeoutMs),
        maxResponseBytes: Number(form.maxResponseBytes),
      },
    };
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError(undefined);
    try {
      const saved = await save.mutateAsync(payload());
      if (!editing)
        navigate(`/dashboard/custom-actions/${saved._id}`, { replace: true });
    } catch (caught) {
      setError(
        caught instanceof Error ? caught.message : "Could not save this action.",
      );
    }
  };

  const runTest = async () => {
    setError(undefined);
    if (
      action.data?.request.method !== "GET" &&
      !window.confirm(
        "Run this live test? It may change data in the target API.",
      )
    )
      return;
    try {
      await test.mutateAsync({
        input: parseObject("Test input", form.testInput),
        requesterEmail:
          action.data?.audience === "verified"
            ? testEmail.trim() || undefined
            : undefined,
      });
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Action test failed.");
    }
  };

  if (editing && action.isLoading) {
    return (
      <div className="grid min-h-[360px] place-items-center" role="status">
        <Loader size="lg" />
      </div>
    );
  }

  const categories = Array.from(
    new Set(
      (actions.data || [])
        .map((item) => item.category?.trim())
        .filter((value): value is string => Boolean(value)),
    ),
  ).sort();

  const audienceOptions: Array<{
    value: FormState["audience"];
    label: string;
    description: string;
    icon: typeof Lock;
  }> = [
    {
      value: "restricted",
      label: "Console only",
      description: "Available to internal workspace agents only.",
      icon: Lock,
    },
    {
      value: "public",
      label: "Public",
      description: "Available to visitors across customer channels.",
      icon: Users,
    },
    ...(action.data?.integrationId
      ? [
          {
            value: "verified" as const,
            label: "Verified customer",
            description:
              "Authorized using X-InteraOne-Verified-Email header.",
            icon: UserCheck,
          },
        ]
      : []),
  ];

  return (
    <form onSubmit={submit} className="w-full space-y-6 pb-10">
      {/* Top breadcrumb + Action Header */}
      <div className="space-y-4 border-b border-border pb-6">
        <Link
          to="/dashboard/custom-actions"
          className="inline-flex items-center gap-1.5 rounded-[7px] px-2 py-1 -ml-2 text-[13px] font-medium text-muted-foreground no-underline transition-colors hover:bg-muted hover:text-foreground"
        >
          <ArrowLeft className="size-4" />
          Back to custom actions
        </Link>

        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 items-start gap-3.5">
            <span className="mt-0.5 grid size-11 shrink-0 place-items-center rounded-[10px] border border-border bg-card text-foreground shadow-2xs">
              <Terminal className="size-5" />
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="truncate text-[24px] font-semibold tracking-[-0.025em] text-foreground">
                  {editing
                    ? form.name || "Untitled action"
                    : "Create custom action"}
                </h1>
                <span
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11.5px] font-medium",
                    form.enabled
                      ? "border-emerald-500/25 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                      : "border-border bg-muted/60 text-muted-foreground",
                  )}
                >
                  <span
                    className={cn(
                      "size-1.5 rounded-full",
                      form.enabled
                        ? "bg-emerald-500"
                        : "bg-muted-foreground/60",
                    )}
                  />
                  {form.enabled ? "Enabled" : "Draft"}
                </span>
              </div>
              <p className="mt-1 text-[14px] text-muted-foreground">
                Configure an HTTPS endpoint, input schema, authentication, and
                safety controls for your AI agents.
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2.5">
            <button
              type="button"
              onClick={() => update("enabled", !form.enabled)}
              aria-pressed={form.enabled}
              className={cn(
                "inline-flex h-10 items-center gap-2 rounded-[8px] border px-3.5 text-[13.5px] font-medium transition-colors cursor-pointer",
                form.enabled
                  ? "border-emerald-500/35 bg-emerald-500/10 text-emerald-700 hover:bg-emerald-500/15 dark:text-emerald-400"
                  : "border-border bg-card text-muted-foreground hover:bg-muted/60 hover:text-foreground",
              )}
            >
              <Power className="size-4" />
              {form.enabled ? "Enabled" : "Disabled"}
            </button>

            <button
              type="submit"
              disabled={save.isPending}
              className="inline-flex h-10 items-center gap-2 rounded-[8px] bg-primary px-4 text-[13.5px] font-medium text-primary-foreground shadow-2xs transition-colors hover:bg-primary-hover disabled:opacity-50 cursor-pointer"
            >
              {save.isPending ? (
                <Loader size="sm" />
              ) : (
                <Save className="size-4" />
              )}
              {save.isPending ? "Saving…" : "Save action"}
            </button>
          </div>
        </div>
      </div>

      {error && (
        <Alert variant="destructive" className="rounded-[10px]">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
      {save.isSuccess && (
        <Alert variant="success" className="rounded-[10px]">
          <CheckCircle2 className="h-4 w-4" />
          <AlertDescription>Action saved successfully.</AlertDescription>
        </Alert>
      )}

      {/* Main 2-column Editor + Live Summary */}
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <Tabs defaultValue="basics" className="min-w-0">
          <TabsList className="h-auto w-full justify-start gap-1 overflow-x-auto rounded-[10px] border border-border bg-muted/40 p-1">
            {[
              { id: "basics", label: "Basics", icon: FileText },
              { id: "request", label: "Request", icon: Globe2 },
              { id: "authentication", label: "Auth", icon: KeyRound },
              { id: "inputs", label: "Inputs", icon: Braces },
              { id: "safety", label: "Safety", icon: ShieldCheck },
              { id: "test", label: "Test", icon: FlaskConical, disabled: !editing },
            ].map(({ id, label, icon: Icon, disabled }) => (
              <TabsTrigger
                key={id}
                value={id}
                disabled={disabled}
                className="inline-flex h-9 items-center gap-1.5 rounded-[7px] px-3.5 text-[13px] font-medium data-[state=active]:bg-card data-[state=active]:text-foreground data-[state=active]:shadow-2xs"
              >
                <Icon className="size-3.5" />
                {label}
              </TabsTrigger>
            ))}
          </TabsList>

          <div className="mt-4 rounded-[12px] border border-border bg-card p-6 shadow-2xs">
            {/* BASICS */}
            <TabsContent value="basics" className="mt-0 space-y-6">
              <SectionHeader
                title="Action identity"
                description="Give the action a clear name and description so agents know when to invoke it."
              />

              <div className="grid gap-5 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="name" className="text-[13px] font-medium">
                    Name
                  </Label>
                  <Input
                    id="name"
                    value={form.name}
                    required
                    className="h-10 rounded-[8px] px-3.5 text-[14px]"
                    onChange={(event) => {
                      update("name", event.target.value);
                      if (!editing && !form.slug) {
                        update(
                          "slug",
                          event.target.value
                            .toLowerCase()
                            .replace(/[^a-z0-9]+/g, "_")
                            .replace(/^_+|_+$/g, ""),
                        );
                      }
                    }}
                    placeholder="Look up an order"
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="slug" className="text-[13px] font-medium">
                    Action slug
                  </Label>
                  <Input
                    id="slug"
                    className="h-10 rounded-[8px] px-3.5 font-mono text-[13.5px]"
                    value={form.slug}
                    required
                    onChange={(event) =>
                      update(
                        "slug",
                        event.target.value
                          .toLowerCase()
                          .replace(/[^a-z0-9_]/g, ""),
                      )
                    }
                    placeholder="lookup_order"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="category" className="text-[13px] font-medium">
                  Category
                </Label>
                <Input
                  id="category"
                  list="custom-action-categories"
                  value={form.category}
                  maxLength={80}
                  className="h-10 rounded-[8px] px-3.5 text-[14px]"
                  onChange={(event) => update("category", event.target.value)}
                  placeholder="For example, Orders, Billing, CRM"
                />
                <datalist id="custom-action-categories">
                  {categories.map((cat) => (
                    <option key={cat} value={cat} />
                  ))}
                </datalist>
                <p className="text-[12.5px] text-muted-foreground">
                  Choose an existing category or type a new one to group related
                  actions.
                </p>
              </div>

              <div className="space-y-2">
                <Label
                  htmlFor="description"
                  className="text-[13px] font-medium"
                >
                  Description
                </Label>
                <Textarea
                  id="description"
                  value={form.description}
                  required
                  rows={4}
                  className="rounded-[9px] px-3.5 py-2.5 text-[14px] leading-relaxed"
                  onChange={(event) =>
                    update("description", event.target.value)
                  }
                  placeholder="Find an order by its public order ID and return delivery status."
                />
                <p className="text-[12.5px] text-muted-foreground">
                  The AI agent reads this description to decide when to call
                  this tool.
                </p>
              </div>
            </TabsContent>

            {/* REQUEST */}
            <TabsContent value="request" className="mt-0 space-y-6">
              <SectionHeader
                title="HTTP request"
                description="Define the target HTTPS endpoint, headers, query parameters, and payload."
              />

              <div className="space-y-3">
                <Label htmlFor="url" className="text-[13px] font-medium">
                  Method &amp; HTTPS endpoint
                </Label>
                <div className="flex flex-wrap gap-1.5">
                  {HTTP_METHODS.map((method) => (
                    <button
                      key={method}
                      type="button"
                      onClick={() => update("method", method)}
                      className={cn(
                        "h-8 rounded-[7px] border px-3 font-mono text-[12px] font-semibold transition-all cursor-pointer",
                        form.method === method
                          ? METHOD_STYLES[method]
                          : "border-border bg-background text-muted-foreground hover:bg-muted/60 hover:text-foreground",
                      )}
                    >
                      {method}
                    </button>
                  ))}
                </div>
                <Input
                  id="url"
                  value={form.url}
                  required
                  className="h-10 rounded-[8px] px-3.5 font-mono text-[13.5px]"
                  onChange={(event) => update("url", event.target.value)}
                  placeholder="https://api.example.com/v1/orders/{{orderId}}"
                />
              </div>

              <div className="grid gap-5 xl:grid-cols-2">
                <JsonEditor
                  label="Headers"
                  value={form.headers}
                  onChange={(value) => update("headers", value)}
                  description='JSON object, e.g. {"X-Workspace": "support"}.'
                />
                <JsonEditor
                  label="Query parameters"
                  value={form.query}
                  onChange={(value) => update("query", value)}
                  description='JSON object, e.g. {"customer": "{{email}}"}.'
                />
              </div>

              {!(["GET", "DELETE"] as string[]).includes(form.method) && (
                <JsonEditor
                  label="JSON body template"
                  value={form.body}
                  onChange={(value) => update("body", value)}
                  description='Exact placeholders like "{{amount}}" preserve their number or boolean type.'
                />
              )}
            </TabsContent>

            {/* AUTHENTICATION */}
            <TabsContent value="authentication" className="mt-0 space-y-6">
              <SectionHeader
                title="Authentication"
                description="Configure how requests authenticate with your external API."
              />

              {action.data?.integrationId ? (
                <div className="rounded-[10px] border border-border bg-muted/30 p-4 text-[13.5px] text-muted-foreground">
                  Credentials are shared by all actions in this imported
                  integration.
                </div>
              ) : (
                <>
                  <div className="grid gap-2.5 sm:grid-cols-2">
                    {AUTH_OPTIONS.map((opt) => {
                      const active = form.authType === opt.value;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => update("authType", opt.value)}
                          className={cn(
                            "rounded-[10px] border p-3.5 text-left transition-all cursor-pointer",
                            active
                              ? "border-primary bg-primary/[0.04] ring-1 ring-primary/20"
                              : "border-border bg-background/60 hover:border-foreground/25 hover:bg-muted/40",
                          )}
                        >
                          <p className="text-[13.5px] font-semibold text-foreground">
                            {opt.label}
                          </p>
                          <p className="mt-0.5 text-[12px] text-muted-foreground">
                            {opt.description}
                          </p>
                        </button>
                      );
                    })}
                  </div>

                  {form.credentialHint && form.authType !== "none" && (
                    <div className="flex items-center gap-2.5 rounded-[9px] border border-emerald-500/25 bg-emerald-500/[0.06] px-4 py-3 text-[13px] text-foreground">
                      <CheckCircle2 className="size-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                      <span>
                        Credential configured ({form.credentialHint}). Leave
                        fields blank to keep it.
                      </span>
                    </div>
                  )}

                  {form.authType === "bearer" && (
                    <div className="space-y-2">
                      <Label className="text-[13px] font-medium">
                        Bearer token
                      </Label>
                      <Input
                        type="password"
                        value={form.token}
                        className="h-10 rounded-[8px] px-3.5"
                        onChange={(event) =>
                          update("token", event.target.value)
                        }
                        placeholder={
                          form.credentialHint
                            ? "Leave blank to keep existing token"
                            : "Enter bearer token"
                        }
                      />
                    </div>
                  )}

                  {form.authType === "basic" && (
                    <div className="grid gap-4 sm:grid-cols-2">
                      <div className="space-y-2">
                        <Label className="text-[13px] font-medium">
                          Username
                        </Label>
                        <Input
                          value={form.username}
                          className="h-10 rounded-[8px] px-3.5"
                          onChange={(event) =>
                            update("username", event.target.value)
                          }
                        />
                      </div>
                      <div className="space-y-2">
                        <Label className="text-[13px] font-medium">
                          Password
                        </Label>
                        <Input
                          type="password"
                          value={form.password}
                          className="h-10 rounded-[8px] px-3.5"
                          onChange={(event) =>
                            update("password", event.target.value)
                          }
                        />
                      </div>
                    </div>
                  )}

                  {form.authType === "api_key" && (
                    <div className="space-y-4">
                      <div className="space-y-2">
                        <Label className="text-[13px] font-medium">
                          Placement
                        </Label>
                        <div className="inline-flex rounded-[8px] border border-border bg-muted/40 p-1">
                          {(
                            [
                              ["header", "Header"],
                              ["query", "Query parameter"],
                            ] as const
                          ).map(([val, lbl]) => (
                            <button
                              key={val}
                              type="button"
                              onClick={() => update("authPlacement", val)}
                              className={cn(
                                "h-8 rounded-[6px] px-3 text-[13px] font-medium transition-colors cursor-pointer",
                                form.authPlacement === val
                                  ? "bg-card text-foreground shadow-2xs"
                                  : "text-muted-foreground hover:text-foreground",
                              )}
                            >
                              {lbl}
                            </button>
                          ))}
                        </div>
                      </div>
                      <div className="grid gap-4 sm:grid-cols-2">
                        <div className="space-y-2">
                          <Label className="text-[13px] font-medium">
                            Key name
                          </Label>
                          <Input
                            value={form.authKeyName}
                            className="h-10 rounded-[8px] px-3.5 font-mono text-[13.5px]"
                            onChange={(event) =>
                              update("authKeyName", event.target.value)
                            }
                          />
                        </div>
                        <div className="space-y-2">
                          <Label className="text-[13px] font-medium">
                            API key
                          </Label>
                          <Input
                            type="password"
                            value={form.apiKey}
                            className="h-10 rounded-[8px] px-3.5"
                            onChange={(event) =>
                              update("apiKey", event.target.value)
                            }
                            placeholder={
                              form.credentialHint
                                ? "Leave blank to keep existing key"
                                : "Enter API key"
                            }
                          />
                        </div>
                      </div>
                    </div>
                  )}
                </>
              )}
            </TabsContent>

            {/* INPUTS */}
            <TabsContent value="inputs" className="mt-0 space-y-6">
              <SectionHeader
                title="Input schema"
                description="Define the JSON Schema parameters the AI agent extracts before calling this action."
              />
              <JsonEditor
                label="Schema definition"
                value={form.inputSchema}
                onChange={(value) => update("inputSchema", value)}
                rows={12}
                description="Restricted JSON Schema. The root type must be an object."
              />
            </TabsContent>

            {/* SAFETY */}
            <TabsContent value="safety" className="mt-0 space-y-6">
              <SectionHeader
                title="Safety & execution limits"
                description="Control who can trigger this action, confirmation prompts, and runtime guardrails."
              />

              <div className="space-y-2.5">
                <Label className="text-[13px] font-medium">
                  AI availability
                </Label>
                <div className="grid gap-2.5 sm:grid-cols-2">
                  {audienceOptions.map((opt) => {
                    const active = form.audience === opt.value;
                    const Icon = opt.icon;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => update("audience", opt.value)}
                        className={cn(
                          "flex items-start gap-3 rounded-[10px] border p-3.5 text-left transition-all cursor-pointer",
                          active
                            ? "border-primary bg-primary/[0.04] ring-1 ring-primary/20"
                            : "border-border bg-background/60 hover:border-foreground/25 hover:bg-muted/40",
                        )}
                      >
                        <Icon className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                        <div>
                          <p className="text-[13.5px] font-semibold text-foreground">
                            {opt.label}
                          </p>
                          <p className="mt-0.5 text-[12px] text-muted-foreground">
                            {opt.description}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2.5">
                <Label className="text-[13px] font-medium">
                  Execution confirmation
                </Label>
                <div className="inline-flex rounded-[8px] border border-border bg-muted/40 p-1">
                  {(
                    [
                      ["never", "Run automatically"],
                      ["always", "Require confirmation"],
                    ] as const
                  ).map(([val, lbl]) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => update("confirmation", val)}
                      className={cn(
                        "h-8 rounded-[6px] px-3.5 text-[13px] font-medium transition-colors cursor-pointer",
                        form.confirmation === val
                          ? "bg-card text-foreground shadow-2xs"
                          : "text-muted-foreground hover:text-foreground",
                      )}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
                <div className="flex items-start gap-2.5 rounded-[9px] border border-amber-500/25 bg-amber-500/[0.06] px-3.5 py-3 text-[12.5px] text-muted-foreground">
                  <ShieldAlert className="mt-0.5 size-4 shrink-0 text-amber-600 dark:text-amber-400" />
                  <span>
                    Console tests always run immediately. Runtime agent calls
                    will pause for user confirmation when required.
                  </span>
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label className="text-[13px] font-medium">
                    Timeout (ms)
                  </Label>
                  <Input
                    type="number"
                    min={1000}
                    max={15000}
                    className="h-10 rounded-[8px] px-3.5 font-mono text-[13.5px]"
                    value={form.timeoutMs}
                    onChange={(event) =>
                      update("timeoutMs", Number(event.target.value))
                    }
                  />
                  <p className="text-[12px] text-muted-foreground">
                    Between 1,000 ms and 15,000 ms.
                  </p>
                </div>
                <div className="space-y-2">
                  <Label className="text-[13px] font-medium">
                    Maximum response bytes
                  </Label>
                  <Input
                    type="number"
                    min={1024}
                    max={131072}
                    className="h-10 rounded-[8px] px-3.5 font-mono text-[13.5px]"
                    value={form.maxResponseBytes}
                    onChange={(event) =>
                      update("maxResponseBytes", Number(event.target.value))
                    }
                  />
                  <p className="text-[12px] text-muted-foreground">
                    Between 1,024 and 131,072 bytes.
                  </p>
                </div>
              </div>
            </TabsContent>

            {/* TEST */}
            <TabsContent value="test" className="mt-0 space-y-6">
              <SectionHeader
                title="Live test runner"
                description="Save your configuration, then run a live request to verify the endpoint and response."
              />

              {action.data?.audience === "verified" && (
                <div className="space-y-2">
                  <Label className="text-[13px] font-medium">
                    Test customer email
                  </Label>
                  <Input
                    type="email"
                    className="h-10 rounded-[8px] px-3.5"
                    placeholder="customer@example.com"
                    value={testEmail}
                    onChange={(event) => setTestEmail(event.target.value)}
                  />
                </div>
              )}

              <JsonEditor
                label="Test input JSON"
                value={form.testInput}
                onChange={(value) => update("testInput", value)}
                description="Values matching your input schema."
              />

              <button
                type="button"
                onClick={runTest}
                disabled={test.isPending || save.isPending}
                className="inline-flex h-10 items-center gap-2 rounded-[8px] border border-border bg-card px-4 text-[13.5px] font-medium text-foreground transition-colors hover:bg-muted/60 disabled:opacity-50 cursor-pointer"
              >
                {test.isPending ? (
                  <Loader size="sm" />
                ) : (
                  <FlaskConical className="size-4" />
                )}
                {test.isPending ? "Running test…" : "Run live test"}
              </button>

              {test.data && (
                <div
                  className={cn(
                    "overflow-hidden rounded-[10px] border",
                    test.data.ok
                      ? "border-emerald-500/30"
                      : "border-destructive/30",
                  )}
                >
                  <div className="flex flex-wrap items-center gap-3 border-b border-border/80 bg-muted/30 px-4 py-2.5 text-[13px]">
                    <span
                      className={cn(
                        "rounded-full px-2.5 py-0.5 font-mono text-[12px] font-semibold",
                        test.data.ok
                          ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400"
                          : "bg-destructive/15 text-destructive",
                      )}
                    >
                      HTTP {test.data.status}
                    </span>
                    <span className="font-mono text-[12px] text-muted-foreground">
                      {test.data.durationMs} ms
                    </span>
                    {test.data.truncated && (
                      <span className="text-[12px] font-medium text-amber-600 dark:text-amber-400">
                        Response truncated
                      </span>
                    )}
                  </div>
                  <pre className="max-h-80 overflow-auto bg-muted/20 p-4 font-mono text-[12px] leading-relaxed text-foreground">
                    {stringify(test.data.body)}
                  </pre>
                </div>
              )}
            </TabsContent>
          </div>
        </Tabs>

        {/* Right: Live Configuration Summary */}
        <aside className="space-y-4 lg:sticky lg:top-6">
          <section className="overflow-hidden rounded-[12px] border border-border bg-card shadow-2xs">
            <div className="border-b border-border/80 bg-muted/25 px-4 py-3">
              <h2 className="text-[13.5px] font-semibold text-foreground">
                Live summary
              </h2>
            </div>

            <div className="divide-y divide-border/70 px-4">
              <div className="py-3.5">
                <p className="text-[11.5px] font-medium text-muted-foreground">
                  Endpoint
                </p>
                <div className="mt-2 flex items-center gap-2">
                  <span
                    className={cn(
                      "shrink-0 rounded-[5px] border px-1.5 py-0.5 font-mono text-[11px] font-semibold",
                      METHOD_STYLES[form.method],
                    )}
                  >
                    {form.method}
                  </span>
                  <span className="truncate font-mono text-[12px] text-foreground">
                    {form.url || "Not configured"}
                  </span>
                </div>
              </div>

              <div className="flex items-center justify-between gap-3 py-3">
                <span className="text-[12.5px] text-muted-foreground">
                  Slug
                </span>
                <span className="truncate font-mono text-[12px] font-medium text-foreground">
                  {form.slug || "your_action_slug"}
                </span>
              </div>

              <div className="flex items-center justify-between gap-3 py-3">
                <span className="text-[12.5px] text-muted-foreground">
                  Authentication
                </span>
                <span className="inline-flex items-center gap-1.5 text-[12.5px] font-medium capitalize text-foreground">
                  <KeyRound className="size-3.5 text-muted-foreground" />
                  {form.authType === "none"
                    ? "None"
                    : form.authType.replace("_", " ")}
                </span>
              </div>

              <div className="flex items-center justify-between gap-3 py-3">
                <span className="text-[12.5px] text-muted-foreground">
                  Availability
                </span>
                <span className="text-[12.5px] font-medium text-foreground">
                  {form.audience === "public"
                    ? "Public"
                    : form.audience === "verified"
                      ? "Verified customer"
                      : "Console only"}
                </span>
              </div>

              <div className="flex items-center justify-between gap-3 py-3">
                <span className="text-[12.5px] text-muted-foreground">
                  Confirmation
                </span>
                <span className="text-[12.5px] font-medium text-foreground">
                  {form.confirmation === "always" ? "Required" : "Automatic"}
                </span>
              </div>

              <div className="flex items-center justify-between gap-3 py-3">
                <span className="text-[12.5px] text-muted-foreground">
                  Timeout
                </span>
                <span className="font-mono text-[12.5px] font-medium text-foreground">
                  {form.timeoutMs / 1000}s
                </span>
              </div>
            </div>
          </section>

          <div className="rounded-[12px] border border-border bg-card p-4 shadow-2xs">
            <div className="flex items-center gap-2 text-[13px] font-semibold text-foreground">
              <Sparkles className="size-3.5 text-primary" />
              Template variables
            </div>
            <p className="mt-1.5 text-[12.5px] leading-relaxed text-muted-foreground">
              Use{" "}
              <code className="rounded-[5px] border border-border bg-muted/60 px-1.5 py-0.5 font-mono text-[11.5px] text-foreground">
                {"{{fieldName}}"}
              </code>{" "}
              in the URL, headers, query parameters, or JSON body. Values are
              populated from your input schema at runtime.
            </p>
          </div>
        </aside>
      </div>
    </form>
  );
}

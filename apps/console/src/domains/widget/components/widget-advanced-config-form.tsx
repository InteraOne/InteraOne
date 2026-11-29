import type { ComponentType, ReactNode } from "react";
import { useState } from "react";
import type { LucideProps } from "lucide-react";
import {
  Bot,
  Brush,
  Eye,
  Layers,
  MessageSquareText,
  Monitor,
  Moon,
  Plus,
  Shield,
  Smartphone,
  Sun,
  Timer,
  UserCheck,
  X,
  Zap,
  Globe,
  Copy,
  Check,
  Loader2,
  Settings,
  Trash2,
} from "lucide-react";
import {
  useAddWidgetDomain,
  useRemoveWidgetDomain,
  useVerifyWidgetDomain,
  useWidgetDomains,
} from "../hooks";
import { toast } from "sonner";
import { storageApi } from "@/shared/lib/storage.api";
import type { CreateWidgetData } from "../types";
import { Label } from "@/shared/ui/label";
import { DeleteConfirmDialog } from "@/shared/components/delete-confirm-dialog";

import { Textarea } from "@/shared/ui/textarea";
import { Badge } from "@/shared/ui/badge";
import { Input } from "@/shared/ui/input";
import { Button } from "@/shared/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/shared/ui/select";

/* ─── Types ─────────────────────────────────────────────────────────────── */

interface WidgetAdvancedConfigFormProps {
  formData: CreateWidgetData;
  onChange: (next: CreateWidgetData) => void;
  beforeContent?: ReactNode;
  generalError?: string;
  isSubscriptionExpired?: boolean;
  isQuotaExhausted?: boolean;
}

type TabId = "general" | "appearance" | "ai" | "behavior" | "conversation" | "features" | "domain";

interface TabDef {
  id: TabId;
  label: string;
  icon: ComponentType<LucideProps>;
  badge?: string;
}

interface ToggleCardProps {
  icon: ComponentType<LucideProps>;
  label: string;
  description: string;
  checked: boolean;
  onCheckedChange: (next: boolean) => void;
  disabled?: boolean;
}

interface FieldRowProps {
  label: string;
  htmlFor?: string;
  children: ReactNode;
}

/* ─── Sub-components ────────────────────────────────────────────────────── */

function ToggleCard({
  icon: Icon,
  label,
  description,
  checked,
  onCheckedChange,
  disabled = false,
}: ToggleCardProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onCheckedChange(!checked)}
      className={`w-full text-left flex items-center gap-4 p-4 transition-colors duration-150 group ${
        disabled
          ? "opacity-50 cursor-not-allowed bg-muted/10"
          : checked
            ? "bg-primary/[0.045] cursor-pointer"
            : "bg-background hover:bg-muted/30 cursor-pointer"
      }`}
    >
      {/* Icon badge */}
      <div
        className={`h-9 w-9 rounded-lg flex items-center justify-center flex-shrink-0 transition-colors ${
          checked && !disabled
            ? "bg-primary/15 text-primary-emphasis"
            : "bg-muted text-muted-foreground group-hover:bg-muted/80"
        }`}
      >
        <Icon className="h-4 w-4" />
      </div>

      {/* Text */}
      <div className="flex-1 min-w-0">
        <p className={`text-sm font-medium ${checked && !disabled ? "text-foreground" : "text-foreground/80"}`}>
          {label}
        </p>
        <p className="text-xs text-muted-foreground mt-0.5 truncate">{description}</p>
      </div>

      {/* Pill toggle */}
      <div
        className={`relative h-5 w-9 rounded-full flex-shrink-0 transition-colors duration-200 ${
          checked && !disabled ? "bg-primary" : "bg-muted-foreground/30"
        }`}
      >
        <span
          className={`absolute top-0.5 h-4 w-4 rounded-full bg-card shadow-sm transition-transform duration-200 ${
            checked && !disabled ? "translate-x-4" : "translate-x-0.5"
          }`}
        />
      </div>
    </button>
  );
}

function FieldRow({ label, htmlFor, children }: FieldRowProps) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={htmlFor} className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
        {label}
      </Label>
      {children}
    </div>
  );
}

function SectionHeader({ title, subtitle }: { title: string; subtitle: string }) {
  return (
    <div className="mb-5 border-b border-border/60 pb-4">
      <h3 className="text-base font-semibold text-foreground">{title}</h3>
      <p className="text-xs text-muted-foreground mt-0.5">{subtitle}</p>
    </div>
  );
}

function validatePageRule(value: string): string | null {
  const rule = value.trim();
  if (!rule) return "Enter a URL or path.";
  if (/\s/.test(rule)) return "URLs and paths cannot contain spaces.";

  try {
    if (/^https?:\/\//i.test(rule)) {
      const url = new URL(rule);
      if (url.protocol !== "http:" && url.protocol !== "https:") {
        return "Only http and https URLs are supported.";
      }
      return null;
    }

    if (rule.startsWith("/") && !rule.startsWith("//")) {
      new URL(rule, "https://example.com");
      return null;
    }

    return "Use a full http(s) URL or a path that starts with /.";
  } catch {
    return "Enter a valid URL or path.";
  }
}

/* ─── Main Component ────────────────────────────────────────────────────── */

export function WidgetAdvancedConfigForm({
  formData,
  onChange,
  beforeContent,
  generalError,
  isSubscriptionExpired = false,
  isQuotaExhausted = false,
}: WidgetAdvancedConfigFormProps) {
  const [activeTab, setActiveTab] = useState<TabId>("appearance");
  const [isLogoUploading, setIsLogoUploading] = useState(false);
  const [pageRuleInput, setPageRuleInput] = useState("");
  const [pageRuleError, setPageRuleError] = useState("");
  const [newDomain, setNewDomain] = useState("");
  const [copiedDomainId, setCopiedDomainId] = useState<string | null>(null);
  const [domainToRemove, setDomainToRemove] = useState<{
    id: string;
    domain: string;
  } | null>(null);
  const { data: verifiedDomains = [] } = useWidgetDomains();
  const addDomain = useAddWidgetDomain();
  const removeDomain = useRemoveWidgetDomain();
  const verifyDomain = useVerifyWidgetDomain();
  const isLocalPanel = ["localhost", "127.0.0.1", "::1", "[::1]"].includes(window.location.hostname);
  const domainVerificationRequired =
    import.meta.env.PROD && !isLocalPanel;
  const domainAccessAllowed =
    !domainVerificationRequired ||
    verifiedDomains.some((domain) => domain.status === "verified");
  const visibleTab = generalError ? "general" : activeTab;

  /* ── Helpers ──────────────────────────────────────────────────────────── */


  const updateAppearance = (field: keyof CreateWidgetData["appearance"], value: string) =>
    onChange({ ...formData, appearance: { ...formData.appearance, [field]: value } });

  const uploadWidgetLogo = async (file?: File) => {
    if (!file) return;
    const isSvg = file.type === "image/svg+xml" || /\.svg$/i.test(file.name);
    if (!isSvg && !["image/png", "image/jpeg", "image/webp"].includes(file.type)) {
      toast.error("Choose a PNG, JPEG, WebP, or SVG logo.");
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      toast.error("Logo must be 2 MB or smaller.");
      return;
    }
    setIsLogoUploading(true);
    try {
      let logoUrl: string;
      if (isSvg) {
        logoUrl = await storageApi.uploadWidgetSvgLogo(file);
      } else {
        const { data } = await storageApi.generatePresignedUploadUrl(file.name, file.type, 3600);
        await storageApi.uploadFileWithPresignedUrl(data.uploadUrl, file);
        logoUrl = storageApi.getProxyFileUrl(data.fileKey);
      }
      updateAppearance("logoUrl", logoUrl);
      toast.success("Logo uploaded. Save the widget configuration to use it.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Logo upload failed.");
    } finally {
      setIsLogoUploading(false);
    }
  };

  const updateBehavior = (
    field: keyof CreateWidgetData["behavior"],
    value: boolean | string[],
  ) =>
    onChange({ ...formData, behavior: { ...formData.behavior, [field]: value } });

  const updateAi = (field: keyof CreateWidgetData["ai"], value: boolean | string) =>
    onChange({ ...formData, ai: { ...formData.ai, [field]: value } });

  const updateCollectUserInfo = (
    field: keyof CreateWidgetData["conversation"]["collectUserInfo"],
    value: boolean,
  ) =>
    onChange({
      ...formData,
      conversation: {
        ...formData.conversation,
        collectUserInfo: { ...formData.conversation.collectUserInfo, [field]: value },
      },
    });

  const updateFeatures = (field: keyof CreateWidgetData["features"], value: boolean) =>
    onChange({ ...formData, features: { ...formData.features, [field]: value } });

  const addHiddenPageRule = () => {
    const nextRule = pageRuleInput.trim();
    const error = validatePageRule(nextRule);
    if (error) {
      setPageRuleError(error);
      return;
    }

    const existingRules = formData.behavior.allowedPageRules || [];
    if (existingRules.includes(nextRule)) {
      setPageRuleError("This page rule is already added.");
      return;
    }

    updateBehavior("allowedPageRules", [...existingRules, nextRule]);
    setPageRuleInput("");
    setPageRuleError("");
  };

  const removeHiddenPageRule = (rule: string) => {
    updateBehavior(
      "allowedPageRules",
      (formData.behavior.allowedPageRules || []).filter((item: string) => item !== rule),
    );
  };

  /* ── Tab config ───────────────────────────────────────────────────────── */

  const tabs: TabDef[] = [
    { id: "general", label: "General", icon: Settings },
    { id: "appearance", label: "Theme & Appearance", icon: Brush },
    {
      id: "ai",
      label: "AI",
      icon: Bot,
      badge: formData.ai.enabled ? "On" : undefined,
    },
    { id: "behavior", label: "Behavior", icon: Layers },
    { id: "conversation", label: "Conversation", icon: MessageSquareText },
    { id: "features", label: "Features", icon: Zap },
    {
      id: "domain",
      label: "Domain",
      icon: Globe,
      badge: !domainVerificationRequired
        ? "Not required"
        : verifiedDomains.some((domain) => domain.status === "verified")
          ? "Verified"
          : (verifiedDomains.length > 0 ? "Pending" : undefined),
    },
  ];

  /* ── Tab panels ───────────────────────────────────────────────────────── */

  const panels: Record<TabId, ReactNode> = {
    general: null,
    appearance: (
      <div className="space-y-5">
        <SectionHeader
          title="Theme & Appearance"
          subtitle="Customize how the launcher and chat window look to visitors."
        />

        {/* Theme selection row */}
        <div className="space-y-4">
          <Label className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
            Widget Theme
          </Label>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => updateAppearance("theme", "light")}
              className={`flex items-center gap-3 rounded-xl border p-4 text-left transition-all cursor-pointer ${
                formData.appearance.theme === "light"
                  ? "border-primary/40 bg-primary/5 ring-1 ring-primary/15"
                  : "border-border/60 bg-muted/20 hover:border-border hover:bg-muted/40"
              }`}
            >
              <div className={`h-10 w-10 shrink-0 rounded-lg flex items-center justify-center ${
                formData.appearance.theme === "light" ? "bg-primary/20 text-primary-emphasis" : "bg-muted text-muted-foreground"
              }`}>
                <Sun className="h-5 w-5" />
              </div>
              <span className={`text-sm font-semibold ${
                formData.appearance.theme === "light" ? "text-foreground" : "text-muted-foreground"
              }`}>Light Mode</span>
            </button>

            <button
              type="button"
              onClick={() => updateAppearance("theme", "dark")}
              className={`flex items-center gap-3 rounded-xl border p-4 text-left transition-all cursor-pointer ${
                formData.appearance.theme === "dark"
                  ? "border-primary/40 bg-primary/5 ring-1 ring-primary/15"
                  : "border-border/60 bg-muted/20 hover:border-border hover:bg-muted/40"
              }`}
            >
              <div className={`h-10 w-10 shrink-0 rounded-lg flex items-center justify-center ${
                formData.appearance.theme === "dark" ? "bg-primary/20 text-primary-emphasis" : "bg-muted text-muted-foreground"
              }`}>
                <Moon className="h-5 w-5" />
              </div>
              <span className={`text-sm font-semibold ${
                formData.appearance.theme === "dark" ? "text-foreground" : "text-muted-foreground"
              }`}>Dark Mode</span>
            </button>
          </div>
        </div>

        <FieldRow label="Welcome Message" htmlFor="welcomeMessage">
          <Textarea
            id="welcomeMessage"
            value={formData.appearance.welcomeMessage}
            onChange={(e) => updateAppearance("welcomeMessage", e.target.value)}
            placeholder="Need help? Ask here and we’ll point you in the right direction."
            className="min-h-[96px] resize-none text-sm rounded-xl"
          />
        </FieldRow>

        <FieldRow label="Brand Color" htmlFor="widgetBrandColor">
          <div className="flex items-center gap-3">
            <Input
              id="widgetBrandColor"
              type="color"
              value={/^#[0-9a-fA-F]{6}$/.test(formData.appearance.primaryColor || "") ? formData.appearance.primaryColor : "#F46D50"}
              onChange={(e) => updateAppearance("primaryColor", e.target.value)}
              className="h-10 w-14 cursor-pointer rounded-lg p-1"
            />
            <span className="text-sm text-muted-foreground">{formData.appearance.primaryColor || "#F46D50"}</span>
          </div>
        </FieldRow>

        <FieldRow label="Widget Position">
          <div className="grid grid-cols-3 gap-2" role="group" aria-label="Widget position">
            {([
              { value: "bottom-left", label: "Left", align: "justify-start" },
              { value: "bottom-center", label: "Center", align: "justify-center" },
              { value: "bottom-right", label: "Right", align: "justify-end" },
            ] as const).map(({ value, label, align }) => (
              <button
                key={value}
                type="button"
                aria-pressed={(formData.appearance.position || "bottom-center") === value}
                onClick={() => updateAppearance("position", value)}
                className={`flex items-center gap-3 rounded-lg border px-3 py-2.5 text-sm font-medium transition-colors cursor-pointer ${
                  (formData.appearance.position || "bottom-center") === value
                    ? "border-primary/50 bg-primary/5 text-foreground"
                    : "border-border/60 bg-background text-muted-foreground hover:border-border hover:text-foreground"
                }`}
              >
                <span className={`flex h-6 w-11 shrink-0 items-end ${align} rounded border border-current/20 p-1`} aria-hidden="true">
                  <span className="h-1.5 w-4 rounded-full bg-current" />
                </span>
                {label}
              </button>
            ))}
          </div>
          <p className="mt-1 text-xs text-muted-foreground">Places the launcher and open chat along the bottom of the page.</p>
        </FieldRow>

        <FieldRow label="Widget Logo" htmlFor="widgetLogo">
          <div className="flex items-center gap-3">
            {formData.appearance.logoUrl && (
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-border bg-background p-1.5">
                <img src={formData.appearance.logoUrl} alt="Current widget logo" className="h-full w-full object-contain" />
              </div>
            )}
            <Input
              id="widgetLogo"
              type="file"
              accept="image/png,image/jpeg,image/webp,image/svg+xml"
              disabled={isLogoUploading}
              onChange={(event) => {
                void uploadWidgetLogo(event.target.files?.[0]);
                event.target.value = "";
              }}
              className="max-w-xs cursor-pointer"
            />
            {isLogoUploading && <Loader2 className="h-4 w-4 animate-spin" aria-label="Uploading logo" />}
            {formData.appearance.logoUrl && (
              <Button type="button" variant="outline" size="sm" onClick={() => updateAppearance("logoUrl", "")}>Remove</Button>
            )}
          </div>
          <p className="mt-1 text-xs text-muted-foreground">Shown only in the outer input box. Leave empty for no logo. PNG, JPEG, WebP, or SVG up to 2 MB.</p>
        </FieldRow>

        <FieldRow label="Background Pattern" htmlFor="backgroundPattern">
          <Select
            value={formData.appearance.pattern && ['paper-sculpture', 'architectural-forms', 'conversation-canvas', 'origami', 'editorial-collage', 'ink-and-grain', 'digital-mosaic', 'kinetic-ribbons', 'constellation', 'signature-emblem'].includes(formData.appearance.pattern) ? formData.appearance.pattern : "paper-sculpture"}
            onValueChange={(value) => updateAppearance("pattern", value)}
          >
            <SelectTrigger
              id="backgroundPattern"
              className="h-10 rounded-lg border-border bg-background shadow-none focus:ring-2 focus:ring-primary/20 cursor-pointer"
            >
              <SelectValue placeholder="Select a background pattern" />
            </SelectTrigger>
            <SelectContent
              side="top"
              align="start"
              sideOffset={6}
              avoidCollisions={false}
              className="max-h-72 shadow-none"
            >
              <SelectItem value="paper-sculpture">Paper Sculpture</SelectItem>
              <SelectItem value="architectural-forms">Architectural Forms</SelectItem>
              <SelectItem value="conversation-canvas">Conversation Canvas</SelectItem>
              <SelectItem value="origami">Origami</SelectItem>
              <SelectItem value="editorial-collage">Editorial Collage</SelectItem>
              <SelectItem value="ink-and-grain">Ink & Grain</SelectItem>
              <SelectItem value="digital-mosaic">Digital Mosaic</SelectItem>
              <SelectItem value="kinetic-ribbons">Kinetic Ribbons</SelectItem>
              <SelectItem value="constellation">Constellation</SelectItem>
              <SelectItem value="signature-emblem">Signature Emblem</SelectItem>
            </SelectContent>
          </Select>
        </FieldRow>
      </div>
    ),

    ai: (
      <div className="space-y-5">
        <SectionHeader
          title="AI Configuration"
          subtitle="Control how AI responds and routes conversations."
        />

        {(isSubscriptionExpired || isQuotaExhausted) && (
          <div className="flex items-start gap-3 rounded-xl border border-destructive/25 bg-destructive/10 p-4 text-xs text-destructive dark:text-destructive">
            <span className="text-sm shrink-0">⚠️</span>
            <div className="space-y-1">
              <p className="font-semibold">AI Assistant Disabled</p>
              <p className="leading-relaxed">
                {isSubscriptionExpired
                  ? "Your organization's billing subscription is inactive or has expired."
                  : "Your monthly message quota limit is fully exhausted."}
                {" "}AI has been disabled. All incoming customer messages are routed directly to human agents so no queries are lost.
              </p>
            </div>
          </div>
        )}

        <div className="divide-y divide-border/60 overflow-hidden rounded-xl border border-border/70">
          <ToggleCard
            icon={Bot}
            label="Enable AI"
            description="Use AI to generate responses to visitor messages."
            checked={isSubscriptionExpired || isQuotaExhausted ? false : formData.ai.enabled}
            onCheckedChange={(v) => updateAi("enabled", v)}
            disabled={isSubscriptionExpired || isQuotaExhausted}
          />
          <ToggleCard
            icon={UserCheck}
            label="Fallback to human agent"
            description="Escalate to a live agent when AI confidence is low."
            checked={isSubscriptionExpired || isQuotaExhausted ? true : formData.ai.fallbackToAgent}
            onCheckedChange={(v) => updateAi("fallbackToAgent", v)}
            disabled={isSubscriptionExpired || isQuotaExhausted}
          />
        </div>
      </div>
    ),

    behavior: (
      <div className="space-y-5">
        <SectionHeader
          title="Behavior"
          subtitle="Control when and where the widget is shown to visitors."
        />
        <div className="divide-y divide-border/60 overflow-hidden rounded-xl border border-border/70">
          <ToggleCard
            icon={Eye}
            label="Show widget popup"
            description="Display the chat launcher and popup on your website."
            checked={formData.behavior.showWidget}
            onCheckedChange={(v) => updateBehavior("showWidget", v)}
          />
          <ToggleCard
            icon={Timer}
            label="Auto-open on load"
            description="Widget opens automatically for desktop visitors when they land on the page."
            checked={formData.behavior.autoOpen}
            onCheckedChange={(v) => updateBehavior("autoOpen", v)}
          />
          <ToggleCard
            icon={Smartphone}
            label="Show on mobile"
            description="Display the widget launcher on phones and small screens."
            checked={formData.behavior.showOnMobile}
            onCheckedChange={(v) => updateBehavior("showOnMobile", v)}
          />
          <ToggleCard
            icon={Monitor}
            label="Show on desktop"
            description="Display the widget launcher on desktop-sized screens."
            checked={formData.behavior.showOnDesktop}
            onCheckedChange={(v) => updateBehavior("showOnDesktop", v)}
          />
          <ToggleCard
            icon={Layers}
            label="Hide widget on selected pages"
            description="Add pages where the widget should be hidden."
            checked={formData.behavior.showOnlyOnSelectedPages}
            onCheckedChange={(v) => updateBehavior("showOnlyOnSelectedPages", v)}
          />

          {formData.behavior.showOnlyOnSelectedPages && (
            <div className="rounded-xl border border-border/60 bg-card/50 p-4 space-y-3">
              <FieldRow label="Hidden pages" htmlFor="hiddenPageRule">
                <div className="flex gap-2">
                  <Input
                    id="hiddenPageRule"
                    value={pageRuleInput}
                    onChange={(e) => {
                      setPageRuleInput(e.target.value);
                      if (pageRuleError) setPageRuleError("");
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        addHiddenPageRule();
                      }
                    }}
                    placeholder="/admin/* or https://example.com/login"
                    className="h-9 text-sm"
                  />
                  <Button
                    type="button"
                    size="icon-lg"
                    onClick={addHiddenPageRule}
                    className="cursor-pointer"
                    aria-label="Add hidden page"
                  >
                    <Plus className="h-4 w-4" />
                  </Button>
                </div>
                {pageRuleError && (
                  <p className="text-xs text-destructive mt-1">{pageRuleError}</p>
                )}
              </FieldRow>

              {(formData.behavior.allowedPageRules || []).length > 0 ? (
                <div className="flex flex-wrap gap-2">
                  {formData.behavior.allowedPageRules.map((rule: string) => (
                    <span
                      key={rule}
                      className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-border/70 bg-background px-2.5 py-1 text-xs text-foreground"
                    >
                      <span className="truncate">{rule}</span>
                      <button
                        type="button"
                        onClick={() => removeHiddenPageRule(rule)}
                        className="rounded-full text-muted-foreground hover:text-foreground cursor-pointer"
                        aria-label={`Remove ${rule}`}
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </span>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-muted-foreground">
                  Add pages where the widget should be hidden.
                </p>
              )}
            </div>
          )}
        </div>

      </div>
    ),

    conversation: (
      <div className="space-y-5">
        <SectionHeader
          title="Conversation"
          subtitle="Choose what visitor info to collect before the chat starts."
        />
        <div className="divide-y divide-border/60 overflow-hidden rounded-xl border border-border/70">
          <ToggleCard
            icon={UserCheck}
            label="Collect visitor name"
            description="Show a name field in the pre-chat form."
            checked={formData.conversation.collectUserInfo.name}
            onCheckedChange={(v) => updateCollectUserInfo("name", v)}
          />
          <ToggleCard
            icon={MessageSquareText}
            label="Collect visitor email"
            description="Ask for an email address to follow up after the chat."
            checked={formData.conversation.collectUserInfo.email}
            onCheckedChange={(v) => updateCollectUserInfo("email", v)}
          />
          <ToggleCard
            icon={Smartphone}
            label="Collect phone number"
            description="Optional phone number field for callback support."
            checked={!!formData.conversation.collectUserInfo.phone}
            onCheckedChange={(v) => updateCollectUserInfo("phone", v)}
          />
        </div>

        {/* Info callout */}
        <div className="rounded-xl bg-blue-50 dark:bg-blue-950/30 border border-blue-200/60 dark:border-blue-800/40 p-4">
          <p className="text-xs text-blue-700 dark:text-blue-300 leading-relaxed">
            <span className="font-semibold">Tip:</span> Collecting visitor info before the chat
            improves agent context and reduces back-and-forth.
          </p>
        </div>
      </div>
    ),

    features: (
      <div className="space-y-5">
        <SectionHeader
          title="Features"
          subtitle="Enable or disable advanced widget capabilities."
        />
        <div className="divide-y divide-border/60 overflow-hidden rounded-xl border border-border/70">
          <ToggleCard
            icon={Shield}
            label="Host-page DOM access"
            description="Allow the widget to read and interact with the host page's DOM."
            checked={domainAccessAllowed ? formData.features.endUserDomAccess : false}
            onCheckedChange={(v) => updateFeatures("endUserDomAccess", v)}
            disabled={!domainAccessAllowed}
          />
        </div>

        {!domainAccessAllowed ? (
          <div className="rounded-xl bg-blue-50 dark:bg-blue-950/30 border border-blue-200/60 dark:border-blue-800/40 p-4">
            <p className="text-xs text-blue-700 dark:text-blue-300 leading-relaxed">
              <span className="font-semibold">ℹ Domain Verification Required:</span> Host-page DOM access is highly privileged and can only be enabled on verified client domains. Please configure and verify your domain in the <button type="button" onClick={() => setActiveTab("domain")} className="font-bold underline cursor-pointer text-primary-emphasis hover:text-primary-emphasis/80">Domain</button> tab to unlock this feature.
            </p>
          </div>
        ) : (
          formData.features.endUserDomAccess && (
            <div className="rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200/60 dark:border-amber-800/40 p-4">
              <p className="text-xs text-amber-700 dark:text-amber-300 leading-relaxed">
                <span className="font-semibold">⚠ Security note:</span> DOM access lets the widget
                read page content and user inputs. Only enable this if you trust all embedding sites.
              </p>
            </div>
          )
        )}
      </div>
    ),

    domain: (
      <div className="space-y-5">
        <SectionHeader
          title="Verified Domains"
          subtitle="Control every domain where this widget is allowed to run."
        />

        <div className="rounded-xl border border-border/70 bg-muted/15 p-4">
          <FieldRow label="Add a domain" htmlFor="newVerifiedDomain">
            <div className="flex flex-col gap-2 sm:flex-row">
              <Input
                id="newVerifiedDomain"
                value={newDomain}
                onChange={(event) => setNewDomain(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.preventDefault();
                    if (newDomain.trim()) {
                      addDomain.mutate(
                        {
                          domain: newDomain,
                          includeSubdomains: true,
                        },
                        {
                          onSuccess: () => {
                            setNewDomain("");
                            toast.success("Domain added");
                          },
                          onError: (error) => toast.error(error.message),
                        },
                      );
                    }
                  }
                }}
                placeholder="example.com"
                className="h-10 flex-1 text-sm"
              />
              <Button
                type="button"
                disabled={!newDomain.trim() || addDomain.isPending}
                onClick={() =>
                  addDomain.mutate(
                    {
                      domain: newDomain,
                      includeSubdomains: true,
                    },
                    {
                      onSuccess: () => {
                        setNewDomain("");
                        toast.success("Domain added");
                      },
                      onError: (error) => toast.error(error.message),
                    },
                  )
                }
                className="h-10 px-5"
              >
                {addDomain.isPending ? (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                ) : (
                  <Plus className="mr-2 h-4 w-4" />
                )}
                Add domain
              </Button>
            </div>
          </FieldRow>
          <p className="mt-2 text-[10px] text-muted-foreground">
            {domainVerificationRequired
              ? "Verify the main domain once. All current and future subdomains are authorized automatically."
              : "DNS verification is skipped in this development environment."}
          </p>
        </div>

        <div className="space-y-3">
          {verifiedDomains.length === 0 && (
            <div className="rounded-xl border border-dashed border-border p-8 text-center">
              <Globe className="mx-auto mb-2 h-5 w-5 text-muted-foreground" />
              <p className="text-sm font-medium">No domains configured</p>
              <p className="mt-1 text-xs text-muted-foreground">
                Add the first website where visitors will use this widget.
              </p>
            </div>
          )}

          {verifiedDomains.map((domain) => {
            const isVerified = domain.status === "verified";
            const isRemovingThis =
              removeDomain.isPending && removeDomain.variables === domain._id;
            const isVerifyingThis =
              verifyDomain.isPending && verifyDomain.variables === domain._id;

            return (
              <div
                key={domain._id}
                className="space-y-4 rounded-xl border border-border/70 bg-card p-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-foreground">
                      {domain.domain}
                    </p>
                    <p className="mt-0.5 text-[11px] text-muted-foreground">
                      Domain and all subdomains
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <Badge
                      className={
                        isVerified
                          ? "border-green-500/20 bg-green-500/10 text-green-600 dark:text-green-400"
                          : "border-amber-500/20 bg-amber-500/10 text-amber-600 dark:text-amber-400"
                      }
                    >
                      {isVerified ? "Verified" : "Pending"}
                    </Badge>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      disabled={isRemovingThis}
                      onClick={() =>
                        setDomainToRemove({
                          id: domain._id,
                          domain: domain.domain,
                        })
                      }
                      aria-label={`Remove ${domain.domain}`}
                      className="h-8 w-8 text-muted-foreground hover:text-destructive"
                    >
                      {isRemovingThis ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Trash2 className="h-4 w-4" />
                      )}
                    </Button>
                  </div>
                </div>

                {!isVerified && domain.verificationToken && (
                  <div className="space-y-3 rounded-lg border border-border/50 bg-muted/25 p-3">
                    <p className="text-xs leading-relaxed text-muted-foreground">
                      Add this TXT record at the root of{" "}
                      <strong>{domain.domain}</strong>, then verify it.
                    </p>
                    <div className="grid grid-cols-2 gap-2 text-xs">
                      <div>
                        <span className="block text-[10px] font-semibold uppercase text-muted-foreground">
                          Type
                        </span>
                        <span className="font-mono">TXT</span>
                      </div>
                      <div>
                        <span className="block text-[10px] font-semibold uppercase text-muted-foreground">
                          Host / Name
                        </span>
                        <span className="font-mono">@</span>
                      </div>
                    </div>
                    <div>
                      <span className="mb-1 block text-[10px] font-semibold uppercase text-muted-foreground">
                        Value
                      </span>
                      <div className="flex gap-2">
                        <input
                          readOnly
                          value={domain.verificationToken}
                          className="min-w-0 flex-1 rounded-none border border-border/40 bg-background px-2.5 py-1.5 font-mono text-xs"
                        />
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            navigator.clipboard.writeText(
                              domain.verificationToken || "",
                            );
                            setCopiedDomainId(domain._id);
                            setTimeout(() => setCopiedDomainId(null), 2000);
                          }}
                          className="h-8 px-2.5"
                        >
                          {copiedDomainId === domain._id ? (
                            <Check className="h-3.5 w-3.5 text-green-500" />
                          ) : (
                            <Copy className="h-3.5 w-3.5" />
                          )}
                        </Button>
                      </div>
                    </div>
                    <Button
                      type="button"
                      disabled={isVerifyingThis}
                      onClick={() =>
                        verifyDomain.mutate(domain._id, {
                          onSuccess: () =>
                            toast.success(`${domain.domain} verified`),
                          onError: (error) =>
                            toast.error(
                              error.message || "DNS verification failed",
                            ),
                        })
                      }
                      className="w-full"
                    >
                      {isVerifyingThis && (
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      )}
                      Verify domain
                    </Button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    ),
  };

  /* ── Render ─────────────────────────────────────────────────────────── */

  return (
    <>
    <section className="grid min-w-0 overflow-hidden rounded-xl border border-border bg-card lg:grid-cols-[14rem_minmax(0,1fr)]">
      <aside className="border-b border-border/70 bg-muted/10 p-3 lg:border-b-0 lg:border-r">
        <nav aria-label="Widget settings sections">
          <ul className="flex gap-1 overflow-x-auto pb-1 [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden lg:block lg:space-y-1.5 lg:overflow-visible lg:pb-0">
            {tabs.map(({ id, label, icon: Icon, badge }) => {
              const active = visibleTab === id;
              return (
                <li key={id} className="shrink-0 lg:w-full">
                  <button
                    type="button"
                    onClick={() => setActiveTab(id)}
                    className={`relative flex min-w-max items-center gap-2.5 rounded-lg px-2.5 py-2.5 text-sm font-medium transition-colors cursor-pointer lg:w-full lg:min-w-0 ${
                      active
                        ? "bg-background text-foreground ring-1 ring-border/60"
                        : "text-muted-foreground hover:bg-background/60 hover:text-foreground"
                    }`}
                  >
                    <span
                      className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-md transition-colors ${
                        active ? "bg-primary/10 text-primary-emphasis" : "text-muted-foreground"
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                    </span>
                    <span className="lg:min-w-0 lg:flex-1 lg:text-left">{label}</span>
                    {badge && (
                      <Badge className="h-5 whitespace-nowrap border-border/70 bg-muted px-1.5 py-0 text-[9px] font-medium text-muted-foreground">
                        {badge}
                      </Badge>
                    )}
                    {active && (
                      <span className="absolute inset-y-2 left-0 hidden w-0.5 rounded-full bg-primary lg:block" />
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
        </nav>
      </aside>

      <div className="min-w-0 p-5 sm:p-6">
        <div className="mx-auto max-w-4xl space-y-7">
          {visibleTab === "general" && beforeContent}
          {panels[visibleTab] && (
            <div>
              {panels[visibleTab]}
            </div>
          )}
        </div>
      </div>
    </section>

    <DeleteConfirmDialog
      isOpen={domainToRemove !== null}
      onClose={() => {
        if (!removeDomain.isPending) setDomainToRemove(null);
      }}
      onConfirm={() => {
        if (!domainToRemove) return;
        removeDomain.mutate(domainToRemove.id, {
          onSuccess: () => {
            toast.success(`${domainToRemove.domain} removed`);
            setDomainToRemove(null);
          },
          onError: (error) => toast.error(error.message),
        });
      }}
      title="Remove verified domain?"
      description={
        domainToRemove
          ? `The widget will stop working on ${domainToRemove.domain} and its subdomains. This action cannot be undone.`
          : undefined
      }
      itemName={domainToRemove?.domain}
      isDeleting={
        removeDomain.isPending &&
        removeDomain.variables === domainToRemove?.id
      }
    />
    </>
  );
}

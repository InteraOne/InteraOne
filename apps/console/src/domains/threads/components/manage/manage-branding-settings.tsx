import type { FormEvent, RefObject } from "react";
import { ImagePlus, Trash2 } from "lucide-react";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import type { ThreadManagement, ThreadSettings } from "../../types/types";
import { ToggleSwitch } from "./manage-shared";

interface ManageBrandingSettingsProps {
  portal: ThreadManagement;
  settings: ThreadSettings;
  changedCount: number;
  busy: boolean;
  uploading: boolean;
  fileRef: RefObject<HTMLInputElement | null>;
  onChange: (patch: Partial<ThreadSettings>) => void;
  onDiscard: () => void;
  onUploadLogo: (file?: File) => Promise<void>;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
}

const ACCENT_PRESETS = [
  { name: "Forest", value: "#32685b" },
  { name: "Coral", value: "#f46d50" },
  { name: "Espresso", value: "#38201b" },
  { name: "Indigo", value: "#4f70b5" },
  { name: "Emerald", value: "#10b981" },
  { name: "Slate", value: "#334155" },
] as const;

const HEX_COLOR_PATTERN = /^#[0-9a-f]{6}$/i;

export function ManageBrandingSettings({
  portal,
  settings,
  changedCount,
  busy,
  uploading,
  fileRef,
  onChange,
  onDiscard,
  onUploadLogo,
  onSubmit,
}: ManageBrandingSettingsProps) {
  const isDirty = changedCount > 0;
  const activeLogo = settings.logoUrl || portal.organizationLogoUrl;
  const usingCustomLogo = Boolean(settings.logoUrl);
  const accentValid = HEX_COLOR_PATTERN.test(settings.accent.trim());

  return (
    <form onSubmit={onSubmit} className="mt-6 space-y-6">
      <div className="grid gap-6 lg:grid-cols-2 lg:items-stretch">
        {/* Left Column: Brand Identity */}
        <section className="flex flex-col rounded-xl border border-border/60 bg-card p-6 shadow-2xs">
          <div>
            <h2 className="text-[15px] font-semibold tracking-[-0.015em] text-foreground">
              Brand identity
            </h2>
            <p className="mt-1 text-xs text-muted-foreground">
              Customize your portal heading, logo, and primary accent color.
            </p>
          </div>

          <div className="mt-6 flex-1 space-y-6">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label htmlFor="portal-heading" className="text-xs font-medium">
                  Portal heading
                </Label>
                <span className="text-[11px] tabular-nums text-muted-foreground">
                  {settings.title.length}/80
                </span>
              </div>
              <Input
                id="portal-heading"
                maxLength={80}
                placeholder="Support & community"
                value={settings.title}
                onChange={(event) => onChange({ title: event.target.value })}
                className="h-9 rounded-lg border-border/70 bg-background text-sm shadow-none"
              />
              <p className="text-xs text-muted-foreground">
                Shown in the welcome header of your customer portal.
              </p>
            </div>

            <div className="space-y-2.5 border-t border-border/50 pt-6">
              <div className="flex items-center justify-between">
                <Label className="text-xs font-medium">Portal logo</Label>
                <span className="text-[11px] text-muted-foreground">
                  {usingCustomLogo
                    ? "Custom portal logo"
                    : portal.organizationLogoUrl
                      ? "Workspace default"
                      : "Monogram fallback"}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-4">
                <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-border/60 bg-muted/30">
                  {activeLogo ? (
                    <img
                      src={activeLogo}
                      alt="Portal logo preview"
                      className="h-full w-full object-contain p-1.5"
                    />
                  ) : (
                    <ImagePlus
                      className="h-5 w-5 text-muted-foreground"
                      aria-hidden="true"
                    />
                  )}
                </div>

                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      ref={fileRef}
                      className="hidden"
                      type="file"
                      accept="image/png,image/jpeg"
                      onChange={(event) =>
                        void onUploadLogo(event.target.files?.[0])
                      }
                    />
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={uploading}
                      onClick={() => fileRef.current?.click()}
                      className="cursor-pointer rounded-lg"
                    >
                      <ImagePlus className="h-3.5 w-3.5" />
                      {uploading ? "Uploading…" : "Upload logo"}
                    </Button>
                    {usingCustomLogo && (
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() => onChange({ logoUrl: "", logoKey: "" })}
                        className="cursor-pointer text-muted-foreground hover:text-destructive"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Remove
                      </Button>
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground">
                    PNG or JPEG up to 2 MB. Defaults to your workspace logo.
                  </p>
                </div>
              </div>
            </div>

            <div className="space-y-2.5 border-t border-border/50 pt-6">
              <Label
                htmlFor="portal-accent-hex"
                className="text-xs font-medium"
              >
                Accent color
              </Label>
              <div className="flex flex-wrap items-center gap-3">
                <div className="flex items-center gap-2">
                  {ACCENT_PRESETS.map((preset) => {
                    const selected =
                      settings.accent.toLowerCase() ===
                      preset.value.toLowerCase();
                    return (
                      <button
                        key={preset.value}
                        type="button"
                        title={preset.name}
                        aria-label={`Use ${preset.name} accent (${preset.value})`}
                        aria-pressed={selected}
                        onClick={() => onChange({ accent: preset.value })}
                        className={`h-6 w-6 cursor-pointer rounded-full border transition-transform hover:scale-105 ${
                          selected
                            ? "ring-2 ring-ring ring-offset-2 ring-offset-card"
                            : "border-border"
                        }`}
                        style={{ backgroundColor: preset.value }}
                      />
                    );
                  })}
                </div>

                <div
                  className={`inline-flex h-9 items-center gap-2 rounded-lg border bg-background px-2.5 ${
                    accentValid ? "border-border/70" : "border-destructive"
                  }`}
                >
                  <input
                    aria-label="Accent color picker"
                    type="color"
                    value={accentValid ? settings.accent : "#32685b"}
                    onChange={(event) =>
                      onChange({ accent: event.target.value })
                    }
                    className="h-5 w-5 cursor-pointer appearance-none border-0 bg-transparent p-0"
                  />
                  <input
                    id="portal-accent-hex"
                    aria-label="Accent hex code"
                    aria-invalid={!accentValid}
                    maxLength={7}
                    className="w-20 bg-transparent font-mono text-xs text-foreground outline-none"
                    value={settings.accent}
                    onChange={(event) =>
                      onChange({ accent: event.target.value })
                    }
                  />
                </div>
              </div>
              {!accentValid && (
                <p role="alert" className="text-xs text-destructive">
                  Enter a valid 6-digit hex color (for example, #32685b).
                </p>
              )}
            </div>
          </div>
        </section>

        {/* Right Column: Portal Availability + AI Automation */}
        <div className="flex flex-col gap-6">
          <section className="flex flex-1 flex-col justify-between rounded-xl border border-border/60 bg-card p-6 shadow-2xs">
            <div>
              <h2 className="text-[15px] font-semibold tracking-[-0.015em] text-foreground">
                Portal availability
              </h2>
              <p className="mt-1 text-xs text-muted-foreground">
                Control whether customers can access your hosted portal and
                connected custom domains.
              </p>
            </div>

            <div className="mt-6 flex items-center justify-between gap-6 border-t border-border/50 pt-5">
              <div className="space-y-0.5">
                <p className="text-sm font-medium text-foreground">
                  Publish customer portal
                </p>
                <p className="text-xs leading-relaxed text-muted-foreground">
                  {settings.enabled
                    ? "Your portal is live and accessible to customers."
                    : "Unpublished portals return an unavailable notice to visitors."}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-2.5">
                <span className="text-xs font-medium text-muted-foreground">
                  {settings.enabled ? "Live" : "Off"}
                </span>
                <ToggleSwitch
                  checked={settings.enabled}
                  onChange={(enabled) => onChange({ enabled })}
                  label="Publish customer portal"
                />
              </div>
            </div>
          </section>

          <section className="flex flex-1 flex-col justify-between rounded-xl border border-border/60 bg-card p-6 shadow-2xs">
            <div>
              <h2 className="text-[15px] font-semibold tracking-[-0.015em] text-foreground">
                AI automation
              </h2>
              <p className="mt-1 text-xs text-muted-foreground">
                Configure automated first responses on private customer support
                threads.
              </p>
            </div>

            <div className="mt-6 flex items-center justify-between gap-6 border-t border-border/50 pt-5">
              <div className="space-y-0.5">
                <p className="text-sm font-medium text-foreground">
                  AI-first private support
                </p>
                <p className="text-xs leading-relaxed text-muted-foreground">
                  Let your AI assistant reply first on private support threads
                  and preserve full context on human handoff.
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-2.5">
                <span className="text-xs font-medium text-muted-foreground">
                  {settings.aiEnabled ? "On" : "Off"}
                </span>
                <ToggleSwitch
                  checked={settings.aiEnabled}
                  onChange={(aiEnabled) => onChange({ aiEnabled })}
                  label="AI-first private support"
                />
              </div>
            </div>
          </section>
        </div>
      </div>

      {/* Single Save / Discard Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border/60 bg-card px-6 py-4 shadow-2xs">
        <span
          className="inline-flex items-center gap-2 text-xs text-muted-foreground"
          aria-live="polite"
        >
          <span
            className={`h-1.5 w-1.5 rounded-full ${
              isDirty ? "bg-amber-500" : "bg-emerald-500"
            }`}
            aria-hidden="true"
          />
          {isDirty
            ? `${changedCount} unsaved ${
                changedCount === 1 ? "change" : "changes"
              }`
            : "All changes saved"}
        </span>

        <div className="flex items-center gap-2">
          {isDirty && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={busy}
              onClick={onDiscard}
              className="cursor-pointer rounded-lg"
            >
              Discard
            </Button>
          )}
          <Button
            type="submit"
            size="sm"
            disabled={!isDirty || !accentValid || busy}
            className="cursor-pointer rounded-lg"
          >
            {busy ? "Saving…" : "Save changes"}
          </Button>
        </div>
      </div>
    </form>
  );
}

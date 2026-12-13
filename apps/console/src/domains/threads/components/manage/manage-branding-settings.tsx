import { type FormEvent, type RefObject } from "react";
import { ImagePlus, Trash2 } from "lucide-react";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import type { ThreadManagement, ThreadSettings } from "../../types/types";

interface ManageBrandingSettingsProps {
  portal: ThreadManagement;
  settings: ThreadSettings;
  hasDraft: boolean;
  busy: boolean;
  uploading: boolean;
  fileRef: RefObject<HTMLInputElement | null>;
  onChange: (patch: Partial<ThreadSettings>) => void;
  onDiscard: () => void;
  onUploadLogo: (file?: File) => Promise<void>;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
}

const ACCENT_PRESETS = [
  { name: "Coral", value: "#f46d50" },
  { name: "Espresso", value: "#38201b" },
  { name: "Indigo", value: "#4f70b5" },
  { name: "Emerald", value: "#10b981" },
  { name: "Slate", value: "#334155" },
] as const;

function ToggleSwitch({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 ${
        checked
          ? "bg-primary"
          : "bg-foreground/20 hover:bg-foreground/30"
      }`}
    >
      <span
        className={`pointer-events-none inline-block h-4 w-4 rounded-full bg-white shadow-sm transition-transform ${
          checked ? "translate-x-6" : "translate-x-1"
        }`}
      />
    </button>
  );
}

export function ManageBrandingSettings({
  portal,
  settings,
  hasDraft,
  busy,
  uploading,
  fileRef,
  onChange,
  onDiscard,
  onUploadLogo,
  onSubmit,
}: ManageBrandingSettingsProps) {
  const activeLogo = settings.logoUrl || portal.organizationLogoUrl;

  return (
    <section className="mt-6 border border-border bg-card">
      <form onSubmit={onSubmit}>
        <div className="grid divide-y divide-border lg:grid-cols-2 lg:divide-x lg:divide-y-0">
          {/* Left Column: Availability & AI */}
          <div className="flex flex-col">
            <div className="border-b border-border bg-muted/20 px-6 py-4">
              <h2 className="text-sm font-semibold text-foreground">
                Availability &amp; AI
              </h2>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Control portal visibility and automated support responses.
              </p>
            </div>

            <div className="flex-1 divide-y divide-border/70">
              <div className="flex items-start justify-between gap-6 p-6">
                <div className="space-y-1">
                  <p className="text-sm font-medium text-foreground">
                    Publish customer portal
                  </p>
                  <p className="text-xs leading-relaxed text-muted-foreground">
                    Make your hosted URL and verified custom domains accessible
                    to customers.
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-2.5 pt-0.5">
                  <span className="text-xs font-medium text-muted-foreground">
                    {settings.enabled ? "Live" : "Draft"}
                  </span>
                  <ToggleSwitch
                    checked={settings.enabled}
                    onChange={(enabled) => onChange({ enabled })}
                    label="Publish customer portal"
                  />
                </div>
              </div>

              <div className="flex items-start justify-between gap-6 p-6">
                <div className="space-y-1">
                  <p className="text-sm font-medium text-foreground">
                    AI-first private support
                  </p>
                  <p className="text-xs leading-relaxed text-muted-foreground">
                    Let the AI assistant reply first on private support threads
                    and preserve context when a teammate takes over.
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-2.5 pt-0.5">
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
            </div>

            <div className="flex items-center justify-between gap-3 border-t border-border/70 bg-muted/15 px-6 py-3.5 text-xs">
              <span className="text-muted-foreground">
                Customer email sign-in
              </span>
              <span
                className={`inline-flex items-center gap-1.5 font-medium ${
                  portal.emailAvailable
                    ? "text-emerald-700 dark:text-emerald-300"
                    : "text-amber-700 dark:text-amber-300"
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    portal.emailAvailable ? "bg-emerald-500" : "bg-amber-500"
                  }`}
                />
                {portal.emailAvailable
                  ? "Email codes active"
                  : "Requires platform email config"}
              </span>
            </div>
          </div>

          {/* Right Column: Identity & Theme */}
          <div className="flex flex-col">
            <div className="border-b border-border bg-muted/20 px-6 py-4">
              <h2 className="text-sm font-semibold text-foreground">
                Identity &amp; appearance
              </h2>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Customize your portal heading, logo, and primary accent color.
              </p>
            </div>

            <div className="space-y-6 p-6">
              <div className="space-y-1.5">
                <Label htmlFor="portal-heading">Portal heading</Label>
                <Input
                  id="portal-heading"
                  maxLength={80}
                  placeholder="Support & community"
                  value={settings.title}
                  onChange={(event) => onChange({ title: event.target.value })}
                  className="h-9 bg-card shadow-none"
                />
                <p className="text-xs text-muted-foreground">
                  Shown in the welcome header of your customer portal.
                </p>
              </div>

              <div className="space-y-2">
                <Label>Portal logo</Label>
                <div className="flex flex-wrap items-center gap-4">
                  <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-border bg-muted/20">
                    {activeLogo ? (
                      <img
                        src={activeLogo}
                        alt="Portal logo preview"
                        className="h-full w-full object-contain p-1.5"
                      />
                    ) : (
                      <ImagePlus className="h-5 w-5 text-muted-foreground" />
                    )}
                  </div>

                  <div className="space-y-2">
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
                        className="cursor-pointer"
                      >
                        <ImagePlus className="h-3.5 w-3.5" />
                        {uploading ? "Uploading…" : "Upload logo"}
                      </Button>
                      {settings.logoUrl && (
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

              <div className="space-y-2">
                <Label htmlFor="portal-accent-hex">Accent color</Label>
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
                          aria-label={`Use ${preset.name} accent`}
                          onClick={() => onChange({ accent: preset.value })}
                          className={`h-6 w-6 cursor-pointer rounded-full border transition-transform hover:scale-110 ${
                            selected
                              ? "ring-2 ring-ring ring-offset-2 ring-offset-card"
                              : "border-border"
                          }`}
                          style={{ backgroundColor: preset.value }}
                        />
                      );
                    })}
                  </div>

                  <div className="inline-flex h-9 items-center gap-2 rounded-lg border border-input bg-card px-2.5">
                    <input
                      aria-label="Accent color picker"
                      type="color"
                      value={settings.accent}
                      onChange={(event) =>
                        onChange({ accent: event.target.value })
                      }
                      className="h-5 w-5 cursor-pointer appearance-none rounded border-0 bg-transparent p-0"
                    />
                    <input
                      id="portal-accent-hex"
                      aria-label="Accent hex code"
                      className="w-20 bg-transparent font-mono text-sm text-foreground outline-none"
                      value={settings.accent}
                      onChange={(event) =>
                        onChange({ accent: event.target.value })
                      }
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Footer Action Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border bg-muted/20 px-6 py-3.5">
          <span className="inline-flex items-center gap-2 text-xs text-muted-foreground">
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                hasDraft ? "bg-amber-500" : "bg-emerald-500"
              }`}
            />
            {hasDraft ? "Unsaved changes" : "All changes saved"}
          </span>

          <div className="flex items-center gap-2">
            {hasDraft && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={busy}
                onClick={onDiscard}
                className="cursor-pointer"
              >
                Discard
              </Button>
            )}
            <Button
              type="submit"
              size="sm"
              disabled={!hasDraft || busy}
              className="cursor-pointer"
            >
              {busy ? "Saving…" : "Save changes"}
            </Button>
          </div>
        </div>
      </form>
    </section>
  );
}

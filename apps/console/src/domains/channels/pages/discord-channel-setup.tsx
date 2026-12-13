import { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Loader2,
  ShieldCheck,
} from "lucide-react";
import { DiscordIcon } from "@/shared/ui/channel-icon";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { useDiscordChannel, useStartDiscordOAuth } from "../hooks/use-channels";
import {
  ChannelSetupLayout,
  SetupField,
  setupInputClassName,
} from "../components/channel-setup-layout";

type Step = "connect" | "success";

function StepIndicator({ current }: { current: Step }) {
  const steps: Array<{ key: Step; label: string }> = [
    { key: "connect", label: "Authorize Server" },
    { key: "success", label: "Connection Active" },
  ];
  const currentIdx = steps.findIndex((s) => s.key === current);
  return (
    <div className="mb-8 flex items-center gap-2">
      {steps.map((s, i) => (
        <div key={s.key} className="flex items-center gap-2">
          <div
            className={`flex h-7 w-7 items-center justify-center rounded-full text-xs font-bold transition-all duration-300 ${
              i < currentIdx
                ? "bg-[#5865F2] text-white"
                : i === currentIdx
                  ? "bg-[#5865F2] text-white ring-4 ring-[#5865F2]/20"
                  : "bg-muted text-muted-foreground"
            }`}
          >
            {i < currentIdx ? <CheckCircle2 className="h-4 w-4" /> : i + 1}
          </div>
          <span
            className={`hidden text-sm font-medium sm:block ${
              i === currentIdx ? "text-foreground" : "text-muted-foreground"
            }`}
          >
            {s.label}
          </span>
          {i < steps.length - 1 && (
            <div
              className={`mx-1 h-px w-8 transition-all duration-500 sm:w-12 ${
                i < currentIdx ? "bg-[#5865F2]" : "bg-border"
              }`}
            />
          )}
        </div>
      ))}
    </div>
  );
}

function CopyableUrl({ label, value }: { label: string; value: string }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    await navigator.clipboard.writeText(value);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="space-y-1.5">
      <span className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
        {label}
      </span>
      <div className="flex items-center gap-2 rounded-lg border border-border bg-muted/50 px-3 py-2 font-mono text-xs">
        <span className="flex-1 truncate text-foreground/85">{value}</span>
        <button
          type="button"
          onClick={handleCopy}
          className="shrink-0 cursor-pointer rounded-md p-1 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
          title="Copy"
        >
          {copied ? (
            <Check className="h-3.5 w-3.5 text-emerald-500" />
          ) : (
            <Copy className="h-3.5 w-3.5" />
          )}
        </button>
      </div>
    </div>
  );
}

export function DiscordChannelSetupPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { data: discordChannel, isLoading: discordLoading, refetch } = useDiscordChannel();
  const startOAuthMutation = useStartDiscordOAuth();

  const [name, setName] = useState("Support Discord");
  const [nameError, setNameError] = useState<string | undefined>();

  const oauthConnectedParam = searchParams.get("discord_connected") === "1";
  const oauthErrorParam = searchParams.get("discord_error") || "";

  useEffect(() => {
    if (oauthConnectedParam) {
      void refetch();
    }
  }, [oauthConnectedParam, refetch]);

  const apiBase = import.meta.env.VITE_API_URL || "http://localhost:3002/api/v1";
  const hostBase = apiBase.replace(/\/api\/v1\/?$/, "");
  const redirectUrl = `${hostBase}/api/v1/channels/discord/oauth/callback`;

  const isConnected = Boolean(discordChannel) || oauthConnectedParam;
  const step: Step = isConnected ? "success" : "connect";

  const handleConnect = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (trimmed.length < 2) {
      setNameError("Channel Name must be at least 2 characters");
      return;
    }
    setNameError(undefined);

    try {
      const response = await startOAuthMutation.mutateAsync({ name: trimmed });
      const authUrl = response?.data?.url;
      if (authUrl) {
        window.location.assign(authUrl);
      }
    } catch {
      // Error surfaced via startOAuthMutation.error
    }
  };

  return (
    <ChannelSetupLayout
      icon={<DiscordIcon className="h-6 w-6" />}
      eyebrow="Discord integration"
      title="Connect your Discord server"
      description="Let community members reach your AI agent and support team via Discord DMs, server channels, and @mentions."
      benefits={[
        "Official Discord OAuth2 bot installation",
        "Real-time Gateway events with auto-reconnect",
        "Routes through AI RAG, tools, and human escalation",
      ]}
      onBack={() => navigate("/dashboard/channels")}
    >
      <StepIndicator current={step} />

      {step === "connect" && (
        <div className="space-y-6">
          {oauthErrorParam && (
            <div className="flex items-start gap-3 rounded-lg border border-destructive/25 bg-destructive/10 p-4 text-sm text-destructive">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <div>
                <p className="font-semibold">Discord connection was not completed</p>
                <p className="mt-1 text-xs opacity-90">{oauthErrorParam}</p>
              </div>
            </div>
          )}

          <form onSubmit={handleConnect} noValidate className="space-y-5">
            <SetupField
              htmlFor="discord-channel-name"
              label="Internal channel name"
              hint="A friendly label your team will see in InteraOne, such as “Community Support Discord”."
              error={nameError}
            >
              <Input
                id="discord-channel-name"
                placeholder="Support Discord"
                className={setupInputClassName}
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  if (nameError && e.target.value.trim().length >= 2) {
                    setNameError(undefined);
                  }
                }}
              />
            </SetupField>

            <div className="space-y-3 rounded-xl border border-border bg-muted/20 p-4">
              <p className="text-sm font-semibold text-foreground">
                OAuth2 Redirect URI
              </p>
              <p className="text-xs leading-5 text-muted-foreground">
                Ensure this Redirect URI is added under your Discord Application&apos;s OAuth2 settings and that the Message Content intent is enabled in the Bot tab:
              </p>
              <CopyableUrl label="Redirect URI" value={redirectUrl} />
            </div>

            {startOAuthMutation.isError && (
              <div className="rounded-lg border border-destructive/20 bg-destructive/10 p-3 text-sm text-destructive">
                {(startOAuthMutation.error as Error)?.message ||
                  "Unable to start Discord OAuth2 flow."}
              </div>
            )}

            <Button
              type="submit"
              className="h-11 w-full cursor-pointer rounded-lg bg-[#5865F2] text-white hover:bg-[#4752C4]"
              size="lg"
              disabled={startOAuthMutation.isPending || discordLoading}
            >
              {startOAuthMutation.isPending ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Redirecting to Discord…
                </>
              ) : (
                <>
                  <DiscordIcon className="mr-2 h-4 w-4" />
                  Connect with Discord
                  <ExternalLink className="ml-2 h-3.5 w-3.5 opacity-80" />
                </>
              )}
            </Button>
          </form>
        </div>
      )}

      {step === "success" && (
        <div className="space-y-6">
          <div className="flex items-start gap-3 rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-4">
            <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-emerald-500" />
            <div>
              <p className="text-sm font-semibold text-foreground">
                Discord server connected successfully!
              </p>
              <p className="mt-1 text-sm text-muted-foreground">
                Your Discord bot is installed and connected via Gateway. Server messages, @mentions, and DMs will route through your AI agent and unified inbox.
              </p>
            </div>
          </div>

          <div className="space-y-4 rounded-xl border border-border bg-muted/20 p-4">
            <p className="text-sm font-semibold">Server Configuration</p>
            <div className="space-y-2 text-sm">
              <div className="flex justify-between border-b border-border/60 py-1.5">
                <span className="text-muted-foreground">Server</span>
                <span className="font-medium text-foreground">
                  {discordChannel?.config.discord?.guildName || "Connected Server"}
                </span>
              </div>
              {discordChannel?.config.discord?.guildId && (
                <div className="flex justify-between border-b border-border/60 py-1.5">
                  <span className="text-muted-foreground">Guild ID</span>
                  <span className="font-mono text-xs text-foreground">
                    {discordChannel.config.discord.guildId}
                  </span>
                </div>
              )}
              {discordChannel?.config.discord?.botUsername && (
                <div className="flex justify-between border-b border-border/60 py-1.5">
                  <span className="text-muted-foreground">Bot</span>
                  <span className="font-mono text-xs text-foreground">
                    @{discordChannel.config.discord.botUsername}
                  </span>
                </div>
              )}
              <div className="flex justify-between py-1.5">
                <span className="text-muted-foreground">Status</span>
                <span className="flex items-center gap-1 font-semibold text-emerald-500">
                  <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-500" />
                  Connected
                </span>
              </div>
            </div>

            <CopyableUrl label="OAuth2 Redirect URI" value={redirectUrl} />
          </div>

          <Button
            onClick={() => navigate("/dashboard/channels")}
            className="w-full cursor-pointer bg-[#5865F2] text-white hover:bg-[#4752C4]"
            size="lg"
          >
            <CheckCircle2 className="mr-2 h-4 w-4" />
            Finish Setup
          </Button>
        </div>
      )}
    </ChannelSetupLayout>
  );
}

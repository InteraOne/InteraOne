import { useEffect, useRef, useState } from "react";
import type { ClipboardEvent, FormEvent, KeyboardEvent } from "react";
import {
  AlertCircle,
  ArrowRight,
  KeyRound,
  Mail,
  MessageCircle,
  RotateCw,
} from "lucide-react";
import { cn } from "@/shared/lib/utils";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/shared/ui/dialog";
import { Loader } from "@/shared/ui/loader";
import { portalInputClass, portalPrimaryBtnClass } from "./portal-constants";

type PortalAuthDialogProps = {
  open: boolean;
  organizationName?: string;
  logoUrl?: string;
  email: string;
  sent: boolean;
  busy: boolean;
  error?: string;
  onOpenChange: (open: boolean) => void;
  onEmailChange: (email: string) => void;
  onSubmit: (code: FormDataEntryValue | null) => void;
  onResend?: () => void;
  onResetCode: () => void;
};

const OTP_LENGTH = 6;

export function PortalAuthDialog({
  open,
  organizationName,
  logoUrl,
  email,
  sent,
  busy,
  error,
  onOpenChange,
  onEmailChange,
  onSubmit,
  onResend,
  onResetCode,
}: PortalAuthDialogProps) {
  const [digits, setDigits] = useState<string[]>(() =>
    Array.from({ length: OTP_LENGTH }, () => ""),
  );
  const inputRefs = useRef<Array<HTMLInputElement | null>>([]);
  const code = digits.join("");

  const resetDigits = () =>
    setDigits(Array.from({ length: OTP_LENGTH }, () => ""));

  useEffect(() => {
    if (!sent || !open) return;
    const timer = window.setTimeout(() => {
      inputRefs.current[0]?.focus();
    }, 30);
    return () => window.clearTimeout(timer);
  }, [sent, open]);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    onSubmit(sent ? code : null);
  }

  function updateDigit(index: number, raw: string) {
    const cleaned = raw.replace(/\D/g, "");
    if (!cleaned) {
      setDigits((prev) => {
        const next = [...prev];
        next[index] = "";
        return next;
      });
      return;
    }

    if (cleaned.length > 1) {
      const chars = cleaned.slice(0, OTP_LENGTH).split("");
      setDigits((prev) => {
        const next = [...prev];
        for (let i = 0; i < OTP_LENGTH; i++) {
          next[i] = chars[i] ?? "";
        }
        return next;
      });
      const focusIdx = Math.min(chars.length, OTP_LENGTH - 1);
      inputRefs.current[focusIdx]?.focus();
      return;
    }

    setDigits((prev) => {
      const next = [...prev];
      next[index] = cleaned;
      return next;
    });
    if (index < OTP_LENGTH - 1) {
      inputRefs.current[index + 1]?.focus();
    }
  }

  function handleKeyDown(index: number, event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Backspace" && !digits[index] && index > 0) {
      event.preventDefault();
      setDigits((prev) => {
        const next = [...prev];
        next[index - 1] = "";
        return next;
      });
      inputRefs.current[index - 1]?.focus();
    } else if (event.key === "ArrowLeft" && index > 0) {
      event.preventDefault();
      inputRefs.current[index - 1]?.focus();
    } else if (event.key === "ArrowRight" && index < OTP_LENGTH - 1) {
      event.preventDefault();
      inputRefs.current[index + 1]?.focus();
    }
  }

  function handlePaste(event: ClipboardEvent<HTMLInputElement>) {
    const pasted = event.clipboardData
      ?.getData("text")
      .replace(/\D/g, "")
      .slice(0, OTP_LENGTH);
    if (!pasted) return;
    event.preventDefault();
    const chars = pasted.split("");
    setDigits(
      Array.from({ length: OTP_LENGTH }, (_, i) => chars[i] ?? ""),
    );
    const focusIdx = Math.min(chars.length, OTP_LENGTH - 1);
    inputRefs.current[focusIdx]?.focus();
  }

  const orgLabel = organizationName || "Community";

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) resetDigits();
        onOpenChange(nextOpen);
      }}
    >
      <DialogContent className="gap-0 overflow-hidden rounded-[16px] border-border bg-card p-0 text-foreground shadow-2xl ring-1 ring-black/5 dark:ring-white/5 sm:max-w-[430px]">
        <div className="px-7 pt-7 pb-6">
          <DialogHeader className="items-center text-center sm:items-center sm:text-center">
            <div className="mb-4 grid size-12 place-items-center overflow-hidden rounded-[12px] border border-border bg-primary text-primary-foreground shadow-xs [&_img]:size-full [&_img]:object-contain">
              {sent ? (
                <KeyRound className="size-5" />
              ) : logoUrl ? (
                <img src={logoUrl} alt={orgLabel} referrerPolicy="no-referrer" />
              ) : (
                <MessageCircle className="size-5" />
              )}
            </div>
            <DialogTitle className="text-[20px] font-semibold tracking-[-0.02em] text-foreground">
              {sent ? "Enter verification code" : `Sign in to ${orgLabel}`}
            </DialogTitle>
            <DialogDescription className="mt-1.5 max-w-[32ch] text-[13.5px] leading-relaxed text-muted-foreground">
              {sent
                ? "We sent a 6-digit code to your inbox."
                : "Join discussions, vote on features, and manage your private support threads."}
            </DialogDescription>
          </DialogHeader>

          <form className="mt-6 grid gap-4" onSubmit={submit}>
            {error && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-[9px] border border-destructive/30 bg-destructive/5 px-3.5 py-2.5 text-[13px] text-destructive"
              >
                <AlertCircle className="mt-0.5 size-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            {!sent ? (
              <label className="grid gap-1.5 text-[13px] font-medium text-foreground">
                Email address
                <div className="relative">
                  <Mail
                    className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
                    aria-hidden="true"
                  />
                  <input
                    type="email"
                    required
                    autoFocus
                    value={email}
                    autoComplete="email"
                    placeholder="you@company.com"
                    className={cn(portalInputClass, "h-11 pl-10 pr-3.5")}
                    onChange={(event) => onEmailChange(event.target.value)}
                  />
                </div>
              </label>
            ) : (
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-2 rounded-[9px] border border-border bg-muted/40 px-3.5 py-2.5 text-[13px]">
                  <span className="truncate font-medium text-foreground">
                    {email}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      resetDigits();
                      onResetCode();
                    }}
                    className="shrink-0 text-[12.5px] font-medium text-primary hover:underline cursor-pointer"
                  >
                    Change
                  </button>
                </div>

                <div>
                  <span className="sr-only">6-digit verification code</span>
                  <div className="grid grid-cols-6 gap-2">
                    {digits.map((digit, index) => (
                      <input
                        key={index}
                        ref={(el) => {
                          inputRefs.current[index] = el;
                        }}
                        type="text"
                        inputMode="numeric"
                        autoComplete={index === 0 ? "one-time-code" : "off"}
                        maxLength={6}
                        aria-label={`Digit ${index + 1}`}
                        value={digit}
                        onPaste={handlePaste}
                        onKeyDown={(e) => handleKeyDown(index, e)}
                        onChange={(e) => updateDigit(index, e.target.value)}
                        className={cn(
                          portalInputClass,
                          "h-12 px-0 text-center font-mono text-[18px] font-semibold",
                        )}
                      />
                    ))}
                  </div>
                  <input type="hidden" name="code" value={code} />
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={busy || (sent && code.length < OTP_LENGTH)}
              className={cn(
                portalPrimaryBtnClass,
                "h-11 w-full rounded-[9px] text-[14px]",
              )}
            >
              {busy ? (
                <>
                  <Loader size="sm" />
                  <span>{sent ? "Verifying…" : "Sending code…"}</span>
                </>
              ) : sent ? (
                <>
                  <span>Verify &amp; sign in</span>
                  <ArrowRight className="size-4" />
                </>
              ) : (
                <>
                  <span>Continue with email</span>
                  <ArrowRight className="size-4" />
                </>
              )}
            </button>

            {sent && onResend && (
              <div className="flex items-center justify-center gap-1.5 pt-0.5 text-[12.5px] text-muted-foreground">
                <span>Didn’t receive it?</span>
                <button
                  type="button"
                  disabled={busy}
                  onClick={onResend}
                  className="inline-flex items-center gap-1 font-medium text-foreground transition-colors hover:text-primary disabled:opacity-50 cursor-pointer"
                >
                  <RotateCw className="size-3" />
                  Resend code
                </button>
              </div>
            )}
          </form>
        </div>

        <div className="border-t border-border/80 bg-muted/25 px-7 py-3 text-center text-[12px] text-muted-foreground">
          {sent
            ? "Code expires in 10 minutes. Check spam if you don’t see it."
            : "Passwordless sign-in · We’ll email you a 6-digit code."}
        </div>
      </DialogContent>
    </Dialog>
  );
}

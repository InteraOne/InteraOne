import type { ReactNode } from "react";
import { cn } from "@/shared/lib/utils";

export function WorkspaceHeading({
  eyebrow,
  title,
  description,
  action,
  footer,
  className,
}: {
  eyebrow?: ReactNode;
  title: string;
  description?: string;
  action?: ReactNode;
  footer?: ReactNode;
  className?: string;
}) {
  return (
    <header className={cn("pb-6 pt-1", className)}>
      <div className="flex items-start justify-between gap-4 max-[600px]:flex-col max-[600px]:gap-3">
        <div className="min-w-0">
          {eyebrow && <div className="mb-2">{eyebrow}</div>}
          <h1
            id="threads-page-title"
            className="text-[26px] font-semibold leading-tight tracking-[-0.025em] text-foreground sm:text-[30px]"
          >
            {title}
          </h1>
          {description && (
            <p className="mt-1.5 text-[14.5px] leading-relaxed text-muted-foreground sm:text-[15px]">
              {description}
            </p>
          )}
        </div>
        {action && <div className="shrink-0">{action}</div>}
      </div>
      {footer && <div className="mt-4">{footer}</div>}
    </header>
  );
}

export function WorkspaceSectionHeading({
  title,
  detail,
  action,
  className,
}: {
  title: string;
  detail?: string;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-wrap items-center justify-between gap-3 py-3",
        className,
      )}
    >
      <div className="flex min-w-0 items-baseline gap-2">
        <h2 className="text-sm font-semibold text-foreground">{title}</h2>
        {detail && (
          <p className="text-xs text-muted-foreground">{detail}</p>
        )}
      </div>
      {action && <div className="max-w-full">{action}</div>}
    </div>
  );
}

export function WorkspaceTabs({
  items,
  value,
  onChange,
  label,
  variant = "filter",
  className,
}: {
  items: ReadonlyArray<readonly [string, string]>;
  value: string;
  onChange: (value: string) => void;
  label: string;
  variant?: "filter" | "navigation";
  className?: string;
}) {
  const Element = variant === "navigation" ? "nav" : "div";
  return (
    <Element
      className={cn(
        "flex overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden",
        variant === "navigation"
          ? "gap-5 border-b border-border"
          : "items-center gap-1",
        className,
      )}
      aria-label={label}
      {...(variant === "filter" ? { role: "group" as const } : {})}
    >
      {items.map(([key, title]) => {
        const selected = value === key;
        return (
          <button
            type="button"
            key={key}
            className={cn(
              "shrink-0 text-[13.5px] font-medium transition-colors cursor-pointer",
              variant === "navigation"
                ? cn(
                    "relative pb-3",
                    selected
                      ? "text-foreground after:absolute after:inset-x-0 after:-bottom-px after:h-0.5 after:rounded-full after:bg-[var(--portal-accent,var(--primary))]"
                      : "text-muted-foreground hover:text-foreground",
                  )
                : cn(
                    "h-9 rounded-[8px] px-3.5",
                    selected
                      ? "bg-[var(--portal-accent-soft)] text-[var(--portal-accent-text)] font-semibold"
                      : "text-muted-foreground hover:bg-muted/70 hover:text-foreground",
                  ),
            )}
            {...(variant === "navigation"
              ? { "aria-current": selected ? ("page" as const) : undefined }
              : { "aria-pressed": selected })}
            onClick={() => onChange(key)}
          >
            {title}
          </button>
        );
      })}
    </Element>
  );
}

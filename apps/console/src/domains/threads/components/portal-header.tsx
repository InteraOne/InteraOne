import {
  Bell,
  Compass,
  LogIn,
  LogOut,
  Map,
  Menu,
  MessageCircle,
  Moon,
  Plus,
  ScrollText,
  Search,
  Sparkles,
  SquarePen,
  Sun,
  X,
} from "lucide-react";
import { useState } from "react";
import { Link } from "react-router";
import { cn } from "@/shared/lib/utils";
import { useTheme } from "@/shared/theme/theme-context";
import type { PortalBrand, PortalView } from "../types/types";

type PortalHeaderProps = {
  brand?: PortalBrand;
  home: string;
  view: PortalView;
  signedIn: boolean;
  unavailable: boolean;
  busy: boolean;
  myCount: number;
  updateCount: number;
  onHome: () => void;
  onSession: () => void;
  onNewThread: () => void;
  onSearch: () => void;
  onViewChange: (view: PortalView) => void;
};

const navigation = [
  { key: "community", label: "Community", icon: Compass },
  { key: "feature", label: "Featured", icon: Sparkles },
  { key: "roadmap", label: "Roadmap", icon: Map },
  { key: "changelog", label: "Changelog", icon: ScrollText },
] as const;

export function PortalHeader(props: PortalHeaderProps) {
  const [open, setOpen] = useState(false);
  const { theme, toggleTheme } = useTheme();
  const visit = (view: PortalView) => {
    props.onViewChange(view);
    setOpen(false);
  };
  const active = (key: PortalView) =>
    key === "mine"
      ? ["mine", "upvoted", "following"].includes(props.view)
      : props.view === key;

  const navItemClass = (isActive: boolean) =>
    cn(
      "group relative flex h-10 w-full items-center gap-3 rounded-[8px] px-3 text-left text-[14px] transition-colors cursor-pointer",
      isActive
        ? "bg-sidebar-hover font-medium text-sidebar-foreground shadow-[inset_0_0_0_1px_var(--sidebar-border)]"
        : "font-normal text-sidebar-muted hover:bg-sidebar-hover/70 hover:text-sidebar-foreground",
    );

  return (
    <>
      {/* Mobile top bar */}
      <header className="sticky top-0 z-40 flex h-[52px] items-center justify-between gap-2 border-b border-border bg-card/90 px-3 backdrop-blur-md min-[901px]:hidden">
        <div className="flex min-w-0 items-center gap-2">
          <button
            type="button"
            className="grid size-8 shrink-0 place-items-center rounded-[7px] text-foreground transition-colors hover:bg-muted cursor-pointer"
            aria-label="Open navigation"
            aria-controls="threads-portal-navigation"
            aria-expanded={open}
            onClick={() => setOpen(true)}
          >
            <Menu className="size-[18px]" />
          </button>
          <Link
            to={props.home}
            onClick={props.onHome}
            className="flex min-w-0 items-center gap-2 text-sm font-semibold text-foreground no-underline"
          >
            <span className="grid size-6 shrink-0 place-items-center overflow-hidden rounded-[6px] bg-primary text-primary-foreground [&_img]:size-full [&_img]:object-contain">
              {props.brand?.logoUrl ? (
                <img
                  src={props.brand.logoUrl}
                  alt=""
                  referrerPolicy="no-referrer"
                />
              ) : (
                <MessageCircle className="size-3.5" />
              )}
            </span>
            <span className="truncate">{props.brand?.name || "Threads"}</span>
          </Link>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            className="grid size-8 place-items-center rounded-[7px] text-muted-foreground transition-colors hover:bg-muted hover:text-foreground cursor-pointer"
            aria-label="Search threads"
            onClick={props.onSearch}
          >
            <Search className="size-[17px]" />
          </button>
          {!props.unavailable && (
            <button
              type="button"
              className="grid size-8 place-items-center rounded-[7px] bg-primary text-primary-foreground transition-colors hover:bg-primary-hover cursor-pointer"
              aria-label="Start a thread"
              onClick={props.onNewThread}
            >
              <Plus className="size-[17px]" />
            </button>
          )}
        </div>
      </header>

      {open && (
        <button
          type="button"
          className="fixed inset-0 z-40 bg-black/50 backdrop-blur-[2px] dark:bg-black/65 min-[901px]:hidden"
          aria-label="Close navigation"
          onClick={() => setOpen(false)}
        />
      )}

      {/* Docked Linear-style left sidebar */}
      <aside
        id="threads-portal-navigation"
        className={cn(
          "fixed inset-y-0 left-0 z-50 flex w-[264px] flex-col border-r border-sidebar-border bg-sidebar text-sidebar-foreground max-[900px]:w-[min(284px,85vw)] max-[900px]:shadow-2xl max-[900px]:transition-transform max-[900px]:duration-200",
          open ? "max-[900px]:translate-x-0" : "max-[900px]:-translate-x-full",
        )}
      >
        {/* Top Workspace Header */}
        <div className="flex h-16 shrink-0 items-center justify-between gap-2 border-b border-sidebar-border/80 px-4">
          <Link
            to={props.home}
            className="flex min-w-0 items-center gap-2.5 text-inherit no-underline"
            onClick={() => {
              props.onHome();
              setOpen(false);
            }}
          >
            <span className="grid size-9 shrink-0 place-items-center overflow-hidden rounded-[8px] bg-primary text-primary-foreground shadow-2xs [&_img]:size-full [&_img]:object-contain">
              {props.brand?.logoUrl ? (
                <img
                  src={props.brand.logoUrl}
                  alt=""
                  referrerPolicy="no-referrer"
                />
              ) : (
                <MessageCircle className="size-4" />
              )}
            </span>
            <span className="grid min-w-0">
              <strong className="truncate text-[15px] font-semibold leading-tight tracking-[-0.01em] text-sidebar-foreground">
                {props.brand?.name || "Threads"}
              </strong>
              <small className="truncate text-[12px] leading-tight text-sidebar-muted">
                Community
              </small>
            </span>
          </Link>

          <div className="flex shrink-0 items-center gap-0.5">
            {!props.unavailable && (
              <button
                type="button"
                title="New thread"
                aria-label="New thread"
                onClick={() => {
                  props.onNewThread();
                  setOpen(false);
                }}
                className="grid size-8 place-items-center rounded-[7px] text-sidebar-muted transition-colors hover:bg-sidebar-hover hover:text-sidebar-foreground cursor-pointer"
              >
                <SquarePen className="size-4" />
              </button>
            )}
            <button
              type="button"
              className="hidden size-8 place-items-center rounded-[7px] text-sidebar-muted hover:bg-sidebar-hover hover:text-sidebar-foreground max-[900px]:grid cursor-pointer"
              aria-label="Close navigation"
              onClick={() => setOpen(false)}
            >
              <X className="size-4" />
            </button>
          </div>
        </div>

        {/* Scrollable Navigation Body */}
        <div className="flex-1 overflow-y-auto px-3 py-4">
          <button
            type="button"
            className="mb-5 flex h-10 w-full items-center gap-2.5 rounded-[9px] border border-sidebar-border bg-background/70 px-3 text-left text-[13.5px] text-sidebar-muted transition-colors hover:border-foreground/25 hover:bg-sidebar-hover hover:text-sidebar-foreground dark:border-white/[0.12] dark:bg-white/[0.04] dark:hover:border-white/[0.22] cursor-pointer"
            onClick={() => {
              props.onSearch();
              setOpen(false);
            }}
          >
            <Search className="size-4 shrink-0" />
            <span className="flex-1 truncate">Quick search…</span>
            <kbd className="rounded-[5px] border border-sidebar-border bg-sidebar px-1.5 py-0.5 font-mono text-[11px] leading-none text-sidebar-muted">
              /
            </kbd>
          </button>

          <nav aria-label="Portal navigation" className="space-y-6">
            <div>
              <p className="mb-2 px-3 text-[11.5px] font-semibold uppercase tracking-[0.06em] text-sidebar-muted">
                Explore
              </p>
              <div className="grid gap-1">
                {navigation.map(({ key, label, icon: Icon }) => {
                  const isActive = active(key);
                  return (
                    <button
                      key={key}
                      type="button"
                      className={navItemClass(isActive)}
                      aria-current={isActive ? "page" : undefined}
                      onClick={() => visit(key)}
                    >
                      <Icon
                        className={cn(
                          "size-[18px] shrink-0 transition-colors",
                          isActive
                            ? "text-primary"
                            : "text-sidebar-muted group-hover:text-sidebar-foreground",
                        )}
                        strokeWidth={1.75}
                      />
                      <span className="flex-1 truncate">{label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <p className="mb-2 px-3 text-[11.5px] font-semibold uppercase tracking-[0.06em] text-sidebar-muted">
                Your activity
              </p>
              <div className="grid gap-1">
                <button
                  type="button"
                  className={navItemClass(active("mine"))}
                  aria-current={active("mine") ? "page" : undefined}
                  onClick={() => visit("mine")}
                >
                  <MessageCircle
                    className={cn(
                      "size-[18px] shrink-0 transition-colors",
                      active("mine")
                        ? "text-primary"
                        : "text-sidebar-muted group-hover:text-sidebar-foreground",
                    )}
                    strokeWidth={1.75}
                  />
                  <span className="flex-1 truncate">My threads</span>
                  {props.signedIn && props.myCount > 0 && (
                    <span className="text-[12px] font-medium tabular-nums text-sidebar-muted">
                      {props.myCount > 99 ? "99+" : props.myCount}
                    </span>
                  )}
                </button>
                <button
                  type="button"
                  className={navItemClass(props.view === "updates")}
                  aria-current={props.view === "updates" ? "page" : undefined}
                  onClick={() => visit("updates")}
                >
                  <Bell
                    className={cn(
                      "size-[18px] shrink-0 transition-colors",
                      props.view === "updates"
                        ? "text-primary"
                        : "text-sidebar-muted group-hover:text-sidebar-foreground",
                    )}
                    strokeWidth={1.75}
                  />
                  <span className="flex-1 truncate">Updates</span>
                  {props.signedIn && props.updateCount > 0 && (
                    <span className="min-w-[20px] rounded-full bg-primary/15 px-1.5 py-0.5 text-center text-[11px] font-semibold tabular-nums text-primary">
                      {props.updateCount > 99 ? "99+" : props.updateCount}
                    </span>
                  )}
                </button>
              </div>
            </div>
          </nav>
        </div>

        {/* Compact Utility Footer */}
        <div className="shrink-0 border-t border-sidebar-border/80 p-3.5">
          <div className="flex items-center gap-1.5">
            {!props.unavailable && (
              <button
                type="button"
                disabled={props.busy}
                onClick={props.onSession}
                className="flex h-9 flex-1 items-center gap-2.5 rounded-[8px] px-3 text-left text-[13.5px] font-medium text-sidebar-muted transition-colors hover:bg-sidebar-hover hover:text-sidebar-foreground disabled:opacity-50 cursor-pointer"
              >
                {props.signedIn ? (
                  <LogOut className="size-4 shrink-0" strokeWidth={1.75} />
                ) : (
                  <LogIn className="size-4 shrink-0" strokeWidth={1.75} />
                )}
                <span>{props.signedIn ? "Sign out" : "Sign in"}</span>
              </button>
            )}
            <button
              type="button"
              onClick={toggleTheme}
              title={
                theme === "dark"
                  ? "Switch to light mode"
                  : "Switch to dark mode"
              }
              aria-label={
                theme === "dark"
                  ? "Switch to light mode"
                  : "Switch to dark mode"
              }
              className="grid size-9 shrink-0 place-items-center rounded-[8px] text-sidebar-muted transition-colors hover:bg-sidebar-hover hover:text-sidebar-foreground cursor-pointer"
            >
              {theme === "dark" ? (
                <Sun className="size-[18px]" strokeWidth={1.75} />
              ) : (
                <Moon className="size-[18px]" strokeWidth={1.75} />
              )}
            </button>
          </div>
          <p className="mt-2.5 px-3 text-[12px] text-sidebar-muted">
            Powered by InteraOne
          </p>
        </div>
      </aside>
    </>
  );
}

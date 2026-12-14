import { SmilePlus } from "lucide-react";
import { Popover } from "radix-ui";
import { cn } from "@/shared/lib/utils";
import type { Reaction } from "../types/types";

const emojis = [
  "👍",
  "❤️",
  "😀",
  "😂",
  "😢",
  "🙏",
  "👎",
  "😡",
  "🎉",
  "🔥",
  "👏",
  "🤔",
  "😍",
  "🚀",
  "👀",
  "💯",
] as const;

export function MessageReactions({
  reactions = [],
  disabled,
  onToggle,
}: {
  reactions?: Reaction[];
  disabled?: boolean;
  onToggle: (emoji: string, reacted: boolean) => void;
}) {
  return (
    <div
      className="flex flex-wrap items-center gap-1.5"
      aria-label="Message reactions"
    >
      {reactions.map((reaction) => (
        <button
          key={reaction.emoji}
          type="button"
          disabled={disabled}
          aria-pressed={reaction.reacted}
          aria-label={`${reaction.reacted ? "Remove" : "Add"} ${reaction.emoji} reaction`}
          className={cn(
            "inline-flex h-7 items-center gap-1 rounded-full border px-2 text-[12px] font-medium tabular-nums transition-colors disabled:opacity-50 cursor-pointer",
            reaction.reacted
              ? "border-[var(--portal-accent-border)] bg-[var(--portal-accent-soft)] text-[var(--portal-accent-text)]"
              : "border-border bg-muted/30 text-foreground/85 hover:border-[var(--portal-accent-border)] hover:bg-muted/70",
          )}
          onClick={() => onToggle(reaction.emoji, !reaction.reacted)}
        >
          <span className="text-[13px] leading-none">{reaction.emoji}</span>
          <span>{reaction.count}</span>
        </button>
      ))}
      <Popover.Root>
        <Popover.Trigger asChild>
          <button
            type="button"
            disabled={disabled}
            aria-label="Add emoji reaction"
            className="grid size-7 place-items-center rounded-full border border-border/80 bg-transparent text-muted-foreground transition-colors hover:border-border hover:bg-muted/70 hover:text-foreground disabled:opacity-50 cursor-pointer"
          >
            <SmilePlus className="size-3.5" />
          </button>
        </Popover.Trigger>
        <Popover.Portal>
          <Popover.Content
            side="top"
            align="start"
            sideOffset={8}
            className="z-[70] w-68 rounded-[12px] border border-border bg-popover p-2.5 text-foreground shadow-xl ring-1 ring-black/5 outline-none dark:ring-white/5 data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95"
          >
            <p className="mb-2 px-1 text-[11.5px] font-medium text-muted-foreground">
              Add reaction
            </p>
            <div className="grid grid-cols-8 gap-1">
              {emojis.map((emoji) => {
                const selected =
                  reactions.find((reaction) => reaction.emoji === emoji)
                    ?.reacted ?? false;
                return (
                  <Popover.Close asChild key={emoji}>
                    <button
                      type="button"
                      aria-label={`React with ${emoji}`}
                      className={cn(
                        "grid size-7 place-items-center rounded-[7px] text-base transition-transform hover:scale-110 hover:bg-muted cursor-pointer",
                        selected && "bg-muted ring-1 ring-primary/60",
                      )}
                      onClick={() => onToggle(emoji, !selected)}
                    >
                      {emoji}
                    </button>
                  </Popover.Close>
                );
              })}
            </div>
            <Popover.Arrow className="fill-border" />
          </Popover.Content>
        </Popover.Portal>
      </Popover.Root>
    </div>
  );
}

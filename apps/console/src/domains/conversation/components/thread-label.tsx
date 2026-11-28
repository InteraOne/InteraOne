import { Globe2, LockKeyhole, MessagesSquare, Sparkles } from "lucide-react";
import type { ConversationThread } from "../types/types";

export function ThreadLabel({ thread }: { thread?: ConversationThread }) {
  const Icon = !thread
    ? MessagesSquare
    : !thread.public
      ? LockKeyhole
      : thread.category === "feature"
        ? Sparkles
        : Globe2;
  const label = !thread
    ? "Threads"
    : thread.category === "support"
      ? "Private support"
      : thread.category === "feature"
        ? "Feature request"
        : "Discussion";

  return (
    <span className={`inline-flex shrink-0 items-center gap-1 rounded-xs px-2 py-0.5 text-[11px] font-medium leading-4 ${thread && !thread.public ? "bg-[#F9F0EE] text-[#7A3A2E]" : "bg-[#F1EFEC] text-[#1C1917]"}`}>
      <Icon className={`size-3 ${thread && !thread.public ? "text-[#7A3A2E]" : "text-[#6B6661]"}`} aria-hidden="true" />
      {label}
      {thread && thread.category !== "support" && (
        <span className={thread.public ? "text-[#6B6661]" : "text-[#7A3A2E]"}>
          · {thread.public ? "Public" : "Hidden"}
        </span>
      )}
    </span>
  );
}

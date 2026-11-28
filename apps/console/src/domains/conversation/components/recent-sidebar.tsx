import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router";
import { Clock, ChevronLeft, ChevronRight, Ticket } from "lucide-react";
import { conversationsApi } from "../api/conversations.api";
import { ChannelIcon } from "@/shared/ui/channel-icon";

interface RecentConversation {
  _id: string;
  subject: string;
  visitorName: string;
  channel: string;
  lastMessage?: string;
  openedAt: number;
  status?: string;
  ticketId?: string;
  ticketNumber?: string;
}

export function RecentConversationsSidebar() {
  const navigate = useNavigate();
  const { conversationId: activeId } = useParams();
  const [recents, setRecents] = useState<RecentConversation[]>([]);
  const [isCollapsed, setIsCollapsed] = useState(false);

  const loadRecents = async () => {
    try {
      const res = await conversationsApi.getRecentConversations();
      if (res?.success && Array.isArray(res.data)) {
        setRecents(res.data);
      } else {
        setRecents([]);
      }
    } catch (err) {
      console.error("Failed to load recent conversations:", err);
    }
  };

  useEffect(() => {
    loadRecents();
    window.addEventListener("interaone_recents_updated", loadRecents);
    return () => {
      window.removeEventListener("interaone_recents_updated", loadRecents);
    };
  }, []);

  const getChannelIcon = (channel: string) => {
    return <ChannelIcon channel={channel} className="h-2.5 w-2.5 shrink-0" />;
  };

  const getStatusBadge = (status?: string) => {
    if (!status) return null;
    const meta: Record<string, { label: string; style: string }> = {
      open: {
        label: "Open",
        style: "bg-[#EDF4F0] text-[#245940] border-[#D3E4DA] dark:border-[#345947] dark:bg-[#263B30] dark:text-[#BDE3CB] before:bg-[#3B7A57]",
      },
      pending: {
        label: "Pending",
        style: "bg-[#FBF4E9] text-[#7C4A15] border-[#EAD9BD] dark:border-[#6A4C2A] dark:bg-[#433322] dark:text-[#F3D6A5] before:bg-[#B4691E]",
      },
      resolved: {
        label: "Resolved",
        style: "bg-[#EEF2F6] text-[#334E68] border-[#D8E0E8] dark:border-[#44586C] dark:bg-[#2C3946] dark:text-[#C4D8EA] before:bg-[#486581]",
      },
      closed: {
        label: "Closed",
        style: "bg-[#F2F0ED] text-[#57534E] border-[#E7E4DF] dark:border-[#514D48] dark:bg-[#35332F] dark:text-[#D1CCC5] before:bg-[#78716C]",
      },
    };

    const current = meta[status.toLowerCase()] || { label: status, style: "bg-[#F2F0ED] text-[#57534E] border-[#E7E4DF] dark:border-[#514D48] dark:bg-[#35332F] dark:text-[#D1CCC5] before:bg-[#78716C]" };

    return (
      <span className={`inline-flex items-center gap-1.5 rounded-md border px-1.5 py-0.5 text-[10px] font-semibold leading-none shrink-0 before:block before:size-[6px] before:rounded-full ${current.style}`}>
        {current.label}
      </span>
    );
  };

  const getChannelBadge = (channel: string) => {
    const label = channel?.toLowerCase() === "widget" ? "web" : channel;
    return (
      <span className="inline-flex items-center gap-1 rounded-md border border-[#E7E4DF] bg-[#F1EFEC] dark:border-[#514D48] dark:bg-[#35332F] px-1.5 py-0.5 text-[10px] font-medium text-[#6B6661] dark:text-[#D1CCC5] capitalize leading-none shrink-0 [&_svg]:text-[#6B6661] dark:[&_svg]:text-[#D1CCC5]">
        {getChannelIcon(channel)}
        <span>{label}</span>
      </span>
    );
  };

  const formatRecentTime = (timestamp: number) => {
    const diff = Date.now() - timestamp;
    const mins = Math.floor(diff / 60000);
    if (mins < 1) return "Just now";
    if (mins < 60) return `${mins}m ago`;
    const hrs = Math.floor(mins / 60);
    if (hrs < 24) return `${hrs}h ago`;
    return `${Math.floor(hrs / 24)}d ago`;
  };

  if (isCollapsed) {
    return (
      <div className="h-full w-14 flex flex-col rounded-lg border border-border bg-card shadow-sm items-center pt-3 pb-3 transition-all duration-300 overflow-hidden">
        <button
          onClick={() => setIsCollapsed(false)}
          className="p-1.5 hover:bg-muted rounded-lg cursor-pointer mb-5 text-muted-foreground hover:text-foreground transition-all duration-200 shadow-sm border border-transparent hover:border-border"
          title="Expand Sidebar"
        >
          <ChevronRight className="h-4 w-4" />
        </button>

        <div className="flex-1 flex flex-col gap-3.5 items-center w-full overflow-y-auto px-2 scrollbar-none">
          {recents.map((conv) => {
            const initials = conv.visitorName
              .split(" ")
              .map((n) => n[0])
              .join("")
              .slice(0, 2)
              .toUpperCase();
            const isActive = conv._id === activeId;
            const conversationUrl = conv.ticketId
              ? `/dashboard/conversations/inbox/chat/${conv._id}?ticketId=${conv.ticketId}`
              : `/dashboard/conversations/inbox/chat/${conv._id}`;
            return (
              <div key={conv._id} className="relative shrink-0 group">
                <button
                  onClick={() => navigate(conversationUrl)}
                  className={`w-9 h-9 rounded-full flex items-center justify-center text-xs font-bold cursor-pointer border relative transition-all duration-200 hover:scale-105 active:scale-95 ${
                    isActive
                      ? "bg-action-periwinkle text-[#24252a] border-action-periwinkle shadow-md ring-2 ring-primary/20"
                      : "bg-muted text-muted-foreground border-border hover:bg-muted/80"
                  }`}
                  title={`${conv.visitorName} (${conv.status || "open"})`}
                >
                  {initials}
                </button>
                {/* Status Dot */}
                <div
                  className={`absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full border border-background shadow-xs ${
                    conv.status === "open"
                      ? "bg-[#3B7A57]"
                      : conv.status === "pending"
                      ? "bg-[#B4691E]"
                      : conv.status === "resolved"
                      ? "bg-[#486581]"
                      : "bg-[#78716C]"
                  }`}
                  title={`Status: ${conv.status || "open"}`}
                />
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <div className="h-full w-[260px] flex flex-col rounded-lg border border-[#E7E4DF] bg-white dark:border-[#45413C] dark:bg-[#242321] shadow-sm transition-all duration-300 overflow-hidden">
      {/* Header */}
      <div className="h-12 px-4 border-b border-[#E7E4DF] dark:border-[#45413C] flex items-center justify-between shrink-0 bg-white dark:bg-[#242321]">
        <div className="flex items-center gap-2"><h3 className="text-sm font-semibold text-foreground select-none">Recent Chats</h3><span className="rounded-md bg-[#F1EFEC] px-1.5 py-0.5 text-[10px] font-medium text-[#6B6661] dark:bg-[#35332F] dark:text-[#D1CCC5]">{recents.length}</span></div>
        <div className="flex items-center gap-1.5">
          <button
            onClick={() => setIsCollapsed(true)}
            className="p-1.5 hover:bg-muted text-muted-foreground hover:text-foreground rounded-lg cursor-pointer transition-all duration-200 border border-transparent hover:border-border"
            title="Collapse Sidebar"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* List */}
      <div className="flex-1 overflow-y-auto scrollbar-thin">
        {recents.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-12 px-4 text-center">
            <div className="w-9 h-9 rounded-full bg-muted/40 flex items-center justify-center mb-3">
              <Clock className="h-4.5 w-4.5 text-muted-foreground/60" />
            </div>
            <p className="text-xs text-muted-foreground font-semibold">No recent chats</p>
            <p className="text-[10px] text-muted-foreground/60 mt-0.5 leading-relaxed">Chats you view will show up here.</p>
          </div>
        ) : (
          recents.map((conv) => {
            const isActive = conv._id === activeId;
            const initials = conv.visitorName
              .split(" ")
              .map((n) => n[0])
              .join("")
              .slice(0, 2)
              .toUpperCase();
            const conversationUrl = conv.ticketId
              ? `/dashboard/conversations/inbox/chat/${conv._id}?ticketId=${conv.ticketId}`
              : `/dashboard/conversations/inbox/chat/${conv._id}`;

            return (
              <button
                key={conv._id}
                onClick={() => navigate(conversationUrl)}
                className={`w-full text-left flex items-start gap-3 border-b border-b-[#E7E4DF] border-l-2 p-3.5 transition-colors select-none cursor-pointer duration-200 dark:border-b-[#45413C] ${
                  isActive
                    ? "border-l-[#C84B31] bg-[#F6F5F2] text-foreground dark:bg-[#302D29]"
                    : "border-l-transparent bg-transparent text-muted-foreground hover:bg-[#F6F5F2] dark:hover:bg-[#302D29]"
                }`}
              >
                 {/* Avatar */}
                <div className="relative shrink-0">
                  <div className={`h-8 w-8 rounded-full flex items-center justify-center text-xs font-semibold transition-colors ${
                    isActive
                      ? "bg-[#FBF2F0] text-[#8C3523]"
                      : "bg-[#F1EFEC] text-[#6B6661]"
                  }`}>
                    {initials}
                  </div>
                  <span className="absolute -bottom-1 -right-1 flex size-3.5 items-center justify-center rounded-full border border-[#E7E4DF] bg-white text-[#6B6661] [&_svg]:size-2.5">{getChannelIcon(conv.channel)}</span>
                </div>

                {/* Info */}
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-1 mb-1">
                    <p className="truncate text-[13px] font-semibold text-[#1C1917] dark:text-[#F5F3F0]">
                      {conv.channel === "threads" ? conv.subject : conv.visitorName}
                    </p>
                    <span className="whitespace-nowrap text-[11px] tabular-nums text-[#6B6661] dark:text-[#C4BFB8]">
                      {formatRecentTime(conv.openedAt)}
                    </span>
                  </div>

                  <p className="mb-1 truncate text-xs leading-normal text-[#6B6661] dark:text-[#D1CCC5]">
                    {conv.lastMessage || "No messages yet"}
                  </p>
                  {/* Source, Ticket and Status Row */}
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {getChannelBadge(conv.channel)}
                    {conv.ticketId && (
                      <span className="inline-flex items-center gap-1 rounded-md border border-[#E7E4DF] bg-[#F1EFEC] px-1.5 py-0.5 text-[10px] font-semibold text-[#1C1917] leading-none shrink-0 dark:border-[#514D48] dark:bg-[#35332F] dark:text-[#F5F3F0] [&_svg]:text-[#6B6661] dark:[&_svg]:text-[#D1CCC5]">
                        <Ticket className="h-2.5 w-2.5" />
                        {conv.ticketNumber || "Ticket"}
                      </span>
                    )}
                    {getStatusBadge(conv.status)}
                  </div>

                </div>
              </button>
            );
          })
        )}
      </div>
    </div>
  );
}

import { useState, useEffect } from "react";
import { useNavigate } from "react-router";
import {
  Ticket as TicketIcon,
  AlertCircle,
  Tag,
  ClipboardList,
  RefreshCw,
  Search,
  CheckCircle,
  Clock,
  User,
  ChevronRight,
  Shield,
  Zap,
  Bot,
} from "lucide-react";
import { ChannelIcon } from "@/shared/ui/channel-icon";
import { useQueryClient } from "@tanstack/react-query";
import io from "socket.io-client";
import { membersApi } from "@/domains/member/api/members.api";
import type { Member } from "@/domains/member/types/types";
import {
  useTickets,
  useAssignTicket,
} from "../hooks";
import { Button } from "@/shared/ui/button";
import { Loader } from "@/shared/ui/loader";
import { Input } from "@/shared/ui/input";
import { FilterSelect } from "@/shared/ui/filter-select";
import {
  Pagination,
  PaginationContent,
  PaginationEllipsis,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
} from "@/shared/ui/pagination";

const SOCKET_URL = import.meta.env.VITE_SOCKET_URL || "http://localhost:3002";

// ─── Source badge ─────────────────────────────────────────────────────────────

type TicketSource = "ai" | "widget" | "email" | "whatsapp" | "telegram" | "slack" | "discord" | "agent" | "admin" | "owner";

const SOURCE_META: Record<TicketSource, { label: string; icon: React.ReactNode }> = {
  ai:       { label: "AI Agent", icon: <Bot className="h-3.5 w-3.5 shrink-0" /> },
  widget:   { label: "Widget",   icon: <ChannelIcon channel="web" className="h-2.5 w-2.5" /> },
  email:    { label: "Email",    icon: <ChannelIcon channel="email" className="h-2.5 w-2.5" /> },
  whatsapp: { label: "WhatsApp", icon: <ChannelIcon channel="whatsapp" className="h-2.5 w-2.5" /> },
  telegram: { label: "Telegram", icon: <ChannelIcon channel="telegram" className="h-2.5 w-2.5" /> },
  slack:    { label: "Slack",    icon: <ChannelIcon channel="slack" className="h-2.5 w-2.5" /> },
  discord:  { label: "Discord",  icon: <ChannelIcon channel="discord" className="h-2.5 w-2.5" /> },
  agent:    { label: "Agent",    icon: <User className="h-2.5 w-2.5" /> },
  admin:    { label: "Admin",    icon: <Shield className="h-2.5 w-2.5" /> },
  owner:    { label: "Owner",    icon: <Zap className="h-2.5 w-2.5" /> },
};

function SourcePill({ source }: { source: string }) {
  const meta = SOURCE_META[source as TicketSource] ?? { label: source, icon: null };
  return (
    <span className="inline-flex max-w-full items-center gap-1.5 whitespace-nowrap rounded-xs bg-[#F1EFEC] px-2.5 py-1 text-[11px] font-medium leading-none text-[#1C1917] [&_svg]:text-[#6B6661]">
      {meta.icon}
      {meta.label}
    </span>
  );
}

// ─── Status / Priority badges ─────────────────────────────────────────────────

const getStatusBadge = (status: string) => {
  switch (status) {
    case "open":
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xs text-xs font-medium bg-[#EDF4F0] text-[#245940]">
          <span className="h-1.5 w-1.5 rounded-full bg-[#3B7A57]" />
          Open
        </span>
      );
    case "in_progress":
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xs text-xs font-medium bg-[#FBF4E9] text-[#7C4A15]">
          <span className="h-1.5 w-1.5 rounded-full bg-[#B4691E]" />
          In Progress
        </span>
      );
    case "resolved":
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xs text-xs font-medium bg-[#EEF2F6] text-[#334E68]">
          <span className="h-1.5 w-1.5 rounded-full bg-[#486581]" />
          Resolved
        </span>
      );
    case "closed":
      return (
        <span className="inline-flex items-center gap-1.5 rounded-xs bg-[#F2F0ED] px-2.5 py-1 text-xs font-medium text-[#57534E]">
          <span className="h-1.5 w-1.5 rounded-full bg-[#78716C]" />
          Closed
        </span>
      );
    default:
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xs bg-[#F2F0ED] text-xs font-medium text-[#57534E] capitalize">
          {status}
        </span>
      );
  }
};

const getPriorityBadge = (priority: string) => {
  switch (priority) {
    case "low":
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-xs bg-[#F1EFEC] text-xs font-medium text-[#1C1917]">
          Low
        </span>
      );
    case "medium":
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-xs bg-[#F1EFEC] text-xs font-medium text-[#1C1917]">
          Medium
        </span>
      );
    case "high":
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-xs bg-[#F1EFEC] text-xs font-medium text-[#1C1917]">
          High
        </span>
      );
    case "urgent":
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-xs bg-[#F1EFEC] text-xs font-semibold text-[#1C1917]">
          Urgent
        </span>
      );
    default:
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-xs bg-[#F1EFEC] text-xs font-medium text-[#1C1917] capitalize">
          {priority}
        </span>
      );
  }
};

// ─── Page ─────────────────────────────────────────────────────────────────────

export function TicketsPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [members, setMembers] = useState<Member[]>([]);
  const [statusFilter, setStatusFilter] = useState<string>("open");
  const [priorityFilter, setPriorityFilter] = useState<string>("");
  const [assignedToFilter, setAssignedToFilter] = useState<string>("");
  const [searchQuery, setSearchQuery] = useState("");
  const [currentPage, setCurrentPage] = useState(1);

  const {
    data: ticketsData,
    isLoading: loading,
    refetch: refetchTickets,
    isRefetching: refreshing,
  } = useTickets({
    status: statusFilter || undefined,
    priority: priorityFilter || undefined,
    assignedTo: assignedToFilter || undefined,
    page: currentPage,
    limit: 10,
  });

  const tickets = ticketsData?.data?.tickets || [];
  const totalTickets = ticketsData?.data?.total || 0;
  const totalPages = ticketsData?.data?.pages || 1;

  const assignTicketMutation = useAssignTicket();

  useEffect(() => {
    membersApi.listMembers().then((res) => {
      if (res.success && res.data?.members) {
        setMembers(res.data.members.filter((m) => m.inviteStatus === "accepted" && m.user));
      }
    });
  }, []);

  // Socket: invalidate list on any ticket update
  useEffect(() => {
    const token = localStorage.getItem("token");
    if (!token) return;

    const socket = io(SOCKET_URL, {
      auth: { token },
      transports: ["websocket", "polling"],
    });

    socket.on("ticket_updated", () => {
      queryClient.invalidateQueries({ queryKey: ["tickets"] });
    });

    return () => {
      socket.disconnect();
    };
  }, [queryClient]);

  const handleAssignTicket = (ticketId: string, memberUserId: string | null) => {
    assignTicketMutation.mutate({ ticketId, memberId: memberUserId });
  };

  // Local search filter
  const filteredTickets = tickets.filter((t) => {
    const term = searchQuery.toLowerCase().trim();
    if (!term) return true;
    return (
      t.title.toLowerCase().includes(term) ||
      (t.ticketNumber && t.ticketNumber.toLowerCase().includes(term))
    );
  });

  // Summary metrics
  const openCount = tickets.filter((t) => t.status === "open").length;
  const inProgressCount = tickets.filter((t) => t.status === "in_progress").length;
  const unassignedCount = tickets.filter((t) => !t.assignedTo).length;

  const renderPaginationItems = () => {
    const items = [];
    items.push(
      <PaginationItem key="prev">
        <PaginationPrevious
          onClick={() => { if (currentPage > 1) setCurrentPage(currentPage - 1); }}
          className={currentPage === 1 ? "opacity-40 pointer-events-none" : "cursor-pointer"}
        />
      </PaginationItem>
    );
    for (let i = 1; i <= totalPages; i++) {
      if (totalPages <= 5 || i === 1 || i === totalPages || Math.abs(i - currentPage) <= 1) {
        items.push(
          <PaginationItem key={i}>
            <PaginationLink isActive={currentPage === i} onClick={() => setCurrentPage(i)} className="cursor-pointer">
              {i}
            </PaginationLink>
          </PaginationItem>
        );
      } else if (
        (i === 2 && currentPage > 3) ||
        (i === totalPages - 1 && currentPage < totalPages - 2)
      ) {
        items.push(
          <PaginationItem key={`ellipsis-${i}`}>
            <PaginationEllipsis />
          </PaginationItem>
        );
      }
    }
    items.push(
      <PaginationItem key="next">
        <PaginationNext
          onClick={() => { if (currentPage < totalPages) setCurrentPage(currentPage + 1); }}
          className={currentPage === totalPages ? "opacity-40 pointer-events-none" : "cursor-pointer"}
        />
      </PaginationItem>
    );
    return items;
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between" data-tour-id="page-tickets-heading">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground flex items-center gap-2">
            <TicketIcon className="h-6 w-6 text-primary-emphasis" />
            Tickets Management
          </h1>
          <p className="text-sm text-muted-foreground">
            Manage customer support inquiries, assign tickets, and track resolution.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <Button
            variant="outline"
            size="sm"
            onClick={() => refetchTickets()}
            disabled={refreshing}
            className="cursor-pointer"
          >
            <RefreshCw className={`h-4 w-4 mr-2 ${refreshing ? "animate-spin" : ""}`} />
            Refresh
          </Button>
        </div>
      </div>

      {/* Analytics Cards */}
      <div className="grid grid-cols-1 overflow-hidden rounded-xl border border-border bg-card/60 backdrop-blur-sm sm:grid-cols-2 lg:grid-cols-4" data-tour-id="page-tickets-metrics">
        {[
          {
            label: "Total Tickets",
            value: totalTickets,
            icon: <ClipboardList className="h-5 w-5" />,
            color: "text-primary-emphasis bg-primary/10 border-primary/20",
          },
          {
            label: "Open Tickets",
            value: openCount,
            icon: <Clock className="h-5 w-5" />,
            color: "text-sky-500 bg-sky-500/10 border-sky-500/20",
          },
          {
            label: "Unassigned",
            value: unassignedCount,
            icon: <User className="h-5 w-5" />,
            color: "text-amber-500 bg-amber-500/10 border-amber-500/20",
          },
          {
            label: "Active In Progress",
            value: inProgressCount,
            icon: <CheckCircle className="h-5 w-5" />,
            color: "text-emerald-500 bg-emerald-500/10 border-emerald-500/20",
          },
        ].map((card, index) => (
          <div
            key={card.label}
            className={`p-4 ${
              index < 3 ? "border-b lg:border-b-0" : ""
            } ${
              index === 0 || index === 2 ? "sm:border-r" : ""
            } ${
              index < 2 ? "sm:border-b" : "sm:border-b-0"
            } lg:border-r lg:last:border-r-0`}
          >
            <div className="flex items-center gap-3">
              <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border ${card.color}`}>
                {card.icon}
              </div>
              <div className="min-w-0">
                <p className="truncate text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                  {card.label}
                </p>
                <h4 className="mt-0.5 font-mono text-xl font-bold tracking-tight tabular-nums">{card.value}</h4>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Filters + Table */}
      <div className="overflow-hidden rounded-xl border border-border bg-card" data-tour-id="page-tickets-list">
        <div className="flex flex-col gap-3 border-b border-border p-4 lg:flex-row lg:items-center lg:justify-between" data-tour-id="page-tickets-filters">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-semibold text-foreground">Ticket queue</h2>
              <span className="rounded-full border border-border px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
                {totalTickets}
              </span>
            </div>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Review, prioritize, and assign customer requests.
            </p>
          </div>

          {/* Search + selects */}
          <div className="grid w-full grid-cols-1 gap-2 sm:grid-cols-[minmax(220px,1fr)_auto_auto] lg:w-[680px]">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search title or ticket number..."
                className="h-8 cursor-text pl-9 text-xs"
              />
            </div>
            <FilterSelect ariaLabel="Priority" value={priorityFilter}
              onValueChange={(value) => { setPriorityFilter(value); setCurrentPage(1); }}
              options={[{ value: "", label: "All Priorities" }, { value: "low", label: "Low" }, { value: "medium", label: "Medium" }, { value: "high", label: "High" }, { value: "urgent", label: "Urgent" }]}
              className="h-8 min-w-28 text-xs" />
            <FilterSelect ariaLabel="Assignment" value={assignedToFilter}
              onValueChange={(value) => { setAssignedToFilter(value); setCurrentPage(1); }}
              options={[{ value: "", label: "All Assignments" }, { value: "unassigned", label: "Unassigned" }, ...members.map((m) => ({ value: m.user._id, label: m.user.name }))]}
              className="h-8 min-w-36 text-xs" />
          </div>
        </div>

        {/* Status tabs */}
        <div className="flex items-center gap-1 overflow-x-auto border-b border-border px-4 py-2">
            {[
              { label: "All", value: "" },
              { label: "Open", value: "open" },
              { label: "In Progress", value: "in_progress" },
              { label: "Resolved", value: "resolved" },
              { label: "Closed", value: "closed" },
            ].map((tab) => (
              <Button
                key={tab.value}
                variant={statusFilter === tab.value ? "secondary" : "ghost"}
                size="sm"
                onClick={() => { setStatusFilter(tab.value); setCurrentPage(1); }}
                className="cursor-pointer shrink-0 rounded-lg text-xs"
              >
                {tab.label}
              </Button>
            ))}
        </div>

        {/* Table */}
        {loading ? (
          <div className="flex items-center justify-center py-20">
            <Loader size="md" />
          </div>
        ) : filteredTickets.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 text-center">
            <AlertCircle className="h-10 w-10 text-muted-foreground/45 mb-3" />
            <h5 className="font-semibold text-base">No tickets found</h5>
            <p className="text-sm text-muted-foreground mt-1">
              Try adjusting your filter settings. New tickets will appear here as they arrive.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-muted/40 border-b border-border text-xs font-semibold text-muted-foreground">
                  <th className="p-3 w-[110px]">Ticket #</th>
                  <th className="p-3">Title</th>
                  <th className="p-3 w-[120px]">Status</th>
                  <th className="p-3 w-[110px]">Priority</th>
                  <th className="p-3 w-[180px]">Assigned Agent</th>
                  <th className="p-3 w-[120px] min-w-[120px]">Source</th>
                  <th className="p-3 w-[80px] text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60 text-sm">
                {filteredTickets.map((ticket) => (
                  <tr
                    key={ticket.id}
                    onClick={() => navigate(`/dashboard/tickets/${ticket.id}`)}
                    className="hover:bg-muted/50 dark:hover:bg-muted/30 cursor-pointer select-none transition-all duration-150 group/row border-b border-border/40 last:border-0"
                  >
                    <td className="p-3 font-mono text-xs font-semibold text-primary-emphasis/80">
                      #{ticket.ticketNumber || ticket.id.slice(-6).toUpperCase()}
                    </td>
                    <td className="p-3 font-medium text-foreground">
                      <div className="flex flex-col gap-1">
                        <span className="text-sm font-semibold tracking-tight text-foreground group-hover/row:text-primary-emphasis transition-colors">
                          {ticket.title}
                        </span>
                        {ticket.tags && ticket.tags.length > 0 && (
                          <div className="flex items-center gap-1.5 flex-wrap mt-0.5">
                            {ticket.tags.map((tag) => (
                              <span
                                key={tag}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-sm text-[11px] font-medium bg-action-sky/30 text-foreground border border-border"
                              >
                                <Tag className="h-2.5 w-2.5 opacity-70" />
                                {tag}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    </td>
                    <td className="p-3">{getStatusBadge(ticket.status)}</td>
                    <td className="p-3">{getPriorityBadge(ticket.priority)}</td>
                    <td className="p-3" onClick={(e) => e.stopPropagation()}>
                      <FilterSelect ariaLabel="Assigned agent" value={ticket.assignedTo?.id || ""}
                        onValueChange={(value) => handleAssignTicket(ticket.id, value || null)}
                        options={[{ value: "", label: "Unassigned" }, ...members.map((m) => ({ value: m.user._id, label: m.user.name }))]}
                        className="h-7 w-full text-xs" />
                    </td>
                    <td className="p-3 whitespace-nowrap">
                      <SourcePill source={ticket.source} />
                    </td>
                    <td className="p-3 text-right" onClick={(e) => e.stopPropagation()}>
                      <Button
                        size="xs"
                        variant="ghost"
                        onClick={() => navigate(`/dashboard/tickets/${ticket.id}`)}
                        className="cursor-pointer"
                      >
                        <ChevronRight className="h-3.5 w-3.5" />
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="grid grid-cols-1 items-center gap-4 border-t border-border/40 p-4 sm:grid-cols-3">
            <p className="text-xs text-muted-foreground text-center sm:text-left">
              Showing page {currentPage} of {totalPages}
            </p>
            <Pagination className="w-auto mx-auto justify-center">
              <PaginationContent>{renderPaginationItems()}</PaginationContent>
            </Pagination>
            <div className="hidden sm:block" />
          </div>
        )}
      </div>
    </div>
  );
}

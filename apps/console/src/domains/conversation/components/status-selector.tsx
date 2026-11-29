import { useEffect, useState } from "react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
} from "@/shared/ui/select";
import { toast } from "sonner";
import { useUpdateConversationStatus } from "../hooks";

interface StatusSelectorProps {
  conversationId: string;
  currentStatus: string;
  onStatusChange?: (newStatus: string) => void;
}

const statusConfig = {
  open:     { label: "Open", color: "bg-[#EDF4F0] text-[#245940]", dot: "bg-[#3B7A57]" },
  resolved: { label: "Resolved", color: "bg-[#EEF2F6] text-[#334E68]", dot: "bg-[#486581]" },
  pending:  { label: "Pending", color: "bg-[#FBF4E9] text-[#7C4A15]", dot: "bg-[#B4691E]" },
  closed:   { label: "Closed", color: "bg-[#F2F0ED] text-[#57534E]", dot: "bg-[#78716C]" },
};

export function StatusSelector({
  conversationId,
  currentStatus,
  onStatusChange,
}: StatusSelectorProps) {
  const [status, setStatus] = useState(currentStatus);
  const [updating, setUpdating] = useState(false);
  const updateStatus = useUpdateConversationStatus();

  useEffect(() => {
    setStatus(currentStatus);
  }, [currentStatus]);

  const handleStatusChange = async (newStatus: string) => {
    if (newStatus === status) return;

    setUpdating(true);
    try {
      await updateStatus.mutateAsync({ conversationId, status: newStatus });
      setStatus(newStatus);
      onStatusChange?.(newStatus);
      toast.success(
        `Status updated to ${statusConfig[newStatus as keyof typeof statusConfig].label}`,
      );
    } catch (error: any) {
      toast.error(error?.message || "Failed to update status");
      setStatus(currentStatus);
    } finally {
      setUpdating(false);
    }
  };

  return (
    <Select value={status} onValueChange={handleStatusChange} disabled={updating}>
      <SelectTrigger
        className={`h-8 w-auto min-w-[102px] gap-2 rounded-xs border-0 px-2.5 text-xs font-semibold shadow-none focus:ring-0 ${statusConfig[status as keyof typeof statusConfig]?.color || "bg-[#F2F0ED] text-[#57534E]"}`}
        title={`Change status (current: ${statusConfig[status as keyof typeof statusConfig]?.label || status})`}
      >
        <div className="flex items-center gap-1.5">
          <span className={`size-[6px] shrink-0 rounded-full ${statusConfig[status as keyof typeof statusConfig]?.dot || "bg-[#78716C]"}`} />
          <span>{statusConfig[status as keyof typeof statusConfig]?.label || status}</span>
        </div>
      </SelectTrigger>
      <SelectContent>
        {Object.entries(statusConfig).map(([key, config]) => (
          <SelectItem key={key} value={key}>
            <span className={`inline-flex items-center gap-1.5 rounded-xs px-2 py-1 ${config.color}`}>
              <span className={`size-[6px] rounded-full ${config.dot}`} />
              {config.label}
            </span>
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

import { useEffect, useMemo, useRef, useState } from "react";
import type React from "react";
import {
  Bold,
  Building2,
  CalendarDays,
  Check,
  CheckSquare,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Flag,
  Italic,
  List,
  Loader2,
  MapPin,
  Phone,
  Underline,
  UserRound,
  Users,
  Utensils,
  Video,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/shared/ui/select";
import { useAuth } from "@/domains/auth/hooks/useAuth";
import type { CrmRecord } from "../types/types";

type DealActivityKind = "call" | "meeting" | "task" | "deadline" | "lunch";
export type DealActivityDraft = {
  title: string;
  startAt: Date;
  endAt: Date;
  kind: DealActivityKind;
  priority: "none" | "low" | "medium" | "high";
  description: string;
  location: string;
  videoCallUrl: string;
  availability: "free" | "busy";
  markDone: boolean;
};

export function DealActivityComposer({
  activity,
  activities,
  contactName,
  companyName,
  saving,
  onCancel,
  onSave,
}: {
  activity?: CrmRecord["activities"][number];
  activities: Array<{
    id: string;
    type: "note" | "status" | "planned" | "message";
    content: string;
    dueAt: string | null;
    durationMinutes?: number;
  }>;
  contactName?: string;
  companyName?: string;
  saving: boolean;
  onCancel: () => void;
  onSave: (draft: DealActivityDraft) => Promise<void>;
}) {
  const { user } = useAuth();
  const descriptionRef = useRef<HTMLDivElement>(null);
  const timelineRef = useRef<HTMLDivElement>(null);
  const dragOffsetRef = useRef(0);
  const [timelineInteraction, setTimelineInteraction] = useState<
    "move" | "resize-start" | "resize-end" | null
  >(null);
  const initialStart = useMemo(() => {
    if (activity?.dueAt) return new Date(activity.dueAt);
    const date = new Date();
    date.setMinutes(date.getMinutes() < 30 ? 30 : 60, 0, 0);
    return date;
  }, [activity]);
  const initialEnd = useMemo(() => {
    const customEnd = activity?.customFields?.endAt;
    if (typeof customEnd === "string") return new Date(customEnd);
    return new Date(
      initialStart.getTime() + (activity?.durationMinutes || 60) * 60 * 1000,
    );
  }, [activity, initialStart]);
  const localDate = (date: Date) =>
    `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
  const localTime = (date: Date) =>
    `${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
  const [title, setTitle] = useState(activity?.content || "Meeting");
  const [kind, setKind] = useState<DealActivityKind>(
    (activity?.customFields?.activityType as DealActivityKind) ||
      (activity?.category === "call"
        ? "call"
        : activity?.category === "meeting"
          ? "meeting"
          : "task"),
  );
  const [startDate, setStartDate] = useState(localDate(initialStart));
  const [startTime, setStartTime] = useState(localTime(initialStart));
  const [endDate, setEndDate] = useState(localDate(initialEnd));
  const [endTime, setEndTime] = useState(localTime(initialEnd));
  const [priority, setPriority] = useState<"none" | "low" | "medium" | "high">(
    (activity?.customFields?.priority as "none" | "low" | "medium" | "high") ||
      "none",
  );
  const [priorityOpen, setPriorityOpen] = useState(false);
  const [description, setDescription] = useState(
    String(activity?.customFields?.description || ""),
  );
  const [location, setLocation] = useState(
    String(activity?.customFields?.location || ""),
  );
  const [videoCallUrl, setVideoCallUrl] = useState(
    String(activity?.customFields?.videoCallUrl || ""),
  );
  const [showLocation, setShowLocation] = useState(
    Boolean(activity?.customFields?.location),
  );
  const [showVideoCall, setShowVideoCall] = useState(
    Boolean(activity?.customFields?.videoCallUrl),
  );
  const [availability, setAvailability] = useState<"free" | "busy">(
    activity?.customFields?.availability === "busy" ? "busy" : "free",
  );
  const [markDone, setMarkDone] = useState(Boolean(activity?.completedAt));
  const activityTypes = [
    { id: "call" as const, label: "Call", icon: Phone },
    { id: "meeting" as const, label: "Meeting", icon: Users },
    { id: "task" as const, label: "Task", icon: CheckSquare },
    { id: "deadline" as const, label: "Deadline", icon: Flag },
    { id: "lunch" as const, label: "Lunch", icon: Utensils },
  ];
  const startAt = new Date(`${startDate}T${startTime}`);
  const endAt = new Date(`${endDate}T${endTime}`);
  const durationMinutes = Math.max(
    15,
    Math.round((endAt.getTime() - startAt.getTime()) / 60000) || 60,
  );
  const previewTop =
    Math.max(0, Math.min(24, startAt.getHours() + startAt.getMinutes() / 60)) *
    48;
  const previewHeight = Math.max(
    28,
    Math.min(24 * 48 - previewTop, (durationMinutes / 60) * 48),
  );
  const dayActivities = activities.filter(
    (activity) =>
      activity.type === "planned" &&
      activity.dueAt &&
      new Date(activity.dueAt).toDateString() === startAt.toDateString(),
  );

  useEffect(() => {
    if (timelineRef.current) {
      timelineRef.current.scrollTop = Math.max(
        0,
        (initialStart.getHours() - 2) * 48,
      );
    }
    if (descriptionRef.current) {
      descriptionRef.current.innerHTML = String(
        activity?.customFields?.description || "",
      );
    }
  }, [activity?.customFields, initialStart]);

  const shiftDay = (amount: number) => {
    const nextStart = new Date(startAt);
    const nextEnd = new Date(endAt);
    nextStart.setDate(nextStart.getDate() + amount);
    nextEnd.setDate(nextEnd.getDate() + amount);
    setStartDate(localDate(nextStart));
    setEndDate(localDate(nextEnd));
  };
  const formatDescription = (
    command: "bold" | "italic" | "underline" | "insertUnorderedList",
  ) => {
    descriptionRef.current?.focus();
    document.execCommand(command, false);
    setDescription(descriptionRef.current?.innerHTML || "");
  };
  const save = async () => {
    if (
      !title.trim() ||
      Number.isNaN(startAt.getTime()) ||
      Number.isNaN(endAt.getTime()) ||
      endAt <= startAt
    ) {
      toast.error("Enter a title and a valid activity time range");
      return;
    }
    await onSave({
      title: title.trim(),
      startAt,
      endAt,
      kind,
      priority,
      description: descriptionRef.current?.innerHTML || description,
      location,
      videoCallUrl,
      availability,
      markDone,
    });
  };
  const handleTimelinePointerMove = (
    event: React.PointerEvent<HTMLDivElement>,
  ) => {
    if (!timelineInteraction || !timelineRef.current) return;
    const timelineRect = timelineRef.current.getBoundingClientRect();
    const pointerY =
      event.clientY - timelineRect.top + timelineRef.current.scrollTop;
    const pointerMinutes = Math.round(((pointerY / 48) * 60) / 15) * 15;
    if (timelineInteraction === "resize-start") {
      const endMinutes =
        endAt.toDateString() === startAt.toDateString()
          ? endAt.getHours() * 60 + endAt.getMinutes()
          : 24 * 60;
      const nextMinutes = Math.max(
        0,
        Math.min(endMinutes - 15, pointerMinutes),
      );
      const nextStart = new Date(`${startDate}T00:00`);
      nextStart.setMinutes(nextMinutes);
      setStartTime(localTime(nextStart));
      return;
    }
    if (timelineInteraction === "resize-end") {
      const startMinutes = startAt.getHours() * 60 + startAt.getMinutes();
      const nextMinutes = Math.max(
        startMinutes + 15,
        Math.min(24 * 60, pointerMinutes),
      );
      const nextEnd = new Date(`${startDate}T00:00`);
      nextEnd.setMinutes(nextMinutes);
      setEndDate(localDate(nextEnd));
      setEndTime(localTime(nextEnd));
      return;
    }
    const rawY = pointerY - dragOffsetRef.current;
    const snappedMinutes = Math.round(((rawY / 48) * 60) / 15) * 15;
    const nextMinutes = Math.max(
      0,
      Math.min(24 * 60 - durationMinutes, snappedMinutes),
    );
    const nextStart = new Date(`${startDate}T00:00`);
    nextStart.setMinutes(nextMinutes);
    const nextEnd = new Date(nextStart.getTime() + durationMinutes * 60000);
    setStartTime(localTime(nextStart));
    setEndDate(localDate(nextEnd));
    setEndTime(localTime(nextEnd));
  };

  return (
    <div className="grid overflow-hidden lg:grid-cols-[minmax(0,1fr)_280px]">
      <div className="space-y-4 p-4">
        <Input
          autoFocus
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          placeholder="Activity title"
          className="h-11 text-xl"
        />
        <div className="flex flex-wrap gap-2">
          {activityTypes.map(({ id, label, icon: Icon }) => (
            <Button
              key={id}
              type="button"
              variant={kind === id ? "default" : "outline"}
              size="icon-lg"
              onClick={() => {
                const hasDefaultTitle =
                  activityTypes.some((item) => item.label === title) ||
                  !title.trim();
                setKind(id);
                if (hasDefaultTitle) setTitle(label);
              }}
              title={label}
            >
              <Icon className="h-4 w-4" />
            </Button>
          ))}
        </div>
        <div className="grid gap-2 sm:grid-cols-[1fr_1fr_auto_1fr_1fr] sm:items-center">
          <Input
            type="date"
            value={startDate}
            onChange={(event) => setStartDate(event.target.value)}
          />
          <Input
            type="time"
            value={startTime}
            onChange={(event) => setStartTime(event.target.value)}
          />
          <span className="text-center">–</span>
          <Input
            type="time"
            value={endTime}
            onChange={(event) => setEndTime(event.target.value)}
          />
          <Input
            type="date"
            value={endDate}
            onChange={(event) => setEndDate(event.target.value)}
          />
        </div>
        <div className="relative flex items-center gap-2">
          <Flag className="h-4 w-4 text-muted-foreground" />
          <button
            type="button"
            onClick={() => setPriorityOpen((open) => !open)}
            className="flex h-9 items-center gap-2 rounded-md border border-input bg-background px-3 text-sm font-medium"
          >
            {priority === "none"
              ? "Priority"
              : priority.charAt(0).toUpperCase() + priority.slice(1)}
            <ChevronDown className="h-4 w-4" />
          </button>
          {priorityOpen && (
            <div className="absolute left-6 top-11 z-40 w-52 rounded-xl border border-border bg-popover p-2 shadow-xl">
              {(["none", "high", "medium", "low"] as const).map((value) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => {
                    setPriority(value);
                    setPriorityOpen(false);
                  }}
                  className="flex w-full items-center justify-between rounded-md px-3 py-2 text-left text-sm capitalize hover:bg-muted"
                >
                  {value === "none" ? "No priority" : value}
                  {priority === value && (
                    <Check className="h-4 w-4 text-primary-emphasis" />
                  )}
                </button>
              ))}
            </div>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-1 text-sm">
          <button
            type="button"
            onClick={() => setShowLocation((visible) => !visible)}
            className="font-medium text-primary-emphasis"
          >
            Add Location,
          </button>
          <button
            type="button"
            onClick={() => setShowVideoCall((visible) => !visible)}
            className="font-medium text-primary-emphasis"
          >
            Video call,
          </button>
          <span className="font-medium text-primary-emphasis">Description</span>
        </div>
        {showLocation && (
          <div className="relative">
            <MapPin className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              value={location}
              onChange={(event) => setLocation(event.target.value)}
              placeholder="Location"
              className="pl-9"
            />
          </div>
        )}
        {showVideoCall && (
          <div className="relative">
            <Video className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              type="url"
              value={videoCallUrl}
              onChange={(event) => setVideoCallUrl(event.target.value)}
              placeholder="https://meeting-link.example"
              className="pl-9"
            />
          </div>
        )}
        <Select
          value={availability}
          onValueChange={(value) => setAvailability(value as "free" | "busy")}
        >
          <SelectTrigger className="w-24">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="free">Free</SelectItem>
            <SelectItem value="busy">Busy</SelectItem>
          </SelectContent>
        </Select>
        <div className="overflow-hidden rounded-xl border border-amber-200 bg-amber-50/80 shadow-sm ring-1 ring-amber-100/60 dark:border-amber-900/50 dark:bg-amber-950/20 dark:ring-amber-950/40">
          <div
            ref={descriptionRef}
            contentEditable
            suppressContentEditableWarning
            data-placeholder="Add a description…"
            onInput={(event) => setDescription(event.currentTarget.innerHTML)}
            className="min-h-32 p-4 text-sm leading-6 outline-none empty:before:text-muted-foreground empty:before:content-[attr(data-placeholder)]"
          />
          <div className="flex gap-1 border-t border-amber-200 bg-background/40 px-3 py-2.5 dark:border-amber-900/50">
            {(
              [
                { label: "Bold", icon: Bold, command: "bold" },
                { label: "Italic", icon: Italic, command: "italic" },
                { label: "Underline", icon: Underline, command: "underline" },
                { label: "List", icon: List, command: "insertUnorderedList" },
              ] as const
            ).map(({ label, icon: Icon, command }) => (
              <Button
                key={label}
                type="button"
                variant="ghost"
                size="icon"
                onMouseDown={(event) => {
                  event.preventDefault();
                  formatDescription(command);
                }}
                title={label}
              >
                <Icon className="h-4 w-4" />
              </Button>
            ))}
          </div>
        </div>
        <div className="rounded-md border border-border px-3 py-2 text-sm">
          <UserRound className="mr-2 inline h-4 w-4" />
          {user?.name || user?.email || "You"} (You)
        </div>
        {contactName && (
          <div className="rounded-md border border-border px-3 py-2 text-sm">
            <UserRound className="mr-2 inline h-4 w-4" />
            {contactName}
          </div>
        )}
        {companyName && (
          <div className="rounded-md border border-border px-3 py-2 text-sm">
            <Building2 className="mr-2 inline h-4 w-4" />
            {companyName}
          </div>
        )}
        <div className="flex flex-wrap items-center justify-end gap-3 border-t border-border pt-3">
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={markDone}
              onChange={(event) => setMarkDone(event.target.checked)}
            />
            Mark as done
          </label>
          <Button
            type="button"
            variant="outline"
            size="lg"
            onClick={onCancel}
            disabled={saving}
          >
            Cancel
          </Button>
          <Button
            type="button"
            size="lg"
            onClick={() => void save()}
            disabled={saving}
          >
            {saving && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}
            Save
          </Button>
        </div>
      </div>
      <div className="border-l border-border bg-muted/10">
        <div className="flex items-center justify-between border-b border-border px-3 py-3 text-sm font-semibold">
          <span>
            {startAt.toLocaleDateString(undefined, {
              weekday: "long",
              month: "long",
              day: "numeric",
            })}
          </span>
          <span className="flex gap-1">
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              onClick={() => shiftDay(-1)}
              title="Previous day"
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              onClick={() => shiftDay(1)}
              title="Next day"
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </span>
        </div>
        <div
          ref={timelineRef}
          className="relative h-[540px] touch-none overflow-y-auto"
          onPointerMove={handleTimelinePointerMove}
          onPointerUp={() => setTimelineInteraction(null)}
          onPointerCancel={() => setTimelineInteraction(null)}
        >
          <div className="relative h-[1152px]">
            {Array.from({ length: 25 }, (_, index) => (
              <div
                key={index}
                className="absolute left-0 right-0 flex h-12 border-t border-border"
                style={{ top: index * 48 }}
              >
                <span className="w-14 -translate-y-2 bg-background pr-2 text-right text-xs text-muted-foreground">
                  {new Date(2000, 0, 1, index).toLocaleTimeString([], {
                    hour: "numeric",
                  })}
                </span>
              </div>
            ))}
            {dayActivities.map((activity) => {
              const itemStart = new Date(activity.dueAt!);
              const top =
                (itemStart.getHours() + itemStart.getMinutes() / 60) * 48;
              const height = Math.max(
                24,
                ((activity.durationMinutes || 60) / 60) * 48,
              );
              return (
                <div
                  key={activity.id}
                  className="absolute left-16 right-3 overflow-hidden rounded-sm bg-muted px-2 py-1 text-xs font-semibold text-foreground"
                  style={{ top, height }}
                >
                  <span className="flex items-center gap-1">
                    <CalendarDays className="h-3.5 w-3.5" />
                    {activity.content}
                  </span>
                </div>
              );
            })}
            <div
              role="slider"
              aria-label="Activity time"
              aria-valuetext={`${startTime} to ${endTime}`}
              tabIndex={0}
              onPointerDown={(event) => {
                const rect = event.currentTarget.getBoundingClientRect();
                dragOffsetRef.current = event.clientY - rect.top;
                event.currentTarget.setPointerCapture(event.pointerId);
                setTimelineInteraction("move");
              }}
              onKeyDown={(event) => {
                if (event.key !== "ArrowUp" && event.key !== "ArrowDown")
                  return;
                event.preventDefault();
                const amount = event.key === "ArrowUp" ? -15 : 15;
                const nextStart = new Date(startAt.getTime() + amount * 60000);
                const nextEnd = new Date(endAt.getTime() + amount * 60000);
                if (
                  nextStart.toDateString() !== startAt.toDateString() ||
                  nextEnd.toDateString() !== endAt.toDateString()
                )
                  return;
                setStartTime(localTime(nextStart));
                setEndTime(localTime(nextEnd));
              }}
              className={`absolute left-16 right-3 z-10 select-none overflow-hidden rounded-sm bg-blue-600 px-2 py-1 text-xs font-semibold text-white shadow-sm ${timelineInteraction === "move" ? "cursor-grabbing ring-2 ring-blue-300" : timelineInteraction ? "ring-2 ring-blue-300" : "cursor-grab"}`}
              style={{ top: previewTop, height: previewHeight }}
            >
              <span
                aria-hidden="true"
                onPointerDown={(event) => {
                  event.stopPropagation();
                  event.currentTarget.setPointerCapture(event.pointerId);
                  setTimelineInteraction("resize-start");
                }}
                className="absolute inset-x-0 top-0 z-20 h-2 cursor-ns-resize bg-blue-400/0 hover:bg-blue-300/70"
              >
                <span className="absolute left-1/2 top-1 h-0.5 w-8 -translate-x-1/2 rounded-full bg-white/70" />
              </span>
              <span className="flex items-center gap-1">
                {kind === "call" ? (
                  <Phone className="h-3.5 w-3.5" />
                ) : (
                  <Users className="h-3.5 w-3.5" />
                )}
                {title || "Activity"}
              </span>
              <span className="mt-0.5 block font-normal">
                {startAt.toLocaleTimeString([], {
                  hour: "numeric",
                  minute: "2-digit",
                })}{" "}
                →{" "}
                {endAt.toLocaleTimeString([], {
                  hour: "numeric",
                  minute: "2-digit",
                })}
              </span>
              <span
                aria-hidden="true"
                onPointerDown={(event) => {
                  event.stopPropagation();
                  event.currentTarget.setPointerCapture(event.pointerId);
                  setTimelineInteraction("resize-end");
                }}
                className="absolute inset-x-0 bottom-0 z-20 h-2 cursor-ns-resize bg-blue-400/0 hover:bg-blue-300/70"
              >
                <span className="absolute bottom-1 left-1/2 h-0.5 w-8 -translate-x-1/2 rounded-full bg-white/70" />
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

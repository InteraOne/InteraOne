import { DropdownMenu } from "radix-ui";
import { Check, ChevronDown } from "lucide-react";
import { cn } from "@/shared/lib/utils";

type FilterOption = { value: string; label: string };

export function FilterSelect({
  value,
  options,
  onValueChange,
  ariaLabel,
  className,
}: {
  value: string;
  options: readonly FilterOption[];
  onValueChange: (value: string) => void;
  ariaLabel: string;
  className?: string;
}) {
  const selected = options.find((option) => option.value === value);

  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger
        aria-label={ariaLabel}
        className={cn(
          "inline-flex h-10 min-w-0 items-center justify-between gap-3 rounded-[7px] border border-border bg-background px-3 text-left text-sm text-foreground outline-none transition-colors hover:bg-muted/40 focus-visible:border-primary-emphasis focus-visible:ring-2 focus-visible:ring-primary/15 cursor-pointer",
          className,
        )}
      >
        <span className="truncate">{selected?.label ?? value}</span>
        <ChevronDown
          className="size-4 shrink-0 text-muted-foreground"
          aria-hidden="true"
        />
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="start"
          sideOffset={4}
          className="z-50 max-h-[min(18rem,var(--radix-dropdown-menu-content-available-height))] min-w-[var(--radix-dropdown-menu-trigger-width)] max-w-[min(22rem,calc(100vw-2rem))] overflow-y-auto overscroll-contain rounded-[10px] border border-border bg-popover p-1.5 text-popover-foreground shadow-xl outline-none"
        >
          <DropdownMenu.RadioGroup value={value} onValueChange={onValueChange}>
            {options.map((option) => (
              <DropdownMenu.RadioItem
                key={option.value}
                value={option.value}
                className="relative flex min-h-8 cursor-pointer select-none items-center rounded-[6px] py-1.5 pl-2.5 pr-8 text-[13px] text-foreground outline-none data-[highlighted]:bg-accent data-[highlighted]:text-accent-foreground"
              >
                <span className="truncate">{option.label}</span>
                <DropdownMenu.ItemIndicator className="absolute right-3">
                  <Check className="size-4" aria-hidden="true" />
                </DropdownMenu.ItemIndicator>
              </DropdownMenu.RadioItem>
            ))}
          </DropdownMenu.RadioGroup>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

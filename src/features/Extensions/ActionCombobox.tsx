import { useMemo, useState } from "react";
import { Check, ChevronsUpDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

interface ActionComboboxProps {
  id: string;
  value: string;
  onChange: (value: string) => void;
  /** Actions of the platform catalog. */
  catalogActions: string[];
  /** Actions declared in the manifest being edited, not yet saved. */
  declaredActions: string[];
  /** Text of the empty value, e.g. "Any signed-in user". */
  emptyLabel: string;
  onBlur?: () => void;
  describedBy?: string;
}

/** Searchable permission picker: the empty choice first, then this manifest's own (possibly
 * unsaved) actions, then the platform catalog. A stored value that is in neither list stays visible. */
export function ActionCombobox({
  id,
  value,
  onChange,
  catalogActions,
  declaredActions,
  emptyLabel,
  onBlur,
  describedBy,
}: ActionComboboxProps) {
  const [open, setOpen] = useState(false);
  const own = useMemo(() => Array.from(new Set(declaredActions.map((a) => a.trim()).filter(Boolean))), [declaredActions]);
  const platform = useMemo(
    () => Array.from(new Set(catalogActions)).filter((a) => !own.includes(a)).sort(),
    [catalogActions, own]
  );
  const unknown = value && !own.includes(value) && !platform.includes(value);

  const select = (next: string) => {
    onChange(next);
    setOpen(false);
  };
  const item = (action: string, hint?: string) => (
    <CommandItem key={action} value={action} onSelect={() => select(action)}>
      <Check className={cn("mr-2 h-4 w-4", value === action ? "opacity-100" : "opacity-0")} aria-hidden />
      <span className="font-mono text-xs">{action}</span>
      {hint && <span className="ml-2 text-xs text-muted-foreground">{hint}</span>}
    </CommandItem>
  );

  return (
    <Popover
      modal
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) onBlur?.();
      }}
    >
      <PopoverTrigger asChild>
        <Button
          id={id}
          type="button"
          variant="outline"
          role="combobox"
          aria-expanded={open}
          aria-describedby={describedBy}
          className="w-full justify-between"
        >
          <span className={cn("truncate", !value && "text-muted-foreground")}>{value || emptyLabel}</span>
          <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" aria-hidden />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[var(--radix-popover-trigger-width)] min-w-64 p-0" align="start">
        <Command>
          <CommandInput placeholder="Search permissions…" aria-label="Search permissions" />
          <CommandList>
            <CommandEmpty>No permission matches.</CommandEmpty>
            <CommandGroup>
              <CommandItem value={`__none__ ${emptyLabel}`} onSelect={() => select("")}>
                <Check className={cn("mr-2 h-4 w-4", !value ? "opacity-100" : "opacity-0")} aria-hidden />
                {emptyLabel}
              </CommandItem>
            </CommandGroup>
            {unknown && <CommandGroup heading="Current value (not found)">{item(value, "unknown action")}</CommandGroup>}
            {own.length > 0 && <CommandGroup heading="Declared in this manifest">{own.map((a) => item(a, "unsaved"))}</CommandGroup>}
            {platform.length > 0 && <CommandGroup heading="Platform catalog">{platform.map((a) => item(a))}</CommandGroup>}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}

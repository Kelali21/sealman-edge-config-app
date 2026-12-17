import { useState } from "react";
import { AlertTriangle, Check, ChevronsUpDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import { SUPPORTED_OUTLETS } from "./outlets/outlets";
import { outletInfo } from "./uiDraft";

interface OutletComboboxProps {
  id: string;
  ariaLabel?: string;
  target: string;
  placement: string;
  onChange: (target: string, placement: string) => void;
  onBlur?: () => void;
  invalid?: boolean;
  describedBy?: string;
}

/** Searchable single selector over the outlets the running app renders. A stored pair this
 * version cannot render stays selected (with a warning) until the author replaces it. */
export function OutletCombobox({ id, ariaLabel, target, placement, onChange, onBlur, invalid, describedBy }: OutletComboboxProps) {
  const [open, setOpen] = useState(false);
  const selected = outletInfo(target, placement);
  const hasValue = Boolean(target && placement);
  const unsupported = hasValue && !selected;

  const select = (nextTarget: string, nextPlacement: string) => {
    onChange(nextTarget, nextPlacement);
    setOpen(false);
  };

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
          aria-label={`${ariaLabel ?? "Location"}: ${selected ? selected.label : hasValue ? `${target} / ${placement}` : "not chosen"}`}
          aria-expanded={open}
          aria-invalid={invalid || undefined}
          aria-describedby={describedBy}
          className="h-auto min-h-9 w-full justify-between py-1.5 text-left"
        >
          <span className="flex min-w-0 flex-col items-start">
            {selected ? (
              <>
                <span className="truncate">{selected.label}</span>
                <span className="truncate font-mono text-xs font-normal text-muted-foreground">
                  {selected.target} / {selected.placement}
                </span>
              </>
            ) : unsupported ? (
              <>
                <span className="flex items-center gap-1 truncate text-amber-700">
                  <AlertTriangle className="h-3.5 w-3.5" aria-hidden /> Not available in this Sealman version
                </span>
                <span className="truncate font-mono text-xs font-normal text-muted-foreground">
                  {target} / {placement}
                </span>
              </>
            ) : (
              <span className="text-muted-foreground">Choose where the panel appears…</span>
            )}
          </span>
          <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" aria-hidden />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[var(--radix-popover-trigger-width)] min-w-72 p-0" align="start">
        <Command
          filter={(value, search) => (value.toLowerCase().includes(search.trim().toLowerCase()) ? 1 : 0)}
        >
          <CommandInput placeholder="Search locations, e.g. tab, module, endpoint…" aria-label="Search locations" />
          <CommandList>
            <CommandEmpty>No location matches. Try “tab”, “module”, “replace” or “endpoint”.</CommandEmpty>
            <CommandGroup>
              {SUPPORTED_OUTLETS.map((outlet) => {
                const isSelected = outlet.target === target && outlet.placement === placement;
                return (
                  <CommandItem
                    key={`${outlet.target}:${outlet.placement}`}
                    value={`${outlet.label} ${outlet.target} ${outlet.placement} ${outlet.description}`}
                    onSelect={() => select(outlet.target, outlet.placement)}
                    className="items-start"
                  >
                    <Check className={cn("mr-2 mt-0.5 h-4 w-4 shrink-0", isSelected ? "opacity-100" : "opacity-0")} aria-hidden />
                    <span className="flex min-w-0 flex-col">
                      <span>{outlet.label}</span>
                      <span className="font-mono text-xs text-muted-foreground">
                        {outlet.target} / {outlet.placement}
                      </span>
                      <span className="text-xs text-muted-foreground">{outlet.description}</span>
                    </span>
                  </CommandItem>
                );
              })}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}

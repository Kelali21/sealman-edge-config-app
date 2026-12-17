import { useId } from "react";
import type { ReactNode } from "react";
import { ChevronDown, ChevronRight, X } from "lucide-react";
import { Button } from "@/components/ui/button";

interface CollapsibleCardProps {
  /** Summary shown in the header; keep it short, it is also the accessible name of the toggle. */
  title: ReactNode;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onRemove: () => void;
  removeLabel: string;
  /** Extra header content (badges) between title and the remove button. */
  badge?: ReactNode;
  children: ReactNode;
}

/** The one collapsible card of the extension form: routes and panels use it. */
export function CollapsibleCard({ title, open, onOpenChange, onRemove, removeLabel, badge, children }: CollapsibleCardProps) {
  const regionId = useId();
  return (
    <section className="rounded-md border">
      <div className={`flex items-center gap-2 bg-muted/20 px-3 py-2 ${open ? "border-b" : ""}`}>
        <button
          type="button"
          className="flex min-w-0 flex-1 items-center gap-2 text-left text-sm font-medium"
          aria-expanded={open}
          aria-controls={regionId}
          onClick={() => onOpenChange(!open)}
        >
          {open ? <ChevronDown className="h-4 w-4 shrink-0" aria-hidden /> : <ChevronRight className="h-4 w-4 shrink-0" aria-hidden />}
          <span className="flex min-w-0 items-center truncate">{title}</span>
        </button>
        {badge}
        <Button
          type="button"
          size="icon"
          variant="ghost"
          className="h-8 w-8 shrink-0 text-muted-foreground hover:text-destructive"
          aria-label={removeLabel}
          onClick={onRemove}
        >
          <X className="h-4 w-4" aria-hidden />
        </Button>
      </div>
      <div id={regionId} hidden={!open} className="space-y-4 p-3">
        {open && children}
      </div>
    </section>
  );
}

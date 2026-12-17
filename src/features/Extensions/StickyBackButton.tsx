import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";

/** Back button that stays visible while the page scrolls (the section layout is the scroll container). */
export function StickyBackButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <div className="sticky top-0 z-20 -mt-1 bg-page py-2">
      <Button variant="outline" size="sm" className="h-7 px-2 bg-card" onClick={onClick}>
        <ArrowLeft className="h-4 w-4 mr-1" />
        {label}
      </Button>
    </div>
  );
}

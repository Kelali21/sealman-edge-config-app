import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ClipboardIcon } from "@radix-ui/react-icons";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { useClipboardCopy } from "../../../hooks";
import { useId } from "react";

interface Props {
  readonly virtualIp?: string;
}

export function CopyVirtualIp({ virtualIp }: Props) {
  const { copy } = useClipboardCopy()
  const inputId = useId();

  if (!virtualIp) {
    return (
      // This should not happen, but just in case
      <p>No virtual IP found</p>
    );
  }

  return (
    <div className="space-y-4">
      <p>
        To connect your computer to this device or endpoint you must use the following virtual IP. You can copy it by
        clicking on the button.
      </p>
      <div>
        <Label htmlFor={inputId}>Virtual IP</Label>
        <div className="flex gap-1">
          <Input id={inputId} disabled value={virtualIp} />
          <TooltipProvider>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button type="button" variant="outline" size="icon" aria-label="Copy virtual IP" onClick={async () => await copy(virtualIp)}>
                  <ClipboardIcon />
                </Button>
              </TooltipTrigger>
              <TooltipContent>Copy endpoint virtual IP</TooltipContent>
            </Tooltip>
          </TooltipProvider>
        </div>
      </div>
    </div>
  );
}

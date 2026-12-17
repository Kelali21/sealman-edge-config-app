import { ReactNode } from "react";
import {
  Tooltip as ShadTooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";

interface props {
  content: ReactNode;
  children: ReactNode;
  disabled?: boolean;
}

export function Tooltip({ children, content, disabled = false }: props) {
  return (
    <TooltipProvider>
      <ShadTooltip>
        <TooltipTrigger asChild disabled={disabled}>
          {children}
        </TooltipTrigger>
        <TooltipContent>{content}</TooltipContent>
      </ShadTooltip>
    </TooltipProvider>
  );
}

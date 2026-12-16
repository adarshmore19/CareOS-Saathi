import * as React from "react";
import { Button, type ButtonProps } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export const NouveauButton = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, ...props }, ref) => {
    return (
      <Button
        ref={ref}
        className={cn("active:translate-y-px motion-reduce:active:translate-y-0", className)}
        {...props}
      />
    );
  }
);
NouveauButton.displayName = "NouveauButton";

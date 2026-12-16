import * as React from "react";
import { cn } from "@/lib/utils";

export type SelectProps = React.SelectHTMLAttributes<HTMLSelectElement>;

export const Select = React.forwardRef<HTMLSelectElement, SelectProps>(
  ({ className, children, ...props }, ref) => {
    return (
      <select
        ref={ref}
        className={cn(
          "flex min-h-11 w-full rounded-xl border border-[#b9b08e] bg-[#fffff9] px-3.5 py-2.5 text-base text-[#1c2526] focus-visible:border-[#008080] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#008080] disabled:cursor-not-allowed disabled:opacity-60 aria-[invalid=true]:border-[#800020]",
          className
        )}
        {...props}
      >
        {children}
      </select>
    );
  }
);
Select.displayName = "Select";

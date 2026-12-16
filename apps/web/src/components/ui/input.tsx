import * as React from "react";
import { cn } from "@/lib/utils";

export type InputProps = React.InputHTMLAttributes<HTMLInputElement>;

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ className, type = "text", ...props }, ref) => {
    return (
      <input
        type={type}
        ref={ref}
        className={cn(
          "flex min-h-11 w-full rounded-xl border border-[#b9b08e] bg-[#fffff9] px-3.5 py-2.5 text-base text-[#1c2526] placeholder:text-[#667373] focus-visible:border-[#008080] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#008080] disabled:cursor-not-allowed disabled:opacity-60 aria-[invalid=true]:border-[#800020] aria-[invalid=true]:ring-[#800020]",
          className
        )}
        {...props}
      />
    );
  }
);
Input.displayName = "Input";

import * as React from "react";
import { cn } from "@/lib/utils";

interface NouveauCardProps extends React.HTMLAttributes<HTMLDivElement> {
  ornate?: boolean;
  interactive?: boolean;
}

export function NouveauCard({
  className,
  ornate = false,
  interactive = false,
  children,
  ...props
}: NouveauCardProps) {
  return (
    <div
      className={cn(
        "relative rounded-xl border border-[#d6ceb0] bg-[#fffff7] text-[#1c2526] shadow-[0_4px_18px_-10px_rgba(28,37,38,0.16)]",
        interactive && "nouveau-hover-lift",
        className
      )}
      {...props}
    >
      {ornate && (
        <svg
          aria-hidden="true"
          viewBox="0 0 36 36"
          className="pointer-events-none absolute right-3 top-3 h-6 w-6 text-[#cfb53b]/70"
          fill="none"
        >
          <path
            d="M4 6C19 6 30 17 30 32"
            stroke="currentColor"
            strokeWidth="1.4"
            strokeLinecap="round"
          />
          <circle cx="24" cy="12" r="2.2" fill="#008080" fillOpacity="0.45" />
        </svg>
      )}
      {children}
    </div>
  );
}

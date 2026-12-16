import * as React from "react";
import { cn } from "@/lib/utils";

interface OrnamentalBorderProps extends React.HTMLAttributes<HTMLDivElement> {
  children: React.ReactNode;
}

export function OrnamentalBorder({ children, className, ...props }: OrnamentalBorderProps) {
  return (
    <div
      className={cn(
        "rounded-xl border border-[#cfb53b]/70 bg-[#fffff7] p-1 shadow-[0_6px_22px_-14px_rgba(28,37,38,0.22)]",
        className
      )}
      {...props}
    >
      <div className="rounded-[10px] border border-[#008080]/20 bg-[#fffff0]/75 p-5 sm:p-6">
        {children}
      </div>
    </div>
  );
}

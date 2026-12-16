import * as React from "react";
import { cn } from "@/lib/utils";

interface FloralFrameProps {
  children: React.ReactNode;
  className?: string;
}

export function FloralFrame({ children, className }: FloralFrameProps) {
  return (
    <div
      className={cn(
        "relative rounded-xl border border-[#cfb53b]/55 bg-[#fffdd0]/45 px-5 py-8 sm:p-9",
        className
      )}
    >
      <svg
        aria-hidden="true"
        viewBox="0 0 64 64"
        className="pointer-events-none absolute left-2 top-2 h-8 w-8 text-[#008080]/45"
        fill="none"
      >
        <path
          d="M6 48C6 22 22 6 48 6"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
        <path
          d="M15 29C15 19 22 14 31 15C25 22 21 26 15 29Z"
          stroke="#cfb53b"
          strokeWidth="1.2"
          fill="#fffff0"
        />
      </svg>
      <svg
        aria-hidden="true"
        viewBox="0 0 64 64"
        className="pointer-events-none absolute bottom-2 right-2 h-8 w-8 rotate-180 text-[#008080]/45"
        fill="none"
      >
        <path
          d="M6 48C6 22 22 6 48 6"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
        <path
          d="M15 29C15 19 22 14 31 15C25 22 21 26 15 29Z"
          stroke="#cfb53b"
          strokeWidth="1.2"
          fill="#fffff0"
        />
      </svg>
      {children}
    </div>
  );
}

import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-sm font-medium",
  {
    variants: {
      variant: {
        default: "border-[#008080]/25 bg-[#e6f3f2] text-[#005959]",
        outline: "border-[#d6ceb0] bg-[#fffff0] text-[#1c2526]",
        success: "border-[#808000]/40 bg-[#f4f6dc] text-[#3d4300]",
        warning: "border-[#cfb53b] bg-[#fff8d6] text-[#664400]",
        destructive: "border-[#800020]/30 bg-[#fae8ec] text-[#800020]",
        info: "border-[#005f9e]/30 bg-[#e6f2fa] text-[#004a7c]",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}

import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl text-base font-medium transition-all active:translate-y-px motion-reduce:transition-none motion-reduce:active:translate-y-0 disabled:pointer-events-none disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#008080] focus-visible:ring-offset-2 focus-visible:ring-offset-[#fffff0]",
  {
    variants: {
      variant: {
        default: "bg-[#008080] text-[#fffff0] shadow-xs hover:bg-[#006666]",
        secondary:
          "border border-[#d6ceb0] bg-[#fffdd0] text-[#006666] hover:border-[#cfb53b] hover:bg-[#fff8c2]",
        outline:
          "border border-[#d6ceb0] bg-transparent text-[#006666] hover:border-[#008080] hover:bg-[#fffdd0]/70",
        ghost: "text-[#1c2526] hover:bg-[#fffdd0]",
        destructive: "bg-[#800020] text-[#fffff0] hover:bg-[#660019]",
      },
      size: {
        default: "min-h-11 px-5 py-2.5",
        sm: "min-h-11 px-3.5 py-2 text-sm",
        lg: "min-h-12 px-6 py-3 text-lg",
        icon: "h-11 w-11",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : "button";
    return (
      <Comp className={cn(buttonVariants({ variant, size, className }))} ref={ref} {...props} />
    );
  }
);
Button.displayName = "Button";

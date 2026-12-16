"use client";

import * as React from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";

export const Sheet = DialogPrimitive.Root;
export const SheetTrigger = DialogPrimitive.Trigger;
export const SheetClose = DialogPrimitive.Close;

export function SheetContent({
  className,
  children,
  ...props
}: React.ComponentPropsWithoutRef<typeof DialogPrimitive.Content>) {
  return (
    <DialogPrimitive.Portal>
      <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-[#1c2526]/45 backdrop-blur-xs" />
      <DialogPrimitive.Content
        className={cn(
          "fixed inset-y-0 left-0 z-50 flex w-80 max-w-[88vw] flex-col border-r border-[#d6ceb0] bg-[#fffff0] p-6 shadow-xl focus:outline-none",
          className
        )}
        {...props}
      >
        <DialogPrimitive.Close
          aria-label="Close navigation menu"
          className="absolute right-4 top-4 inline-flex h-11 w-11 items-center justify-center rounded-xl text-[#495858] hover:bg-[#fffdd0] hover:text-[#1c2526]"
        >
          <X className="h-5 w-5" aria-hidden="true" />
        </DialogPrimitive.Close>
        {children}
      </DialogPrimitive.Content>
    </DialogPrimitive.Portal>
  );
}

export const SheetTitle = DialogPrimitive.Title;
export const SheetDescription = DialogPrimitive.Description;

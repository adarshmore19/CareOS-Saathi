import { cn } from "@/lib/utils";

interface BotanicalDividerProps {
  className?: string;
}

export function BotanicalDivider({ className }: BotanicalDividerProps) {
  return (
    <div
      aria-hidden="true"
      className={cn("flex w-full items-center justify-center py-4", className)}
    >
      <svg
        viewBox="0 0 640 36"
        className="h-9 w-full max-w-2xl text-[#cfb53b]"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <path
          d="M12 18C96 18 148 7 222 18C262 24 282 18 304 18"
          stroke="currentColor"
          strokeWidth="1.4"
          strokeLinecap="round"
        />
        <path
          d="M628 18C544 18 492 7 418 18C378 24 358 18 336 18"
          stroke="currentColor"
          strokeWidth="1.4"
          strokeLinecap="round"
        />
        <path
          d="M320 6C324.5 11.5 327 14.5 327 18C327 21.5 324.5 24.5 320 30C315.5 24.5 313 21.5 313 18C313 14.5 315.5 11.5 320 6Z"
          stroke="#008080"
          strokeWidth="1.5"
          fill="#FFFDD0"
        />
        <path
          d="M294 18C287 12 278 12 272 18C278 24 287 24 294 18Z"
          stroke="#008080"
          strokeWidth="1.25"
          fill="#FFFFF0"
        />
        <path
          d="M346 18C353 12 362 12 368 18C362 24 353 24 346 18Z"
          stroke="#008080"
          strokeWidth="1.25"
          fill="#FFFFF0"
        />
      </svg>
    </div>
  );
}

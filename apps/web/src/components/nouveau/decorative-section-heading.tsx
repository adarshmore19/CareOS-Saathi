import { cn } from "@/lib/utils";

interface DecorativeSectionHeadingProps {
  id?: string;
  eyebrow?: string;
  title: string;
  description?: string;
  align?: "left" | "center";
  className?: string;
}

export function DecorativeSectionHeading({
  id,
  eyebrow,
  title,
  description,
  align = "left",
  className,
}: DecorativeSectionHeadingProps) {
  return (
    <div
      className={cn(
        "space-y-2.5",
        align === "center" ? "mx-auto max-w-2xl text-center" : "max-w-3xl",
        className
      )}
    >
      {eyebrow && (
        <p className="inline-flex items-center gap-2 text-sm font-medium text-[#006666]">
          <span aria-hidden="true" className="inline-block h-1.5 w-6 rounded-full bg-[#cfb53b]" />
          <span>{eyebrow}</span>
        </p>
      )}
      <h2 id={id} className="text-2xl font-bold tracking-tight text-[#1c2526] sm:text-3xl">
        {title}
      </h2>
      {description && <p className="text-base text-[#495858] sm:text-lg">{description}</p>}
    </div>
  );
}

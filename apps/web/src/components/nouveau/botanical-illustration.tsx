import { cn } from "@/lib/utils";

interface BotanicalIllustrationProps {
  className?: string;
}

export function BotanicalIllustration({ className }: BotanicalIllustrationProps) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        "relative overflow-hidden rounded-xl border border-[#cfb53b]/70 bg-gradient-to-br from-[#fffdd0] via-[#fffff0] to-[#e9f5f3] p-6 shadow-sm",
        className
      )}
    >
      <svg
        viewBox="0 0 420 340"
        className="h-auto w-full"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        {/* Stained-glass inspired Art Nouveau arch */}
        <path
          d="M44 318V168C44 82 118 22 210 22C302 22 376 82 376 168V318"
          stroke="#cfb53b"
          strokeWidth="2.5"
          fill="#fffff0"
          fillOpacity="0.85"
        />
        <path
          d="M64 318V170C64 96 128 42 210 42C292 42 356 96 356 170V318"
          stroke="#008080"
          strokeWidth="1.5"
          strokeDasharray="4 4"
        />

        {/* Soft mauve & teal stained-glass sun halo */}
        <circle cx="210" cy="142" r="70" fill="#e0b0ff" fillOpacity="0.24" />
        <circle cx="210" cy="142" r="46" fill="#008080" fillOpacity="0.12" stroke="#cfb53b" />

        {/* Flowing whiplash botanical stems */}
        <path
          d="M210 318C208 258 188 214 210 158C226 118 218 82 210 62"
          stroke="#008080"
          strokeWidth="3"
          strokeLinecap="round"
        />
        <path
          d="M208 260C166 238 134 212 114 176"
          stroke="#008080"
          strokeWidth="2.2"
          strokeLinecap="round"
        />
        <path
          d="M211 236C252 214 286 186 306 150"
          stroke="#008080"
          strokeWidth="2.2"
          strokeLinecap="round"
        />

        {/* Botanical leaves */}
        <path
          d="M114 176C124 152 154 150 172 174C152 192 128 192 114 176Z"
          fill="#008080"
          fillOpacity="0.82"
        />
        <path
          d="M306 150C296 126 266 124 248 148C268 166 292 166 306 150Z"
          fill="#005f9e"
          fillOpacity="0.72"
        />
        <path
          d="M206 205C174 196 156 218 162 242C184 242 204 226 206 205Z"
          fill="#808000"
          fillOpacity="0.68"
        />
        <path
          d="M214 185C246 176 264 198 258 222C236 222 216 206 214 185Z"
          fill="#808000"
          fillOpacity="0.68"
        />

        {/* Blossom crown */}
        <path
          d="M210 56C222 76 226 98 210 118C194 98 198 76 210 56Z"
          fill="#fffdd0"
          stroke="#cfb53b"
          strokeWidth="2"
        />
        <path
          d="M182 86C198 84 208 98 210 116C192 116 180 104 182 86Z"
          fill="#e0b0ff"
          fillOpacity="0.6"
          stroke="#800020"
          strokeOpacity="0.45"
        />
        <path
          d="M238 86C222 84 212 98 210 116C228 116 240 104 238 86Z"
          fill="#e0b0ff"
          fillOpacity="0.6"
          stroke="#800020"
          strokeOpacity="0.45"
        />

        {/* Interlocking family care rings at base */}
        <circle
          cx="192"
          cy="288"
          r="20"
          stroke="#005f9e"
          strokeWidth="2.2"
          fill="#fffff0"
          fillOpacity="0.75"
        />
        <circle
          cx="228"
          cy="288"
          r="20"
          stroke="#008080"
          strokeWidth="2.2"
          fill="#fffff0"
          fillOpacity="0.75"
        />
        <path d="M44 318H376" stroke="#cfb53b" strokeWidth="2" strokeLinecap="round" />
      </svg>
    </div>
  );
}

import { cn } from "@/lib/utils";

const FACE = "#5a3a06";

/**
 * The Daisy logo as a little plant: the logo's flower, with a small happy face, on a stem with two leaves,
 * swaying gently (still with reduced motion). Decorative: pair it with the "Daisy" name or a heading.
 */
export function DaisyPlant({ className }: { className?: string }) {
  return (
    // Wider than the plant itself (±44): the sway tips the flower a few units further each way.
    <svg viewBox="-54 44 108 166" aria-hidden className={cn("h-28 w-auto overflow-visible", className)}>
      <g className="daisy-sway">
        <path d="M0 206 C8 165 -8 135 0 104" fill="none" stroke="#7fb685" strokeWidth="4" strokeLinecap="round" />
        <path d="M2 162 C18 148 34 152 40 160 C30 170 14 170 2 162 Z" fill="#7fb685" />
        <path d="M-1 146 C-16 132 -32 136 -38 144 C-28 154 -12 154 -1 146 Z" fill="#8fc794" />
        {/* The logo's flower (a 32-unit square), scaled up and centred on the top of the stem. */}
        <g transform="translate(-41.6 50.4) scale(2.6)">
          {Array.from({ length: 8 }, (_, i) => (
            <ellipse key={i} cx="16" cy="7.5" rx="4.2" ry="7" fill="#fff" transform={`rotate(${i * 45} 16 16)`} />
          ))}
          <circle cx="16" cy="16" r="5" fill="#f59e0b" />
        </g>
        <circle cx="-4.5" cy="90" r="1.7" fill={FACE} />
        <circle cx="4.5" cy="90" r="1.7" fill={FACE} />
        <path d="M-3.5 94.5 Q0 98 3.5 94.5" fill="none" stroke={FACE} strokeWidth="1.4" strokeLinecap="round" />
        <ellipse cx="-8" cy="95" rx="2.2" ry="1.3" fill="#f4a6a0" />
        <ellipse cx="8" cy="95" rx="2.2" ry="1.3" fill="#f4a6a0" />
      </g>
    </svg>
  );
}

import type { Post } from "@/lib/blog/posts";
import { cn } from "@/lib/utils";

/** One flat drawing per subject, in the app's colours. See ../jambprep-design/blog/SPEC.md. */
const ART: Record<Post["cover"], { bg: string; art: React.ReactNode }> = {
  register: {
    bg: "var(--brand-deep)",
    art: (
      <>
        <rect x="92" y="30" width="136" height="164" rx="14" fill="#fff" />
        <rect x="130" y="20" width="60" height="22" rx="8" fill="var(--gold)" />
        {[66, 104, 142].map((y, i) => (
          <g key={y}>
            <rect x="110" y={y} width="24" height="24" rx="7" fill={i < 2 ? "var(--primary)" : "#e3ebe6"} />
            {i < 2 ? <path d={`M116 ${y + 12}l5 5 8-9`} fill="none" stroke="#fff" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" /> : null}
            <rect x="144" y={y + 4} width="62" height="7" rx="3.5" fill="#c6d5cc" />
            <rect x="144" y={y + 16} width="40" height="6" rx="3" fill="#e3ebe6" />
          </g>
        ))}
      </>
    ),
  },
  email: {
    bg: "var(--gold)",
    art: (
      <>
        <rect x="76" y="46" width="168" height="112" rx="14" fill="#fff" />
        <path d="M84 56l76 58 76-58" fill="none" stroke="var(--brand-deep)" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx="236" cy="146" r="32" fill="var(--brand-deep)" />
        <path d="M222 140h26l-8-8M250 153h-26l8 8" fill="none" stroke="#fff" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
      </>
    ),
  },
  sim: {
    bg: "var(--primary)",
    art: (
      <>
        <path d="M112 30h68l32 32v106a12 12 0 0 1-12 12h-88a12 12 0 0 1-12-12V42a12 12 0 0 1 12-12z" fill="#fff" />
        <rect x="124" y="82" width="64" height="72" rx="10" fill="var(--gold)" />
        <path d="M124 106h64M124 130h64M156 82v72" stroke="var(--brand-deep)" strokeWidth="4" />
        <circle cx="224" cy="54" r="28" fill="var(--brand-deep)" />
        <path d="M215 46a9 9 0 1 1 13 9c-3 2-4 3-4 6" fill="none" stroke="#fff" strokeWidth="5" strokeLinecap="round" />
        <circle cx="224" cy="70" r="3.5" fill="#fff" />
      </>
    ),
  },
};

export function Cover({ kind, className }: { kind: Post["cover"]; className?: string }) {
  const { bg, art } = ART[kind];
  return (
    <svg viewBox="0 0 320 210" preserveAspectRatio="xMidYMid slice" aria-hidden className={cn("block w-full", className)} style={{ background: bg }}>
      {art}
    </svg>
  );
}

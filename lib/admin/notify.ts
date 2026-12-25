/** Where a notification sent by hand can take a student when tapped. The send action accepts only these. */
export const OPENS = [
  { href: "/practice", label: "Practice" },
  { href: "/read/novel", label: "The JAMB novel" },
  { href: "/read", label: "Read" },
  { href: "/games", label: "Games" },
  { href: "/leaderboard", label: "Ranks" },
] as const;

import type { World } from "@/lib/games/worlds";

/** The sky of a world: its own signs, faint, behind the words. Plain text, so it costs nothing to load. */
export function WorldSky({ world }: { world: World }) {
  return (
    <span aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
      {world.glyphs.map((g, i) => (
        <span
          key={i}
          className="absolute font-display font-semibold opacity-20"
          style={{ left: `${(i * 29 + 48) % 92}%`, top: `${(i * 41 + 8) % 76}%`, fontSize: 16 + (i % 3) * 9, rotate: `${((i % 4) - 1.5) * 9}deg` }}
        >
          {g}
        </span>
      ))}
    </span>
  );
}

export const worldColours = (w: World) => ({ backgroundImage: `linear-gradient(135deg, ${w.from}, ${w.to})` });

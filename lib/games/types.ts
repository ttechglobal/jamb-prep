export type ExlGame = { id: string; title: string; subject: string; engine: string; summary: string; levels: number; url: string; free: boolean;
  /** Its picture (a whole SVG), box colour and topic heading, as EXL shows it. */
  art?: string; colour?: string; group?: string };
export type ExlCatalogue = { games: ExlGame[] };

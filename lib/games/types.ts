export type ExlGame = { id: string; title: string; subject: string; engine: string; summary: string; levels: number; url: string; free: boolean };
export type ExlCatalogue = { games: ExlGame[] };

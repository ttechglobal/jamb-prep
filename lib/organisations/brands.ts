/**
 * Organisations with a page of their own at /o/CODE. Any other organisation gets the plain join card.
 * A logo goes in public/organisations/ and its path in `logo`; until then the initials are shown.
 */
export interface Brand {
  /** As shown to students, which for a test link is without the word "test". */
  name: string;
  initials: string;
  logo: string | null;
  about: string;
  /** A link for the organisation to try. It has its own places and its own student list. */
  test?: boolean;
}

const RAF: Brand = {
  name: "Rasheedat Ajibade Foundation",
  initials: "RAF",
  logo: null,
  about: "Founded by Super Falcons star Rasheedat Ajibade to open doors for young Nigerians through sport and education.",
};

const BRANDS: Record<string, Brand> = {
  RAF7K4: RAF,
  RAFTRY: { ...RAF, test: true },
};

export const brandFor = (code: string | null): Brand | null => (code ? (BRANDS[code] ?? null) : null);

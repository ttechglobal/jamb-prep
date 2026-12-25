/** Each subject's corner of the games. The looks follow EXL Learn's worlds (its lib/games/worlds.ts). */
export type World = { name: string; tagline: string; from: string; to: string; glyphs: string[] };

const WORLDS: Record<string, World> = {
  english: { name: "English World", tagline: "Words, sentences and the traps in between.", from: "#6a2bd9", to: "#2a0f6b", glyphs: ["A", "b", "“ ”", "?", "Z", "!"] },
  mathematics: { name: "Maths World", tagline: "Spot the formula. Own the numbers.", from: "#0b7f8c", to: "#062a52", glyphs: ["π", "√", "+", "×", "∑", "x²"] },
  physics: { name: "Physics World", tagline: "Forces, energy and the rules behind them.", from: "#23307f", to: "#0b0b2b", glyphs: ["λ", "F", "Ω", "v", "⚡", "g"] },
  chemistry: { name: "Chemistry World", tagline: "Symbols, charges and what they make.", from: "#a8327a", to: "#33082b", glyphs: ["H₂O", "Na⁺", "⚗", "Fe", "→", "pH"] },
  biology: { name: "Biology World", tagline: "Living things and how they are related.", from: "#4a7a16", to: "#142806", glyphs: ["🌿", "🦋", "🧬", "🍄", "🐟", "🌱"] },
  economics: { name: "Economics World", tagline: "What gets made, who earns, and why.", from: "#b04a2a", to: "#31100a", glyphs: ["₦", "📈", "🏭", "D", "S", "%"] },
  government: { name: "Government World", tagline: "Who ruled, what changed, and when.", from: "#9a5b12", to: "#2e1a04", glyphs: ["1914", "⚖️", "1960", "🗳️", "1999", "📜"] },
  literature: { name: "Literature World", tagline: "Read the line, catch what it is doing.", from: "#5b3a8e", to: "#190d2e", glyphs: ["“ ”", "🎭", "✒️", "O!", "📖", "?"] },
  commerce: { name: "Commerce World", tagline: "Buying, selling and the papers in between.", from: "#146a8f", to: "#07202e", glyphs: ["₦", "🧾", "📦", "🚚", "%", "🏪"] },
  accounting: { name: "Accounts World", tagline: "Every naira has a place. Find it.", from: "#0f7a4d", to: "#06281f", glyphs: ["₦", "Dr", "Cr", "+", "=", "%"] },
};

export const worldFor = (subject: string): World =>
  WORLDS[subject] ?? { ...WORLDS.english, name: `${subject.charAt(0).toUpperCase()}${subject.slice(1)} World`, tagline: "Learn it by playing." };

/** How a game is played, for its card. */
const ENGINES: Record<string, { icon: string; name: string }> = {
  match: { icon: "🔗", name: "Match up" },
  choose: { icon: "🎯", name: "Fill the gap" },
  sort: { icon: "🧺", name: "Sort it" },
  build: { icon: "🧱", name: "Build it" },
  order: { icon: "🔢", name: "Put in order" },
  label: { icon: "🏷️", name: "Label it" },
  flip: { icon: "🃏", name: "Memory pairs" },
  recall: { icon: "🔤", name: "Spell it" },
  dial: { icon: "📏", name: "Number line" },
  balance: { icon: "⚖️", name: "Balance it" },
};
export const engineFor = (engine: string) => ENGINES[engine] ?? { icon: "🎮", name: "Game" };

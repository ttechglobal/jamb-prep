/** Each subject's box on the shelves. The looks follow EXL Learn (its lib/games/worlds.ts and public/art). */
export type Shelf = { label: string; colour: string; art?: string };

const SHELVES: Record<string, Shelf> = {
  english: { label: "English", colour: "#6d4aff", art: "book" },
  mathematics: { label: "Maths", colour: "#0a8484", art: "maths" },
  physics: { label: "Physics", colour: "#2b56c9", art: "physics" },
  chemistry: { label: "Chemistry", colour: "#cf3674", art: "chemistry" },
  biology: { label: "Biology", colour: "#1b8a4b" },
  economics: { label: "Economics", colour: "#8a3fc4", art: "economics" },
  government: { label: "Government", colour: "#11695f", art: "government" },
  literature: { label: "Literature", colour: "#b3471f", art: "literature" },
  commerce: { label: "Commerce", colour: "#2c6b9e" },
  accounting: { label: "Accounting", colour: "#a8325a", art: "accounting" },
};

export const shelfFor = (subject: string): Shelf => SHELVES[subject] ?? { label: subject.charAt(0).toUpperCase() + subject.slice(1), colour: "#6d4aff" };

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

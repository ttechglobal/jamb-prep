/** Shared by the Ask matching code and page. Rules: ../jambprep-design/ask/SPEC.md */

export type Source = { title: string; url: string };

export type Section = { title: string; items: string[] };

/** A button under an answer: tapping it asks `send`. */
export type Choice = { label: string; send: string };

export type Answer = {
  /** The answer in a sentence or two, or a heading for what follows. */
  text: string;
  sections?: Section[];
  /** A caution or next step, shown apart. */
  note?: string;
  sources?: Source[];
  choices?: Choice[];
  /** We had no answer, so the student is offered a way to send us the question. */
  unknown?: boolean;
  /** A lookup that came to nothing: not worth copying or sharing. */
  failed?: boolean;
};

// The types below belong to the AI version (answer.ts, gemini.ts, search.ts, server.ts), which the page does not use.
export type Topic = "requirements" | "cutoff" | "dates" | "registration" | "other";

export type Understood = {
  onTopic: boolean;
  topic: Topic;
  school: string;
  course: string;
  year: string;
  canonical: string;
  clarify: string;
};

export type SearchResult = Source & { content: string };

export type AiAnswer = Answer & { sources: Source[]; confirmed: boolean };

export type AskResult = AiAnswer & { key: string | null; from: "saved" | "brochure" | "search" | "reply"; searched: boolean };

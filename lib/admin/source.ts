export type Source = "ambassador" | "friend" | "sponsor" | "mock" | "direct";

export const SOURCE: Record<Source, string> = {
  ambassador: "Ambassadors",
  friend: "Friends who invited them",
  sponsor: "Sponsors",
  mock: "Monthly mock",
  direct: "Came directly",
};

/** Where one member came from, by name when a person brought them. */
export function cameFrom(source: Source | null | undefined, by: string | null | undefined) {
  if (!source) return "";
  if (source === "ambassador") return by ? `Ambassador ${by}` : "An ambassador";
  if (source === "friend") return by ? `Friend ${by}` : "A friend";
  return { sponsor: "Sponsor", mock: "Monthly mock", direct: "Direct" }[source];
}

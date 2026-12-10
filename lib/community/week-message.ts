/**
 * One WhatsApp message for the whole community: every stream's topics for the week, then what all of them share.
 * Built from the season plan's per-stream messages, so the wording stays in one place.
 */

const NUMBERED = /^\d+\.\s/;

/** Splits one stream's message into its heading, its topics and the lines everyone gets. */
function parts(message: string) {
  const [title = "", ...lines] = message.split("\n");
  return {
    // "JambPrep 300+ | Week 1 (…) | Arts" without the stream.
    heading: title.split(" | ").slice(0, -1).join(" | ") || title,
    topics: lines.filter((l) => NUMBERED.test(l)),
    rest: lines
      .filter((l) => !NUMBERED.test(l) && !l.startsWith("This week we focus"))
      .join("\n")
      .replace("these two", "your two topics")
      .trim(),
  };
}

/** "Science (medical)" and "Science (engineering)" with the same topics are simply "Science". */
function label(group: string[], all: string[]) {
  const base = (s: string) => s.replace(/\s*\(.*\)$/, "");
  const first = base(group[0]);
  const whole = group.every((s) => base(s) === first) && all.filter((s) => base(s) === first).length === group.length;
  return whole && group.length > 1 ? first : group.join(" / ");
}

export function weekMessage(streams: string[], messages: Record<string, string>) {
  const read = streams.filter((s) => messages[s]).map((stream) => ({ stream, ...parts(messages[stream]) }));
  if (!read.length) return "";

  const byTopics = new Map<string, string[]>();
  for (const r of read) {
    if (!r.topics.length) continue;
    const key = r.topics.join("\n");
    byTopics.set(key, [...(byTopics.get(key) ?? []), r.stream]);
  }

  const names = read.map((r) => r.stream);
  const blocks = [...byTopics].map(([topics, group]) => `*${label(group, names)}*\n${topics}`);
  return [`*${read[0].heading}*`, ...blocks, read[0].rest].join("\n\n");
}

import type { Block } from "@/lib/content/types";

/**
 * Splits off an instruction such as "Choose the word that best fills the gap." from the question it introduces, so it
 * can be set lighter. Many English questions carry both in one stem. Anything unclear is left whole.
 */
const DIRECTIVE = /^\s*(choose|select|fill|pick|from the (words|options|list)|in each of the)\b/i;

export function splitLead(stem: Block[]): { lead: Block[]; body: Block[] } {
  const [first, ...rest] = stem;
  if (first?.type !== "paragraph") return { lead: [], body: stem };
  const start = first.content[0];
  if (!start || "math" in start || !DIRECTIVE.test(start.text)) return { lead: [], body: stem };
  if (rest.length) return { lead: [first], body: rest };

  // One paragraph: the instruction ends at its first colon or full stop, if a real question follows.
  const end = /[:.]\s+/.exec(start.text);
  if (!end) return { lead: [], body: stem };
  const after = start.text.slice(end.index + end[0].length);
  const content = after ? [{ ...start, text: after }, ...first.content.slice(1)] : first.content.slice(1);
  const length = content.reduce((n, part) => n + ("math" in part ? part.math.length : part.text.length), 0);
  if (length < 8) return { lead: [], body: stem };
  return {
    lead: [{ type: "paragraph", content: [{ ...start, text: start.text.slice(0, end.index + 1) }] }],
    body: [{ type: "paragraph", content }],
  };
}

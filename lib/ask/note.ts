/**
 * Notes what students type, so we can answer the common questions. One small write per new question in a visit;
 * the database counts repeats on one row and stops adding rows at a fixed limit.
 */
const sent = new Set<string>();

export function noteQuestion(question: string, answered: boolean) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  const text = question.trim().toLowerCase();
  // Short replies such as "UI" say nothing on their own.
  if (!url || !key || text.length < 8 || sent.has(text) || sent.size >= 20) return;
  sent.add(text);
  void fetch(`${url}/rest/v1/rpc/note_question`, {
    method: "POST",
    headers: { apikey: key, "Content-Type": "application/json" },
    body: JSON.stringify({ p_question: text, p_answered: answered }),
    keepalive: true,
  }).catch(() => {});
}

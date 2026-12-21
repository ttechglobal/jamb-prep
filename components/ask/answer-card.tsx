"use client";

import { useState } from "react";
import { Check, Copy, ExternalLink, Info, MessageCircle, Share2 } from "lucide-react";
import type { Answer } from "@/lib/ask/types";

const WHATSAPP = "https://wa.me/2348163037314";

/** The answer as plain text, for copying and sharing. */
function asText(question: string, answer: Answer) {
  return [
    question,
    answer.text,
    ...(answer.sections ?? []).map((s) => [s.title, ...s.items.map((item) => `• ${item}`)].join("\n")),
    answer.note,
    (answer.sources ?? []).map((s) => s.url).join("\n"),
  ]
    .filter(Boolean)
    .join("\n\n");
}

const ACTION =
  "inline-flex min-h-10 items-center gap-1.5 rounded-full px-3 text-sm font-semibold text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50";

export function AnswerCard({ question, answer, onChoose }: { question: string; answer: Answer; onChoose: (send: string) => void }) {
  const [copied, setCopied] = useState(false);
  const structured = !!answer.sections?.length;
  // A question asked back has nothing to share.
  const shareable = !answer.failed && (structured || (!!answer.sources?.length && !answer.choices?.length));

  async function copy() {
    await navigator.clipboard?.writeText(asText(question, answer)).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <div>
      <p className={structured ? "font-display text-lg font-semibold leading-snug" : "leading-relaxed"}>{answer.text}</p>

      {answer.sections?.map((section) => (
        <section key={section.title} className="mt-4">
          <h3 className="text-xs font-bold uppercase tracking-wide text-primary">{section.title}</h3>
          {section.items.length === 1 ? (
            <p className="mt-1 leading-relaxed">{section.items[0]}</p>
          ) : (
            <ul className="mt-1 flex list-disc flex-col gap-1 pl-5 leading-relaxed marker:text-primary">
              {section.items.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          )}
        </section>
      ))}

      {answer.note ? (
        <p className="mt-4 flex gap-2 rounded-xl bg-gold-soft px-3 py-2.5 text-sm text-gold-ink">
          <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
          {answer.note}
        </p>
      ) : null}

      {answer.choices ? (
        <ul className="mt-3 flex flex-wrap gap-2">
          {answer.choices.map((choice) => (
            <li key={choice.label}>
              <button
                type="button"
                onClick={() => onChoose(choice.send)}
                className="min-h-10 rounded-full border border-primary/40 px-4 py-1.5 text-left text-sm font-semibold text-primary hover:bg-secondary focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
              >
                {choice.label}
              </button>
            </li>
          ))}
        </ul>
      ) : null}

      {answer.unknown || answer.failed ? (
        <a
          className="mt-3 inline-flex min-h-11 items-center gap-2 rounded-full bg-primary px-4 text-sm font-semibold text-primary-foreground"
          href={`${WHATSAPP}?text=${encodeURIComponent(`Hello JAMB Prep, my question is: ${question}`)}`}
          target="_blank"
          rel="noreferrer"
        >
          <MessageCircle className="size-4" aria-hidden /> Send us your question
        </a>
      ) : null}

      {answer.sources?.length ? (
        <ul aria-label="Sources" className="mt-4 flex flex-wrap gap-2">
          {answer.sources.map((source) => (
            <li key={source.url} className="max-w-full">
              <a
                href={source.url}
                target="_blank"
                rel="noreferrer"
                className="inline-flex min-h-8 max-w-full items-center gap-1.5 rounded-full bg-sky-soft px-3 text-xs font-semibold text-sky hover:underline"
              >
                <span className="truncate">{source.title}</span>
                <ExternalLink className="size-3 shrink-0" aria-hidden />
              </a>
            </li>
          ))}
        </ul>
      ) : null}

      {shareable ? (
        <div className="-mx-2 mt-3 flex flex-wrap items-center gap-x-1 border-t pt-2">
          <button type="button" className={ACTION} onClick={() => void copy()}>
            {copied ? <Check className="size-4" aria-hidden /> : <Copy className="size-4" aria-hidden />}
            <span role="status">{copied ? "Copied" : "Copy"}</span>
          </button>
          <a className={ACTION} href={`https://wa.me/?text=${encodeURIComponent(asText(question, answer))}`} target="_blank" rel="noreferrer">
            <Share2 className="size-4" aria-hidden /> Share
          </a>
          <a
            className={`${ACTION} ml-auto`}
            href={`${WHATSAPP}?text=${encodeURIComponent(`Hello JAMB Prep, this answer looks wrong. I asked: ${question}`)}`}
            target="_blank"
            rel="noreferrer"
          >
            Report a mistake
          </a>
        </div>
      ) : null}
    </div>
  );
}

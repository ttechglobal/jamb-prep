import Link from "next/link";
import { ArrowLeft, ChevronRight } from "lucide-react";
import { KIND_LABEL, SET_TEXTS, type TextKind } from "@/lib/literature";

/** Every set text, by kind. Those without notes yet say so. */
export default function LiteraturePage() {
  return (
    <div className="mx-auto max-w-2xl">
      <Link href="/read" className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" aria-hidden /> Read
      </Link>
      <h1 className="text-3xl leading-tight font-semibold">Literature set texts</h1>
      <p className="mt-0.5 text-muted-foreground">Notes and practice for the 2027 texts.</p>

      {(Object.keys(KIND_LABEL) as TextKind[]).map((kind) => (
        <section key={kind} className="mt-5">
          <h2 className="mb-2 font-display text-lg font-semibold">{KIND_LABEL[kind]}</h2>
          <ul className="game-card divide-y-2 overflow-hidden">
            {SET_TEXTS.filter((t) => t.kind === kind).map((t) => {
              const words = (
                <span className="min-w-0 flex-1">
                  <span className="block font-display leading-tight font-semibold">{t.title}</span>
                  <span className="block text-xs text-muted-foreground">
                    {t.author}
                    {t.ready ? "" : " · On the way"}
                  </span>
                </span>
              );
              return (
                <li key={t.slug}>
                  {t.ready ? (
                    <Link href={`/read/literature/${t.slug}`} className="flex min-h-14 items-center gap-3 px-3.5 py-2 transition-colors hover:bg-muted/60">
                      {words}
                      <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden />
                    </Link>
                  ) : (
                    <div className="flex min-h-14 items-center px-3.5 py-2 opacity-60">{words}</div>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}

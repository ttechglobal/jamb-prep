/** One boxed part of an admin page: what it is, one line about it, and its contents. */
export function AdminCard({ id, title, sub, children }: { id?: string; title: string; sub?: string; children?: React.ReactNode }) {
  return (
    <section id={id} className="game-card scroll-mt-20 overflow-x-auto p-4" aria-label={title}>
      <h2 className="text-lg font-semibold">{title}</h2>
      {sub ? <p className="text-sm text-muted-foreground">{sub}</p> : null}
      {children}
    </section>
  );
}

/** The one thing a page wants noticed. */
export function Headline({ title, text }: { title: string; text: string }) {
  return (
    <section className="game-card border-primary/30 bg-secondary p-4">
      <p className="font-display text-xl font-semibold">{title}</p>
      <p className="mt-1 text-sm">{text}</p>
    </section>
  );
}

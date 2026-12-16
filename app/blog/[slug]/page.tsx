import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BlogShell } from "@/components/blog/blog-shell";
import { Cover } from "@/components/blog/cover";
import { PostCard, PostMeta, Topic } from "@/components/blog/post-card";
import { findPost, POSTS, sectionId, type Section } from "@/lib/blog/posts";

const SITE = "https://jambprepa1.vercel.app";

// Every post is built ahead, so there is no placeholder to show while moving between them.
export const instant = false;

export function generateStaticParams() {
  return POSTS.map((post) => ({ slug: post.slug }));
}

export async function generateMetadata({ params }: PageProps<"/blog/[slug]">): Promise<Metadata> {
  const post = findPost((await params).slug);
  return post ? { title: post.title, description: post.description } : {};
}

function Contents({ sections }: { sections: Section[] }) {
  return (
    <ul className="space-y-2 text-sm">
      {sections.map((section) => (
        <li key={section.heading}>
          <a href={`#${sectionId(section.heading)}`} className="block text-muted-foreground hover:text-primary">
            {section.heading}
          </a>
        </li>
      ))}
    </ul>
  );
}

function Body({ section }: { section: Section }) {
  return (
    <section id={sectionId(section.heading)} className="mt-10 scroll-mt-20">
      <h2 className="text-2xl font-semibold leading-snug">{section.heading}</h2>
      {section.note ? (
        <p className="mt-3 rounded-2xl border-l-4 border-gold bg-gold-soft p-4 text-base leading-relaxed text-gold-ink">{section.note}</p>
      ) : null}
      {section.rows ? (
        <dl className="mt-3 divide-y overflow-hidden rounded-2xl border bg-card text-base">
          {section.rows.map(([label, value]) => (
            <div key={label} className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-3 px-4 py-3 text-[0.9375rem]">
              <dt className="text-muted-foreground">{label}</dt>
              <dd className="text-right font-semibold">{value}</dd>
            </div>
          ))}
        </dl>
      ) : null}
      {section.text?.map((line) => (
        <p key={line} className="mt-3">
          {line}
        </p>
      ))}
      {section.steps ? (
        <ol className="mt-4 space-y-4">
          {section.steps.map((step, i) => (
            <li key={step} className="flex gap-3">
              <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full bg-primary text-sm font-bold text-primary-foreground">
                {i + 1}
              </span>
              <span>{step}</span>
            </li>
          ))}
        </ol>
      ) : null}
      {section.items ? (
        <ul className="mt-3 list-disc space-y-2 pl-5 marker:text-primary">
          {section.items.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}

export default async function PostPage({ params }: PageProps<"/blog/[slug]">) {
  const post = findPost((await params).slug);
  if (!post) notFound();

  const share = `https://wa.me/?text=${encodeURIComponent(`${post.title}\n${SITE}/blog/${post.slug}`)}`;

  return (
    <BlogShell>
      <div className="mx-auto max-w-2xl lg:grid lg:max-w-none lg:grid-cols-[minmax(0,42rem)_14rem] lg:justify-center lg:gap-14">
        <article>
          <Topic>{post.topic}</Topic>
          <h1 className="mt-2 text-3xl font-semibold leading-tight sm:text-4xl">{post.title}</h1>
          <p className="mt-3 text-lg leading-relaxed text-muted-foreground">{post.description}</p>
          <div className="mt-3">
            <PostMeta post={post} />
          </div>
          <Cover kind={post.cover} preload sizes="(min-width: 700px) 672px, 100vw" className="mt-5 rounded-3xl" />

          <div className="mt-6 text-[1.0625rem] leading-[1.75]">
            <div className="rounded-2xl border bg-card p-5">
              <p className="text-xs font-bold uppercase tracking-wide text-primary">Short answer</p>
              <p className="mt-2 font-semibold">{post.answer}</p>
            </div>

            <nav aria-label="On this page" className="mt-6 border-y py-4 lg:hidden">
              <p className="mb-2 font-display font-semibold">On this page</p>
              <Contents sections={post.sections} />
            </nav>

            {post.sections.map((section) => (
              <Body key={section.heading} section={section} />
            ))}
          </div>

          <a
            href={share}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-10 inline-flex min-h-11 items-center rounded-xl border-2 border-primary px-5 font-semibold text-primary"
          >
            Share on WhatsApp
          </a>

          <aside className="mt-8 rounded-3xl bg-brand-deep p-6 text-white">
            <h2 className="text-2xl font-semibold leading-snug">Now prepare for the exam</h2>
            <p className="mt-2 leading-relaxed text-white/85">
              Practise UTME questions, read Wounds to Wings summaries and sit full mock exams on JAMB Prep. It is free to start.
            </p>
            <Link href="/" className="mt-4 inline-flex min-h-11 items-center rounded-xl bg-gold px-5 font-semibold text-gold-ink">
              Practise with JAMB Prep
            </Link>
          </aside>

          <section className="mt-8 text-sm text-muted-foreground">
            <h2 className="font-semibold text-foreground">Sources</h2>
            <ul className="mt-2 list-disc space-y-1 pl-5">
              {post.sources.map((source) => (
                <li key={source.url}>
                  <a href={source.url} target="_blank" rel="noopener noreferrer" className="underline">
                    {source.label}
                  </a>
                </li>
              ))}
            </ul>
          </section>
        </article>

        <nav aria-label="On this page" className="sticky top-20 hidden self-start lg:block">
          <p className="mb-3 font-display font-semibold">On this page</p>
          <Contents sections={post.sections} />
        </nav>
      </div>

      <section className="mx-auto mt-12 max-w-2xl border-t pt-8 lg:max-w-none">
        <h2 className="text-xl font-semibold">Read next</h2>
        <ul className="mt-4 grid gap-6 sm:grid-cols-2">
          {POSTS.filter((p) => p.slug !== post.slug).map((p) => (
            <li key={p.slug}>
              <PostCard post={p} />
            </li>
          ))}
        </ul>
      </section>
    </BlogShell>
  );
}

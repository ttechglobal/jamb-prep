import type { Metadata } from "next";
import { Check, ChevronDown } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BlogShell } from "@/components/blog/blog-shell";
import { Cover } from "@/components/blog/cover";
import { PostCard, PostMeta, Topic } from "@/components/blog/post-card";
import { Rich } from "@/components/blog/rich";
import { findPost, POSTS, sectionId, SITE, type Post, type Section } from "@/lib/blog/posts";

// Every post is built ahead, so there is no placeholder to show while moving between them.
export const instant = false;

export function generateStaticParams() {
  return POSTS.map((post) => ({ slug: post.slug }));
}

export async function generateMetadata({ params }: PageProps<"/blog/[slug]">): Promise<Metadata> {
  const post = findPost((await params).slug);
  if (!post) return {};
  const url = `${SITE}/blog/${post.slug}`;
  const image = { url: `${SITE}/blog/${post.cover}.jpg`, width: 1200, height: 630, alt: post.title };
  return {
    title: post.seoTitle,
    description: post.description,
    alternates: { canonical: url },
    openGraph: {
      type: "article",
      url,
      siteName: "JAMB Prep",
      title: post.seoTitle,
      description: post.description,
      publishedTime: post.published,
      modifiedTime: post.updated,
      images: [image],
    },
    twitter: { card: "summary_large_image", title: post.seoTitle, description: post.description, images: [image.url] },
  };
}

/** What search engines read about the post: the article, where it sits and its questions. */
function structuredData(post: Post) {
  const url = `${SITE}/blog/${post.slug}`;
  const org = { "@type": "Organization", name: "JAMB Prep", url: SITE };
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "BlogPosting",
        headline: post.title,
        description: post.description,
        image: `${SITE}/blog/${post.cover}.jpg`,
        datePublished: post.published,
        dateModified: post.updated,
        mainEntityOfPage: url,
        inLanguage: "en-NG",
        author: org,
        publisher: org,
      },
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Blog", item: `${SITE}/blog` },
          { "@type": "ListItem", position: 2, name: post.title, item: url },
        ],
      },
      {
        "@type": "FAQPage",
        mainEntity: post.faqs.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })),
      },
    ],
  };
}

function Contents({ sections }: { sections: Pick<Section, "heading">[] }) {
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
    <section id={sectionId(section.heading)} className="mt-12 scroll-mt-20">
      <h2 className="text-2xl font-semibold leading-snug sm:text-[1.75rem]">{section.heading}</h2>
      {section.text?.map((line) => (
        <p key={line} className="mt-4">
          <Rich text={line} />
        </p>
      ))}
      {section.rows ? (
        <dl className="mt-4 divide-y overflow-hidden rounded-2xl border bg-card text-[0.9375rem]">
          {section.rows.map(([label, value]) => (
            <div key={label} className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-3 px-4 py-3 even:bg-muted/50">
              <dt className="text-muted-foreground">{label}</dt>
              <dd className="text-right font-semibold">{value}</dd>
            </div>
          ))}
        </dl>
      ) : null}
      {section.checks ? (
        <ul className="mt-4 space-y-3">
          {section.checks.map((item) => (
            <li key={item} className="flex gap-3">
              <Check aria-hidden className="mt-1 size-5 shrink-0 text-primary" strokeWidth={3} />
              <span>
                <Rich text={item} />
              </span>
            </li>
          ))}
        </ul>
      ) : null}
      {section.steps ? (
        <ol className="mt-5">
          {section.steps.map((step, i) => (
            <li key={step.title} className="relative flex gap-4 pb-6 last:pb-0">
              {i < section.steps!.length - 1 ? <span aria-hidden className="absolute bottom-0 left-4 top-9 w-0.5 -translate-x-1/2 bg-border" /> : null}
              <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary text-sm font-bold text-primary-foreground">
                {i + 1}
              </span>
              <div>
                <h3 className="pt-0.5 text-lg font-semibold leading-snug">{step.title}</h3>
                <p className="mt-1">
                  <Rich text={step.text} />
                </p>
              </div>
            </li>
          ))}
        </ol>
      ) : null}
      {section.items ? (
        <ul className="mt-4 list-disc space-y-3 pl-5 marker:text-primary">
          {section.items.map((item) => (
            <li key={item}>
              <Rich text={item} />
            </li>
          ))}
        </ul>
      ) : null}
      {section.tip ? (
        <p className="mt-5 rounded-2xl border-l-4 border-gold bg-gold-soft p-4 text-base leading-relaxed text-gold-ink [&_strong]:text-gold-ink">
          <Rich text={section.tip} />
        </p>
      ) : null}
    </section>
  );
}

export default async function PostPage({ params }: PageProps<"/blog/[slug]">) {
  const post = findPost((await params).slug);
  if (!post) notFound();

  const share = `https://wa.me/?text=${encodeURIComponent(`${post.title}\n${SITE}/blog/${post.slug}`)}`;

  const contents = [...post.sections, { heading: "Common questions" }];

  return (
    <BlogShell>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData(post)).replace(/</g, "\\u003c") }} />
      <div className="mx-auto max-w-2xl lg:grid lg:max-w-none lg:grid-cols-[minmax(0,42rem)_14rem] lg:justify-center lg:gap-14">
        <article>
          <Topic>{post.topic}</Topic>
          <h1 className="mt-2 text-3xl font-semibold leading-tight sm:text-4xl">{post.title}</h1>
          <div className="mt-3">
            <PostMeta post={post} />
          </div>
          <Cover kind={post.cover} preload sizes="(min-width: 700px) 672px, 100vw" className="mt-5 rounded-3xl" />

          <div className="mt-6 text-[1.0625rem] leading-[1.75]">
            {post.intro.map((line, i) => (
              <p key={line} className={i === 0 ? "text-lg leading-relaxed" : "mt-4"}>
                <Rich text={line} />
              </p>
            ))}

            <nav aria-label="On this page" className="mt-6 border-y py-4 lg:hidden">
              <p className="mb-2 font-display font-semibold">On this page</p>
              <Contents sections={contents} />
            </nav>

            {post.sections.map((section) => (
              <Body key={section.heading} section={section} />
            ))}

            <section id="common-questions" className="mt-12 scroll-mt-20">
              <h2 className="text-2xl font-semibold leading-snug sm:text-[1.75rem]">Common questions</h2>
              <div className="mt-4 divide-y rounded-2xl border bg-card">
                {post.faqs.map((faq) => (
                  <details key={faq.q} className="group px-4">
                    <summary className="flex min-h-12 cursor-pointer list-none items-center gap-3 py-3 font-semibold leading-snug">
                      <span className="flex-1">{faq.q}</span>
                      <ChevronDown aria-hidden className="size-5 shrink-0 text-primary group-open:rotate-180" />
                    </summary>
                    <p className="pb-4 text-base leading-relaxed text-muted-foreground">{faq.a}</p>
                  </details>
                ))}
              </div>
            </section>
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
          <Contents sections={contents} />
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

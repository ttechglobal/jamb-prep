import type { Metadata } from "next";
import Link from "next/link";
import { BlogShell } from "@/components/blog/blog-shell";
import { Cover } from "@/components/blog/cover";
import { PostCard, PostMeta, Topic } from "@/components/blog/post-card";
import { POSTS } from "@/lib/blog/posts";

export const metadata: Metadata = {
  title: "Blog",
  description: "Plain answers to the questions JAMB UTME candidates ask: registration, profile codes, email and SIM changes.",
};

export default function BlogPage() {
  const [first, ...rest] = POSTS;
  return (
    <BlogShell>
      <h1 className="text-3xl font-semibold sm:text-4xl">JAMB Prep blog</h1>
      <p className="mt-1 text-muted-foreground">Plain answers for UTME candidates.</p>

      <Link href={`/blog/${first.slug}`} className="group mt-6 grid gap-4 md:grid-cols-[1.2fr_1fr] md:items-center md:gap-8">
        <Cover kind={first.cover} preload sizes="(min-width: 768px) 540px, 100vw" className="rounded-3xl" />
        <div>
          <Topic>{first.topic}</Topic>
          <h2 className="mt-2 text-2xl font-semibold leading-tight group-hover:text-primary md:text-3xl">{first.title}</h2>
          <p className="mt-2 leading-relaxed text-muted-foreground">{first.description}</p>
          <div className="mt-3">
            <PostMeta post={first} />
          </div>
        </div>
      </Link>

      <ul className="mt-8 grid gap-6 border-t pt-8 sm:grid-cols-2 lg:grid-cols-3">
        {rest.map((post) => (
          <li key={post.slug}>
            <PostCard post={post} />
          </li>
        ))}
      </ul>
    </BlogShell>
  );
}

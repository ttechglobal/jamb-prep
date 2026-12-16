import Link from "next/link";
import { Cover } from "@/components/blog/cover";
import { longDate, readMinutes, type Post } from "@/lib/blog/posts";

export function PostMeta({ post }: { post: Post }) {
  return (
    <p className="text-sm text-muted-foreground">
      Updated {longDate(post.updated)} · {readMinutes(post)} min read
    </p>
  );
}

export function Topic({ children }: { children: React.ReactNode }) {
  return <p className="text-xs font-bold uppercase tracking-wide text-primary">{children}</p>;
}

/** A row with a small cover on a phone, a card with a large cover from the sm width up. */
export function PostCard({ post }: { post: Post }) {
  return (
    <Link href={`/blog/${post.slug}`} className="group flex items-start gap-4 sm:flex-col sm:gap-3">
      <Cover kind={post.cover} sizes="(min-width: 640px) 320px, 128px" className="w-32 shrink-0 rounded-2xl sm:w-full" />
      <div>
        <Topic>{post.topic}</Topic>
        <h3 className="mt-1 text-lg font-semibold leading-snug group-hover:text-primary">{post.title}</h3>
        <p className="mt-1 text-sm text-muted-foreground">{readMinutes(post)} min read</p>
      </div>
    </Link>
  );
}

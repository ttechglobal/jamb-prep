import Image from "next/image";
import type { Post } from "@/lib/blog/posts";
import { cn } from "@/lib/utils";

/** One picture per post, in public/blog. See ../jambprep-design/blog/SPEC.md. */
export function Cover({ kind, sizes, preload, className }: { kind: Post["cover"]; sizes: string; preload?: boolean; className?: string }) {
  return (
    <Image
      src={`/blog/${kind}.webp`}
      alt=""
      width={1200}
      height={800}
      sizes={sizes}
      preload={preload}
      className={cn("block aspect-[3/2] w-full object-cover", className)}
    />
  );
}

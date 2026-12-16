import Link from "next/link";

/** Draws the **bold** and [label](url) marks used in the blog posts. */
export function Rich({ text }: { text: string }) {
  return text.split(/(\*\*[^*]+\*\*|\[[^\]]+\]\([^)]+\))/).map((part, i) => {
    if (part.startsWith("**"))
      return (
        <strong key={i} className="font-semibold text-foreground">
          {part.slice(2, -2)}
        </strong>
      );
    const link = part.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
    if (link?.[2].startsWith("/"))
      return (
        <Link key={i} href={link[2]} className="font-semibold text-primary underline underline-offset-2">
          {link[1]}
        </Link>
      );
    if (link)
      return (
        <a key={i} href={link[2]} target="_blank" rel="noopener noreferrer" className="font-semibold text-primary underline underline-offset-2">
          {link[1]}
        </a>
      );
    return part;
  });
}

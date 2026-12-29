import fs from "node:fs";
import path from "node:path";
import matter from "gray-matter";

/**
 * When a page last changed, for the sitemap's `lastmod`, by URL path.
 *
 * Only pages that state a date: blog, Learn and security entries in their
 * frontmatter, /compare in its data. The docs carry no change date, and a build
 * time or a git date would say "changed" for a page whose text did not, so they
 * have no entry rather than an invented one.
 *
 * Reads the files directly because astro.config runs before any collection.
 */
export function lastmodByPath(root: string): Map<string, string> {
  const dates = new Map<string, string>();
  const day = (d: Date | string) => new Date(d).toISOString().slice(0, 10);

  for (const section of ["blog", "learn", "security"]) {
    const dir = path.join(root, "src/content", section);
    for (const file of fs.readdirSync(dir)) {
      if (!file.endsWith(".mdx")) continue;
      const { data } = matter(fs.readFileSync(path.join(dir, file), "utf-8"));
      const date = data.updated ?? data.date;
      if (date)
        dates.set(`/${section}/${file.replace(/\.mdx$/, "")}`, day(date));
    }
  }

  const { products } = JSON.parse(
    fs.readFileSync(path.join(root, "src/data/compare.json"), "utf-8")
  ) as { products: { verifiedAt: string }[] };
  dates.set(
    "/compare",
    day(
      products
        .map((p) => p.verifiedAt)
        .sort()
        .at(-1)!
    )
  );
  return dates;
}

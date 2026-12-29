import { describe, expect, it } from "vitest";
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import fg from "fast-glob";
import matter from "gray-matter";
import remarkParse from "remark-parse";
import { unified } from "unified";
import { docsSlug } from "../lib/docs-path";

const DIST = path.join(process.cwd(), "dist");
const DOCS = path.dirname(
  createRequire(import.meta.url).resolve("@mcp-hangar/docs/package.json")
);

interface Node {
  type: string;
  value?: string;
  children?: Node[];
}

/** Every code block, as a markdown parser reads it rather than as we strip it. */
function codeBlocks(markdown: string): string[] {
  const found: string[] = [];
  const walk = (node: Node) => {
    if (node.type === "code") found.push(node.value ?? "");
    node.children?.forEach(walk);
  };
  walk(unified().use(remarkParse).parse(markdown) as Node);
  return found;
}

/** [source file, its .md copy] for every page of a section that has a copy. */
function pages(section: string): [string, string][] {
  const docs = section === "docs";
  const root = docs ? DOCS : path.join(process.cwd(), "src/content", section);
  return fg
    .sync(docs ? "**/*.md" : "*.mdx", {
      cwd: root,
      ignore: ["node_modules/**"],
    })
    .map((file): [string, string] => {
      const id = file.replace(/\.mdx?$/, "");
      const slug = docs ? docsSlug(id) : id;
      return [path.join(root, file), path.join(DIST, section, `${slug}.md`)];
    })
    .filter(([, copy]) => fs.existsSync(copy));
}

// The copies are what a reader hands to an assistant, and a block that lost a
// line there still looks complete (#472).
describe("code blocks in the .md copies", () => {
  it.each(["learn", "security", "blog", "docs"])(
    "equal the page source in every %s page",
    (section) => {
      const copies = fg.sync("**/*.md", { cwd: path.join(DIST, section) });
      const found = pages(section);
      // Every copy is compared: one without a source would pass unseen.
      expect(found.length).toBeGreaterThan(0);
      expect(found.length).toBe(copies.length);
      for (const [source, copy] of found) {
        const body = matter(fs.readFileSync(source, "utf-8")).content;
        expect(codeBlocks(fs.readFileSync(copy, "utf-8")), copy).toEqual(
          codeBlocks(body)
        );
      }
    }
  );
});

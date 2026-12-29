import { describe, expect, it } from "vitest";
import { unified } from "unified";
import remarkParse from "remark-parse";
import remarkRehype from "remark-rehype";
import rehypeSlug from "rehype-slug";
import rehypeStringify from "rehype-stringify";
import rehypeHeadingIds from "../lib/rehype-heading-ids";

const render = async (md: string) =>
  String(
    await unified()
      .use(remarkParse)
      .use(remarkRehype)
      .use(rehypeHeadingIds)
      .use(rehypeSlug)
      .use(rehypeStringify)
      .process(md)
  );

describe("rehype-heading-ids", () => {
  it("uses the id a heading states, and does not print it", async () => {
    expect(await render("### hangar_list {#hangar_list}")).toBe(
      '<h3 id="hangar_list">hangar_list</h3>'
    );
    expect(await render("## `pin` and more {#pin-more}")).toBe(
      '<h2 id="pin-more"><code>pin</code> and more</h2>'
    );
  });

  it("leaves every other heading to the slugger", async () => {
    expect(await render("## Plain heading")).toBe(
      '<h2 id="plain-heading">Plain heading</h2>'
    );
    // Not a marker: inside code, or not at the end.
    expect(await render("## Write `{#id}`")).toContain("<code>{#id}</code>");
    expect(await render("## The {#id} syntax")).toContain("The {#id} syntax");
  });
});

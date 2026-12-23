import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";

/**
 * Links as the built site serves them: every `#fragment` lands on an id, and
 * nothing that lists pages (menu, sitemap, feed) lists one the host redirects.
 */
const DIST = path.join(process.cwd(), "dist");
const SITE = "https://mcp-hangar.io";
const read = (file: string) => fs.readFileSync(path.join(DIST, file), "utf-8");
const decode = (s: string) =>
  s
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([\da-f]+);/gi, (_, n) =>
      String.fromCodePoint(parseInt(n, 16))
    )
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, "&");

/** Built pages by the URL they are served at. */
const pages = new Map(
  (fs.readdirSync(DIST, { recursive: true }) as string[])
    .filter((f) => f.endsWith(".html"))
    .map((f) => [
      `/${f.replace(/(^|\/)index\.html$/, "").replace(/\.html$/, "")}`,
      read(f).replace(/<(script|style)\b[\s\S]*?<\/\1>/g, ""),
    ])
);

const attrs = (html: string, name: string) =>
  [...html.matchAll(new RegExp(`\\s${name}="([^"]*)"`, "g"))].map((m) =>
    decode(m[1])
  );

/** A URL with no slash at the end and no `/index`: the form the host serves. */
const isCanonical = (url: string) => {
  const p = url.replace(SITE, "");
  return p === "/" || !/(\/|\/index)$/.test(p);
};

describe("links in the built site", () => {
  it("lands every fragment on an id", () => {
    const ids = new Map(
      [...pages].map(([url, html]) => [url, new Set(attrs(html, "id"))])
    );
    const broken = new Set<string>();
    let seen = 0;
    for (const [url, html] of pages) {
      for (const href of attrs(html, "href")) {
        const local = href.replace(SITE, "");
        if (!/^[/#]/.test(local) || local.startsWith("//")) continue;
        const [target, fragment] = local.split("#");
        if (!fragment) continue;
        seen += 1;
        const page = target.split("?")[0] || url;
        if (!ids.get(page)?.has(decodeURIComponent(fragment)))
          broken.add(`${url} -> ${href}`);
      }
    }
    expect(seen).toBeGreaterThan(100);
    expect([...broken]).toEqual([]);
  });

  it("prints no heading marker as text", () => {
    const printed = [...pages]
      .filter(([, html]) => /\{#[\w-]+\}<\/h[1-6]>/.test(html))
      .map(([url]) => url);
    expect(printed).toEqual([]);
  });

  it("links no page through its /index form", () => {
    const offenders = [...pages].flatMap(([url, html]) =>
      attrs(html, "href")
        .filter((h) => /^\/[^/].*\/index(#.*)?$/.test(h))
        .map((h) => `${url} -> ${h}`)
    );
    expect(offenders).toEqual([]);
  });
});

describe("the sitemap", () => {
  const entries = [
    ...read("sitemap-0.xml").matchAll(/<url>([\s\S]*?)<\/url>/g),
  ].map((m) => ({
    loc: /<loc>([^<]*)<\/loc>/.exec(m[1])![1],
    lastmod: /<lastmod>([^<]*)<\/lastmod>/.exec(m[1])?.[1],
  }));

  it("lists built pages at the URL that serves them, and not the 404", () => {
    expect(entries.length).toBeGreaterThan(100);
    for (const { loc } of entries) {
      expect(isCanonical(loc), loc).toBe(true);
      expect(pages.has(loc.replace(SITE, "")), loc).toBe(true);
    }
    expect(entries.map((e) => e.loc)).not.toContain(`${SITE}/404`);
  });

  it("dates every page that states a date", () => {
    const dated = entries.filter((e) =>
      /^\/(blog|learn|security)\/|^\/compare$/.test(e.loc.replace(SITE, ""))
    );
    expect(dated.length).toBeGreaterThan(20);
    for (const { loc, lastmod } of dated)
      expect(lastmod, loc).toMatch(/^\d{4}-\d\d-\d\d/);
  });
});

describe("the feed", () => {
  it("links built posts at the URL that serves them", () => {
    const links = [
      ...read("blog.xml").matchAll(/<(link|guid)\b[^>]*>([^<]*)</g),
    ].map((m) => m[2]);
    expect(links.length).toBeGreaterThan(10);
    for (const link of links) {
      if (link.replace(/\/$/, "") === SITE) continue;
      expect(isCanonical(link), link).toBe(true);
      expect(pages.has(link.replace(SITE, "")), link).toBe(true);
    }
  });
});

describe("words around inline tags", () => {
  // Astro drops the line break before an inline element, so a word at the end
  // of a source line runs into the next one: "verified on2026-11-12".
  it.each(["/compare", "/terms", "/privacy", "/404"])(
    "are separated on %s",
    (url) => {
      const joined = pages
        .get(url)!
        .match(/\b[a-z]+\.?<(a|time|em|strong|code)\b[^>]*>[^<]{0,30}/g);
      expect(joined ?? []).toEqual([]);
    }
  );
});

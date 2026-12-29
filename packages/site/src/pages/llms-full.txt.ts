import type { APIRoute } from "astro";
import { getCollection } from "astro:content";
import { publishedPosts } from "../lib/blog";
import { outsideCode } from "../lib/outside-code";
import { stripSvg } from "../lib/strip-svg";
import { isPublished, offSiteTarget } from "../lib/docs-publication";
import { docsPath } from "../lib/docs-path";
import {
  AUDIT_EXPORT_FACT,
  DEPLOYMENT_FACT,
  DETERMINISM_FACT,
  PLATFORM_FACT,
  VERDICT_PATH_FACT,
} from "../lib/product-facts";
import { DESCRIPTION, VERSION } from "../config";
import { COMPARE_TITLE, compareMarkdown } from "../lib/compare-markdown";

const SITE = "https://mcp-hangar.io";

interface DocEntry {
  id: string;
  data: { title: string; description?: string };
  body?: string;
}

// Resolve a repo-relative markdown link against the document that contains it.
// The dump is flat, so `../upgrade.md` and `AUTHENTICATION.md` mean nothing to
// whoever reads it — 138 of the links in this file were unresolvable before
// this existed. Everything becomes an absolute URL that can actually be
// fetched; anything already absolute is left alone.
function absolutise(body: string, docId: string): string {
  const dir = docId.includes("/") ? docId.slice(0, docId.lastIndexOf("/")) : "";
  const resolve = (target: string): string => {
    const segments = (dir ? dir.split("/") : []).concat(target.split("/"));
    const out: string[] = [];
    for (const s of segments) {
      if (s === "" || s === ".") continue;
      if (s === "..") out.pop();
      else out.push(s);
    }
    return out.join("/");
  };
  return body.replace(
    /\]\(([^)\s]+?)(#[^)\s]*)?\)/g,
    (whole, target: string, hash = "") => {
      if (/^(https?:|mailto:|#)/.test(target)) return whole;
      if (target.startsWith("/")) return `](${SITE}${target}${hash})`;
      // Extension-less relative targets are docs paths too (`reference/configuration`).
      // Anything carrying a different extension is left alone rather than guessed at.
      const looksLikeDoc =
        target.endsWith(".md") || !/\.[a-z0-9]+$/i.test(target);
      if (!looksLikeDoc) return whole;
      const id = resolve(target).replace(/\.md$/, "");
      // A page the site does not publish (lib/docs-publication) is linked
      // where it lives, as the HTML pages link it.
      if (!isPublished(id)) {
        const off = offSiteTarget(id, hash);
        return `](${off.startsWith("/") ? SITE + off : off})`;
      }
      return `](${SITE}${docsPath(id)}.md${hash})`;
    }
  );
}

// The `security` collection is MDX, so its raw body still carries the import
// lines and the component tags they refer to. Machines get the prose: drop the
// imports, drop self-closing components (they carry no prose), and unwrap the
// rest so a `<Callout>`'s contents survive. Same rule as the `.md` mirrors.
function mdxToProse(body: string): string {
  return outsideCode(body, (prose) =>
    prose
      .replace(/^(import|export)\s+.*$/gm, "")
      .replace(/<([A-Z][A-Za-z0-9]*)\b[^>]*\/>\s*/g, "")
      .replace(/<\/?([A-Z][A-Za-z0-9]*)\b[^>]*>/g, "")
      .replace(/\n{3,}/g, "\n\n")
  ).trim();
}

function cleanBody(doc: DocEntry): string {
  // Strip the leading h1 and any inline SVG — machine output is prose, no diagrams.
  const body = stripSvg((doc.body || "").replace(/^#\s+.+\n*/, "").trim());
  return absolutise(body, doc.id);
}

function renderSection(title: string, entries: DocEntry[]): string {
  if (entries.length === 0) return "";
  const pages = entries
    .map((d) => `### ${d.data.title}\n\n${cleanBody(d)}`)
    .join("\n\n---\n\n");
  return `## ${title}\n\n${pages}`;
}

// Link-only index for large, recipe-shaped sections: title + description + the
// raw .md URL, no inlined body. Keeps them discoverable without paying their
// full token cost in the dump — fetch any link for the complete text.
function renderIndex(title: string, entries: DocEntry[], note: string): string {
  if (entries.length === 0) return "";
  const lines = entries
    .map((d) => {
      const desc = d.data.description ? ` — ${d.data.description}` : "";
      return `- [${d.data.title}](${SITE}${docsPath(d.id)}.md)${desc}`;
    })
    .join("\n");
  return `## ${title}\n\n_${note}_\n\n${lines}`;
}

export const GET: APIRoute = async () => {
  const docs = (await getCollection("oss")) as unknown as DocEntry[];
  const learn = (await getCollection("learn")).filter(
    (e) => !e.data.draft
  ) as unknown as DocEntry[];
  // Site security posture pages. They join the docs' own security pages under
  // one `## Security` heading — a second heading of the same name would just be
  // a duplicate key in this file.
  const securityPages = (await getCollection("security"))
    .sort((a, b) => a.data.order - b.data.order)
    .map((s) => ({
      id: s.id,
      data: { title: s.data.title, description: s.data.description },
      body: mdxToProse(s.body ?? ""),
    })) as DocEntry[];
  const posts = (await publishedPosts()).sort(
    (a, b) => b.data.date.valueOf() - a.data.date.valueOf()
  );

  // Internal-only contributor docs — excluded from the full machine dump.
  // (development/, testing/, and adr/ are not product understanding for an
  // external LLM; they also never fall into the "Other" catch-all below.)
  const categorizedPrefixes = [
    "getting-started/",
    "guides/",
    "cookbook/",
    "reference/",
    "architecture/",
    "operations/",
    "observability/",
    "runbooks/",
    "security",
    "adr/",
    "development/",
    "integrations/",
    "testing/",
  ];

  const byPrefix = (prefix: string) =>
    docs.filter((d) => d.id.startsWith(prefix) && !d.id.endsWith("/index"));

  const sections = [
    renderSection("Getting Started", byPrefix("getting-started/")),
    renderSection("Guides", byPrefix("guides/")),
    renderIndex(
      "Cookbook",
      byPrefix("cookbook/"),
      "Recipe index — fetch any link for the full walkthrough."
    ),
    renderIndex(
      "Reference",
      byPrefix("reference/"),
      "Reference index — fetch any link for the full entry."
    ),
    renderSection("Architecture", byPrefix("architecture/")),
    renderSection("Operations & Observability", [
      ...docs.filter((d) => d.id.startsWith("operations/")),
      ...docs.filter((d) => d.id.startsWith("observability/")),
      ...docs.filter((d) => d.id.startsWith("runbooks/")),
    ]),
    renderSection("Security", [
      ...securityPages,
      ...docs.filter((d) => d.id.startsWith("security")),
    ]),
    renderSection("Integrations", byPrefix("integrations/")),
    renderSection(
      "Other",
      docs.filter(
        (d) =>
          d.id !== "index" &&
          !categorizedPrefixes.some((p) => d.id.startsWith(p))
      )
    ),
    renderSection("Learn", learn),
    // Generated from compare.json, the same data the /compare table renders.
    `## Comparison\n\n### ${COMPARE_TITLE}\n\nSource: ${SITE}/compare\n\n${compareMarkdown()}`,
  ].filter(Boolean);

  // Blog: compact index only (title + description + date + link) — no bodies.
  const blogEntries = posts
    .map((p) => {
      const date = p.data.date.toISOString().split("T")[0];
      return `- [${p.data.title}](${SITE}/blog/${p.id}.md) (${date}) — ${p.data.description}`;
    })
    .join("\n");

  const blogSection = posts.length > 0 ? `## Blog\n\n${blogEntries}` : "";

  const body = `# MCP Hangar

> ${DESCRIPTION} MCP is the Model Context Protocol. MIT-licensed, self-hosted, no SaaS tier.

## Key facts

- Language: Python (pip install mcp-hangar)
- License: MIT — self-hosted, no SaaS/managed tier
- ${VERDICT_PATH_FACT}
- ${DEPLOYMENT_FACT}
- ${DETERMINISM_FACT}
- Audit export: ${AUDIT_EXPORT_FACT}
- ${PLATFORM_FACT}
- Current release: ${VERSION} (pip install mcp-hangar==${VERSION}); release notes: https://github.com/mcp-hangar/mcp-hangar/releases
- Governed task relay (ADR-014): since 2.0.0
- GitHub: https://github.com/mcp-hangar/mcp-hangar
- Website: ${SITE}
- Index: ${SITE}/llms.txt

---

${sections.join("\n\n---\n\n")}

---

${blogSection}
`;

  return new Response(body, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "public, max-age=3600",
    },
  });
};

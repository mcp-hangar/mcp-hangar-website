import { fileURLToPath } from "node:url";
import { defineConfig } from "astro/config";
import { unified } from "@astrojs/markdown-remark";
import mdx from "@astrojs/mdx";
import sitemap from "@astrojs/sitemap";
import tailwindcss from "@tailwindcss/vite";
import ogGate from "./integrations/og-gate.mjs";
import rehypeMermaidPre from "./src/lib/rehype-mermaid-pre.ts";
import rehypeTableWrap from "./src/lib/rehype-table-wrap.ts";
import rehypeTaskListLabels from "./src/lib/rehype-task-list-labels.ts";
import { lastmodByPath } from "./src/lib/lastmod.ts";
import { codeTheme } from "./src/lib/code-theme.ts";

const SITE_URL = "https://mcp-hangar.io";
const LASTMOD = lastmodByPath(fileURLToPath(new URL(".", import.meta.url)));

export default defineConfig({
  site: SITE_URL,
  output: "static",
  integrations: [
    mdx(),
    // Strip the trailing slash the sitemap would otherwise emit. This is not
    // cosmetic: vercel.json sets `trailingSlash: false`, so every canonical
    // and og:url on the site is slash-less, and Vercel 308-redirects the
    // slashed form. Without this the sitemap advertised 136 URLs that each
    // redirected, and disagreed with the canonical tag on the page it pointed
    // at. Done in `serialize` rather than with a `trailingSlash` option --
    // this integration version rejects that key, and rejecting it makes it
    // emit no sitemap at all rather than falling back.
    sitemap({
      // The OG contact sheet is a build artefact for humans reviewing cards,
      // not content. It is noindex'd too; this keeps it out of the sitemap so
      // the two surfaces don't contradict each other.
      // /search is noindex too: a results page for an empty query is not content.
      filter: (page) =>
        !page.startsWith(SITE_URL + "/og-preview") &&
        !page.startsWith(SITE_URL + "/search"),
      serialize(item) {
        if (item.url !== SITE_URL + "/") item.url = item.url.replace(/\/$/, "");
        const lastmod = LASTMOD.get(item.url.slice(SITE_URL.length));
        if (lastmod) item.lastmod = lastmod;
        return item;
      },
    }),
    ogGate(),
  ],
  markdown: {
    shikiConfig: {
      theme: codeTheme,
    },
    // Astro 7 made Sätteri the default Markdown processor, and the top-level
    // `remarkPlugins` / `rehypePlugins` / `remarkRehype` keys became the legacy
    // shim for the remark/rehype one — deprecated, and warned about on every
    // build. Naming the processor is the same pipeline, said out loud.
    //
    // Blog and Learn (.mdx). The docs collection has its own unified pipeline
    // and wires the same plugin itself — see content/loaders/oss-docs.ts.
    processor: unified({
      rehypePlugins: [rehypeMermaidPre, rehypeTableWrap, rehypeTaskListLabels],
    }),
  },
  vite: {
    plugins: [tailwindcss()],
  },
});

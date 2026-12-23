import type { APIRoute, GetStaticPaths } from "astro";
import { getCollection } from "astro:content";
import { docsPath, docsSlug } from "../../lib/docs-path";
import { stripSvg } from "../../lib/strip-svg";

export const getStaticPaths: GetStaticPaths = async () => {
  const docs = await getCollection("oss");
  return docs.map((doc) => ({
    params: { slug: docsSlug(doc.id) },
    props: { doc },
  }));
};

export const GET: APIRoute = ({ props }) => {
  const { doc } = props as {
    doc: {
      id: string;
      data: { title: string; description?: string };
      body?: string;
    };
  };

  // Strip leading h1 (already captured in data.title) and any inline SVG.
  const rawBody = stripSvg((doc.body || "").replace(/^#\s+.+\n*/, "").trim());

  const lines: string[] = [`# ${doc.data.title}`, ""];
  if (doc.data.description) {
    lines.push(`> ${doc.data.description}`, "");
  }
  lines.push(`Source: https://mcp-hangar.io${docsPath(doc.id)}`, "", "---", "");

  return new Response(lines.join("\n") + rawBody + "\n", {
    headers: {
      "Content-Type": "text/markdown; charset=utf-8",
      "Cache-Control": "public, max-age=3600",
    },
  });
};

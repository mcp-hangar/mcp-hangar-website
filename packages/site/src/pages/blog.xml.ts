import rss from "@astrojs/rss";
import type { APIContext } from "astro";
import { publishedPosts } from "../lib/blog";

export async function GET(context: APIContext) {
  const posts = await publishedPosts();
  return rss({
    title: "MCP Hangar Blog",
    description: "Updates and technical deep-dives from the MCP Hangar team.",
    // Vercel serves pages without the slash and redirects the slashed form.
    trailingSlash: false,
    site: context.site ?? "https://mcp-hangar.io",
    items: posts
      .sort((a, b) => b.data.date.getTime() - a.data.date.getTime())
      .map((post) => ({
        title: post.data.title,
        pubDate: post.data.date,
        description: post.data.description,
        link: `/blog/${post.id}`,
      })),
  });
}

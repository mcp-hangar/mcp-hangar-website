import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import {
  LINKS,
  INSTALL_COMMAND,
  DOCS_BASE,
  BRAND,
  CATEGORY,
  DESCRIPTION,
  HEADLINE,
  HERO_SUB,
  RAISE_HAND_PATH,
} from "../config";

describe("config", () => {
  // The hero's button opens the quickstart, so a reader who ran the hero's
  // command has to arrive there with step 1 done.
  it("installs with the pinned quickstart's own first command", () => {
    const docs = createRequire(import.meta.url).resolve(
      "@mcp-hangar/docs/package.json"
    );
    const quickstart = readFileSync(
      new URL("getting-started/quickstart.md", pathToFileURL(docs)),
      "utf8"
    );
    const first = quickstart.match(/^```bash\n([\s\S]*?)^```/m)?.[1].trim();
    expect(first).toBe(INSTALL_COMMAND);
    // Without the export, the next step's `mcp-hangar` is not found.
    expect(INSTALL_COMMAND).toMatch(/install\.sh \| bash && export PATH=/);
  });

  it("exports LINKS with expected keys", () => {
    expect(LINKS.github).toContain("github.com");
    expect(LINKS.ossQuickstart).toContain(DOCS_BASE);
    expect(LINKS.ossDocs).toContain("/docs/");
    expect(LINKS.blog).toContain("/blog/");
    expect(LINKS.pypi).toContain("pypi.org");
  });

  it("links the changelog to core's releases, not the docs repo's changelog", () => {
    expect(LINKS.changelog).toBe(
      "https://github.com/mcp-hangar/mcp-hangar/releases"
    );
  });

  // Core's `init` prints https://mcp-hangar.io/running, and a released wheel
  // cannot be re-pointed, so the redirect is where the target lives. The
  // footer links the target directly; the two must not drift apart. The
  // redirect is temporary, so it can move without browsers caching it.
  it("redirects the short URL init prints to the footer's raise-a-hand link", () => {
    const vercel = JSON.parse(
      readFileSync(new URL("../../../../vercel.json", import.meta.url), "utf8")
    ) as {
      redirects: { source: string; destination: string; permanent: boolean }[];
    };
    const rule = vercel.redirects.find((r) => r.source === RAISE_HAND_PATH);
    expect(rule?.destination).toBe(LINKS.raiseHand);
    expect(rule?.permanent).toBe(false);
    expect(LINKS.raiseHand).toMatch(
      /^https:\/\/github\.com\/mcp-hangar\/mcp-hangar\/discussions\/\d+$/
    );
  });

  it("LINKS are all strings", () => {
    for (const [, value] of Object.entries(LINKS)) {
      expect(typeof value).toBe("string");
    }
  });

  // The maintainer's tagline decision (core #1783, reworded in website #450
  // on 2026-12-23 to what a pin and the network layer do), verbatim. A rewording
  // is a positioning change and should fail here first.
  it("states the one self-description the maintainer chose", () => {
    expect(DESCRIPTION).toBe(
      "MCP Hangar is the MCP gateway that refuses pinned tools when they change, holds the calls you choose for approval, and controls server egress on Kubernetes. Runs on a laptop, a VM, or Kubernetes."
    );
    // A tool added by hand is not pinned until someone pins it, and the
    // network layer exists only on Kubernetes.
    for (const text of [DESCRIPTION, HERO_SUB, HEADLINE])
      expect(text).not.toMatch(/pins every tool|enforces egress policy/i);
    expect(HEADLINE).toBe("An MCP tool can change after you approve it.");
    expect(HERO_SUB).toBe(
      "MCP Hangar runs on your laptop, between Claude Code or Cursor and your MCP servers. Setup pins the tools you have today. If a pinned tool changes, Hangar refuses the call."
    );
    expect(BRAND).toBe("MCP Hangar");
    expect(CATEGORY).toBe("MCP gateway with tool pinning and approvals");
    expect(CATEGORY).not.toMatch(/kubernetes|control plane/i);
  });

  // The root package.json cannot import config.ts, so this keeps it honest.
  it("describes the site in the root package.json with the same words", () => {
    const pkg = JSON.parse(
      readFileSync(new URL("../../../../package.json", import.meta.url), "utf8")
    );
    expect(pkg.description).toContain(
      "the MCP gateway that refuses pinned tools when they change, holds the calls you choose for approval, and controls server egress on Kubernetes"
    );
    expect(pkg.description).not.toMatch(/control plane/i);
  });
});

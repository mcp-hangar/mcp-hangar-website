import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import {
  LINKS,
  INSTALL_COMMAND,
  DOCS_BASE,
  BRAND,
  CATEGORY,
  DESCRIPTION,
  HERO_SUB,
  RAISE_HAND_PATH,
} from "../config";

describe("config", () => {
  it("exports INSTALL_COMMAND containing pip", () => {
    expect(INSTALL_COMMAND).toContain("pip");
    expect(INSTALL_COMMAND).toContain("mcp-hangar");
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
  // redirect is temporary: it moves when the pinned discussion exists.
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
      /^https:\/\/github\.com\/mcp-hangar\/mcp-hangar\/discussions(\/\d+)?$/
    );
  });

  it("LINKS are all strings", () => {
    for (const [, value] of Object.entries(LINKS)) {
      expect(typeof value).toBe("string");
    }
  });

  // The maintainer's self-description, verbatim: core #1783, reworded from "the MCP gateway" to
  // "a policy enforcement plane for MCP" with /compare (website #402). A rewording is a positioning
  // change and should fail here first.
  it("states the one self-description the maintainer chose", () => {
    expect(HERO_SUB).toBe(
      "Hangar is a policy enforcement plane for MCP: it pins every tool, holds risky calls for approval, and enforces egress policy. Runs on a laptop, a VM, or Kubernetes."
    );
    expect(DESCRIPTION).toBe(HERO_SUB.replace(/^Hangar/, BRAND));
    expect(BRAND).toBe("MCP Hangar");
    expect(CATEGORY).not.toMatch(/kubernetes|control plane|gateway/i);
  });

  // The root package.json cannot import config.ts, so this keeps it honest.
  it("describes the site in the root package.json with the same words", () => {
    const pkg = JSON.parse(
      readFileSync(new URL("../../../../package.json", import.meta.url), "utf8")
    );
    expect(pkg.description).toContain(
      "a policy enforcement plane for MCP: it pins every tool, holds risky calls for approval, and enforces egress policy"
    );
    expect(pkg.description).not.toMatch(/control plane/i);
  });
});

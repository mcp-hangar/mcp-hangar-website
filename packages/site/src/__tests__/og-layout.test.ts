import { describe, it, expect } from "vitest";
import { h, layoutCard, renderCard } from "../og/render";
import {
  blogCard,
  compareCard,
  docsCard,
  homeCard,
  learnCard,
  securityCard,
} from "../og/templates";
import { CARD } from "../og/tokens";

// Satori clips whatever runs past the card and says nothing, so a PNG of the
// right size can still have lost its footer. These read the boxes it laid out.

const MARGIN = 72;

// Longer than the last title tier, so it is drawn at the longest a title gets.
const LONG =
  "Configuring the enforcement plane for multi-tenant clusters where each namespace carries its own egress policy and approvals";

const CARDS: [name: string, tree: unknown, footer: string][] = [
  ["home", homeCard(), "deny"],
  [
    "blog",
    blogCard({ title: LONG, date: "2026-12-29", advisory: true }),
    "mcp-hangar.io",
  ],
  [
    "security",
    securityCard({ title: LONG, note: "CVE ledger" }),
    "mcp-hangar.io",
  ],
  ["learn", learnCard({ title: LONG }), "mcp-hangar.io"],
  ["docs", docsCard({ title: LONG, subpath: "guides" }), "mcp-hangar.io"],
  ["docs, short title", docsCard({ title: "CLI" }), "mcp-hangar.io"],
  [
    "compare",
    compareCard({ title: LONG, note: "7 projects" }),
    "mcp-hangar.io",
  ],
];

describe("OG card layout", () => {
  it.each(CARDS)("%s keeps every box inside the margin", async (_, tree) => {
    const { boxes } = await layoutCard(tree);
    const isRoot = (b: (typeof boxes)[number]) => b.left === 0 && b.top === 0;

    expect(boxes.filter(isRoot)).toEqual([
      expect.objectContaining({ right: CARD.width, bottom: CARD.height }),
    ]);
    const outside = boxes.filter(
      (b) =>
        !isRoot(b) &&
        (b.left < MARGIN ||
          b.top < MARGIN ||
          b.right > CARD.width - MARGIN ||
          b.bottom > CARD.height - MARGIN)
    );
    expect(outside).toEqual([]);
  });

  it.each(CARDS)(
    "%s draws its footer below the title",
    async (_, tree, text) => {
      const { boxes } = await layoutCard(tree);
      // Wordmark, section line, title, then the footer: in the order drawn.
      const texts = boxes.filter((b) => b.text);
      const footer = texts.find((b) => b.text === text)!;
      expect(footer.top).toBeGreaterThan(texts[2].bottom);
    }
  );

  it("refuses to render a card whose content is cut off", async () => {
    const tall = h("div", { display: "flex", width: 10, height: 700 });
    await expect(renderCard(tall)).rejects.toThrow(/runs past the 1200x630/);
  });
});

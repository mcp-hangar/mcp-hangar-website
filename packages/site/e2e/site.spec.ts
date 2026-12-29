import { expect, test } from "@playwright/test";

test("landing, documentation and blog load without browser errors", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  for (const route of ["/", "/docs/getting-started/quickstart", "/blog"]) {
    const response = await page.goto(route);
    expect(response?.status()).toBe(200);
    await expect(page.locator("h1")).toBeVisible();
  }
  expect(errors).toEqual([]);
});

test("every install command copies the complete code", async ({
  page,
  context,
}) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto("/");
  const buttons = page.getByRole("button", {
    name: "Copy curl -sSL https://mcp-hangar.io/install.sh",
  });
  await expect(buttons).toHaveCount(1);
  for (const button of await buttons.all()) {
    await page.evaluate(() => navigator.clipboard.writeText(""));
    const code = await button.locator(".start-copy-text").innerText();
    await button.click();
    await expect
      .poll(() => page.evaluate(() => navigator.clipboard.readText()))
      .toBe(code);
  }
});

test("mobile navigation and documentation drawer open and close", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  const toggle = page.locator("#nav-mobile-toggle");
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  await expect(page.locator("#nav-mobile-menu")).toBeVisible();
  await toggle.click();
  await expect(page.locator("#nav-mobile-menu")).toBeHidden();

  await page.goto("/docs/getting-started/quickstart");
  await page
    .getByRole("button", { name: "Toggle documentation navigation" })
    .click();
  await expect(page.locator("#docs-mobile-sidebar")).toBeVisible();
  await expect(page.locator("body")).toHaveCSS("overflow", "hidden");
  await page
    .locator("#docs-mobile-backdrop")
    .click({ position: { x: 380, y: 100 } });
  await expect(page.locator("#docs-mobile-sidebar")).toBeHidden();
  await expect(page.locator("body")).not.toHaveCSS("overflow", "hidden");
});

// A phone-width page must not scroll sideways. This regressed invisibly: a
// snippet inside a card made the card as wide as its longest line of YAML,
// because a grid item defaults to `min-width: auto` and will not shrink below
// its content -- so the card's own `overflow-x-auto` never got a chance, and
// the whole homepage was 154px wider than a 390px viewport. Nothing in the
// desktop layout showed it.
//
// Every page in the sitemap, not a sample: the second time this broke it was
// 85 pages at once -- markdown tables and long inline code in the docs, blog
// and security content, none of which a five-page sample happened to hold.
test("no page scrolls sideways at phone width", async ({ page }) => {
  test.setTimeout(180_000);
  await page.setViewportSize({ width: 390, height: 800 });
  const sitemap = await (await page.request.get("/sitemap-0.xml")).text();
  const routes = [
    ...sitemap.matchAll(/<loc>https:\/\/mcp-hangar\.io([^<]*)<\/loc>/g),
  ].map((m) => m[1] || "/");
  expect(routes.length).toBeGreaterThan(100);
  const offenders: string[] = [];
  for (const route of routes) {
    // A 404 page is narrow too; make sure the page measured is the real one.
    const response = await page.goto(route);
    expect(response?.ok(), route).toBe(true);
    const overflow = await page.evaluate(
      () =>
        document.documentElement.scrollWidth -
        document.documentElement.clientWidth
    );
    if (overflow > 0) offenders.push(`${route} is ${overflow}px too wide`);
  }
  expect(offenders).toEqual([]);
});

// Search is Pagefind's static index plus its default UI script, on one page.
// Nothing else on the site is hydrated, so this is the one place a script has
// to work for a feature to exist at all.
test("search finds content pages and links them without a trailing slash", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));

  // The docs sidebar's box is a plain GET form to /search.
  await page.goto("/docs/getting-started/quickstart");
  await page.locator("#docs-search").fill("approval");
  await page.locator("#docs-search").press("Enter");
  await expect(page).toHaveURL(/\/search\?q=approval$/);

  const results = page.locator(".pagefind-ui__result-link");
  await expect(results.first()).toBeVisible();
  const hrefs = await results.evaluateAll((links) =>
    links.map((a) => a.getAttribute("href") ?? "")
  );
  expect(hrefs.length).toBeGreaterThan(0);
  for (const href of hrefs) {
    expect(href).toMatch(/^\/(docs|learn|blog|security)\//);
    expect(href).not.toMatch(/\/(#|$)/);
  }
  expect(errors).toEqual([]);

  // /search is out of the sitemap, so the sitewide width check misses it.
  await page.setViewportSize({ width: 390, height: 844 });
  const overflow = await page.evaluate(
    () =>
      document.documentElement.scrollWidth -
      document.documentElement.clientWidth
  );
  expect(overflow).toBe(0);
});

test("the nav marks the section the reader is in", async ({ page }) => {
  await page.goto("/learn/the-request-path");
  const nav = page.getByRole("navigation", { name: "Main navigation" });
  await expect(nav.getByRole("link", { name: "Learn" })).toHaveAttribute(
    "aria-current",
    "page"
  );
  await expect(nav.getByRole("link", { name: "Docs" })).not.toHaveAttribute(
    "aria-current",
    "page"
  );
});

// /compare is read by people on phones and by things that never run JS. The
// table scrolls inside its own region with the row labels pinned, and every
// value and note is in the markup before any script runs.
test("the comparison table scrolls on a phone with its row labels pinned", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/compare");
  const region = page.getByRole("region", { name: /Fifteen rows/ });
  const label = page.getByRole("rowheader", {
    name: "Tool contract integrity",
  });
  const before = await label.boundingBox();
  await region.evaluate((el) => el.scrollBy({ left: 400 }));
  await expect
    .poll(() => region.evaluate((el) => el.scrollLeft))
    .toBeGreaterThan(0);
  const after = await label.boundingBox();
  expect(after?.x).toBe(before?.x);
});

test.describe("the comparison page with JavaScript off", () => {
  test.use({ javaScriptEnabled: false });
  test("still carries every value and note", async ({ page }) => {
    await page.goto("/compare");
    const cells = page.locator("table.compare td");
    await expect(cells).toHaveCount(120);
    await page
      .locator("table.compare details")
      .first()
      .locator("summary")
      .click();
    await expect(
      page.locator("table.compare details[open] p").first()
    ).toBeVisible();
  });
});

// website#450: from the hero to a working example without scrolling, on a small
// laptop and a small phone. The command has to be whole, not cut with an ellipsis.
for (const [width, height] of [
  [1366, 768],
  [375, 667],
]) {
  test(`the hero's path to an example fits on the first screen at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    await page.goto("/");
    const path = page.locator("[data-hero-path]");
    for (const target of [
      path.getByRole("button"),
      path.getByRole("link", { name: "Open the quickstart" }),
      path.getByRole("link", { name: "Or try it without an MCP client" }),
    ])
      await expect(target).toBeInViewport({ ratio: 1 });
    const cut = await path
      .locator(".start-copy-text")
      .evaluate((el) => el.scrollWidth > el.clientWidth + 1);
    expect(cut).toBe(false);
  });
}

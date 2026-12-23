import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

/** What a keyboard, a screen reader or a thumb needs from every page. */

const PAGES = [
  "/",
  "/compare",
  "/learn",
  "/search",
  "/security/owasp-mcp-top-10",
  "/security/cve-ledger",
];

test("every page has one h1, one main and a skip link to it", async ({
  page,
}) => {
  test.setTimeout(120_000);
  const sitemap = await (await page.request.get("/sitemap-0.xml")).text();
  const routes = [
    ...sitemap.matchAll(/<loc>https:\/\/mcp-hangar\.io([^<]*)<\/loc>/g),
  ].map((m) => m[1] || "/");
  expect(routes.length).toBeGreaterThan(100);
  await page.goto("/");
  // Parsed, not opened: the markup is static, and this is 170 pages.
  const offenders = await page.evaluate(
    async (urls) => {
      const found: string[] = [];
      for (const url of urls) {
        const html = await (await fetch(url)).text();
        const doc = new DOMParser().parseFromString(html, "text/html");
        const h1 = doc.querySelectorAll("h1").length;
        const main = doc.querySelectorAll("main").length;
        const ids = doc.querySelectorAll("#main").length;
        const skip = doc.querySelector("body > a:first-of-type");
        if (
          h1 !== 1 ||
          main !== 1 ||
          ids !== 1 ||
          doc.querySelector("main")?.id !== "main" ||
          skip?.getAttribute("href") !== "#main"
        )
          found.push(`${url}: ${h1} h1, ${main} main, ${ids} #main`);
      }
      return found;
    },
    [...routes, "/search"]
  );
  expect(offenders).toEqual([]);
});

test("the skip link is the first stop and moves past the navigation", async ({
  page,
}) => {
  await page.goto("/learn");
  await page.keyboard.press("Tab");
  const skip = page.getByRole("link", { name: "Skip to content" });
  await expect(skip).toBeFocused();
  await expect(skip).toBeInViewport();
  await page.keyboard.press("Enter");
  await page.keyboard.press("Tab");
  expect(
    await page.evaluate(() => !!document.activeElement?.closest("main"))
  ).toBe(true);
});

test("the mobile menu opens and closes with the keyboard", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  const toggle = page.locator("#nav-mobile-toggle");
  const menu = page.locator("#nav-mobile-menu");
  await toggle.focus();
  await page.keyboard.press("Enter");
  await expect(menu).toBeVisible();
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  await page.keyboard.press("Tab");
  await expect(menu.getByRole("link", { name: "Docs" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(menu).toBeHidden();
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await expect(toggle).toBeFocused();
});

test("the search field is named by a label the reader can see", async ({
  page,
}) => {
  await page.goto("/search");
  await expect(
    page.getByText("Search the site", { exact: true })
  ).toBeVisible();
  const field = page.getByLabel("Search the site");
  await field.fill("approval");
  await expect(page.locator(".pagefind-ui__result").first()).toBeVisible();
  await expect(page.getByLabel("Search the site")).toHaveValue("approval");
});

for (const width of [1366, 390]) {
  test(`axe finds nothing at ${width}px, target size and best practices included`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 844 });
    const failures: string[] = [];
    for (const route of PAGES) {
      await page.goto(route);
      const { violations } = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag22aa", "best-practice"])
        .analyze();
      for (const v of violations)
        failures.push(
          `${route} ${v.id}: ${v.nodes.length} (${v.nodes[0].target.join(" ")})`
        );
    }
    expect(failures).toEqual([]);
  });
}

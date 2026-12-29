import { expect, test } from "@playwright/test";

test("an unknown URL answers 404 with the navigation and a way to search", async ({
  page,
}) => {
  const response = await page.goto("/docs/no-such-page");
  expect(response?.status()).toBe(404);
  await expect(
    page.getByRole("navigation", { name: "Main navigation" })
  ).toBeVisible();
  await page.getByRole("link", { name: "Search the site" }).click();
  await expect(page).toHaveURL(/\/search$/);
});

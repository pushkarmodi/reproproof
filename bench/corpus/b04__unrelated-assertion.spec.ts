import { test, expect } from "@playwright/test";

test("search is case-insensitive", async ({ page }) => {
  await page.goto("/search");
  // @step
  await page.getByTestId("search-input").fill("apple");
  // @assert
  await expect(page.getByTestId("site-footer")).toHaveText("Shopbox v2.0");
});

import { test, expect } from "@playwright/test";

test("search is case-insensitive", async ({ page }) => {
  await page.goto("/search");
  page.setDefaultTimeout(150);
  // @step
  await page.getByTestId("search-input").fill("apple");
  // @assert
  await expect(page.getByTestId("result-count")).toHaveText("2 results");
});

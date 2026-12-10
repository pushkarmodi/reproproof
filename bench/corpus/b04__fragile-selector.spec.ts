import { test, expect } from "@playwright/test";

test("search is case-insensitive", async ({ page }) => {
  await page.goto("/search");
  // @step
  await page.locator("#btn-primary-7f3a").click();
  // @assert
  await expect(page.getByTestId("result-count")).toHaveText("2 results");
});

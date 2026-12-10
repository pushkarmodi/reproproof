import { test, expect } from "@playwright/test";

test("Next goes to page 2", async ({ page }) => {
  await page.goto("/list");
  // @step
  await page.locator("#btn-primary-7f3a").click();
  // @assert
  await expect(page.getByTestId("page-indicator")).toHaveText("Page 2 of 3");
});

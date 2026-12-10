import { test, expect } from "@playwright/test";

test("sorting by price puts the cheapest first", async ({ page }) => {
  await page.goto("/table");
  // @step
  await page.locator("#btn-primary-7f3a").click();
  // @assert
  await expect(page.getByTestId("first-row")).toContainText("Pen");
});

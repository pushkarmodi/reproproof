import { test, expect } from "@playwright/test";

test("order date shows the right month", async ({ page }) => {
  await page.goto("/orders");
  // @step
  await page.locator("#btn-primary-7f3a").click();
  // @assert
  await expect(page.getByTestId("order-date")).toHaveText("11 Dec 2026");
});

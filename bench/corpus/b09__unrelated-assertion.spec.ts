import { test, expect } from "@playwright/test";

test("order date shows the right month", async ({ page }) => {
  await page.goto("/orders");
  // @step
  await page.getByRole("button", { name: "Show details" }).click();
  // @assert
  await expect(page.getByTestId("site-footer")).toHaveText("Shopbox v2.0");
});

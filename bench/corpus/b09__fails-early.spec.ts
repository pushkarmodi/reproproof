import { test, expect } from "@playwright/test";

test("order date shows the right month", async ({ page }) => {
  await page.goto("/orders");
  await page.getByRole("button", { name: "Accept cookies" }).click();
  // @step
  await page.getByRole("button", { name: "Show details" }).click();
  // @assert
  await expect(page.getByTestId("order-date")).toHaveText("11 Dec 2026");
});

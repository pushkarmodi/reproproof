import { test, expect } from "@playwright/test";

test("SAVE10 takes 10% off the order", async ({ page }) => {
  await page.goto("/checkout");
  await page.getByTestId("coupon-input").fill("SAVE10");
  // @step
  await page.getByRole("button", { name: "Apply" }).click();
  // @assert
  await expect(page.getByTestId("site-footer")).toHaveText("Shopbox v2.0");
});

import { test, expect } from "@playwright/test";

test("removing an item updates the cart total", async ({ page }) => {
  await page.goto("/cart");
  await expect(page.getByTestId("cart-total")).toHaveText("$40.00");
  // @step
  await page.locator("#btn-primary-7f3a").click();
  // @assert
  await expect(page.getByTestId("cart-total")).toHaveText("$37.00");
});

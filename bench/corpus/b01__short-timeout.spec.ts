import { test, expect } from "@playwright/test";

test("removing an item updates the cart total", async ({ page }) => {
  await page.goto("/cart");
  page.setDefaultTimeout(150);
  await expect(page.getByTestId("cart-total")).toHaveText("$40.00");
  // @step
  await page.getByRole("button", { name: "Remove Pen" }).click();
  // @assert
  await expect(page.getByTestId("cart-total")).toHaveText("$37.00");
});

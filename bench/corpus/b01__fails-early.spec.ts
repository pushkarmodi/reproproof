import { test, expect } from "@playwright/test";

test("removing an item updates the cart total", async ({ page }) => {
  await page.goto("/cart");
  await expect(page.getByTestId("cart-total")).toHaveText("$40.00");
  await page.getByRole("button", { name: "Accept cookies" }).click();
  // @step
  await page.getByRole("button", { name: "Remove Pen" }).click();
  // @assert
  await expect(page.getByTestId("cart-total")).toHaveText("$37.00");
});

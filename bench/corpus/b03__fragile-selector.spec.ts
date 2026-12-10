import { test, expect } from "@playwright/test";

test("plus button adds one each time", async ({ page }) => {
  await page.goto("/product");
  await page.getByRole("button", { name: "Increase quantity" }).click();
  // @step
  await page.locator("#btn-primary-7f3a").click();
  // @assert
  await expect(page.getByTestId("qty")).toHaveText("3");
});

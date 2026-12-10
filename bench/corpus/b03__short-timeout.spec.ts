import { test, expect } from "@playwright/test";

test("plus button adds one each time", async ({ page }) => {
  await page.goto("/product");
  page.setDefaultTimeout(150);
  await page.getByRole("button", { name: "Increase quantity" }).click();
  // @step
  await page.getByRole("button", { name: "Increase quantity" }).click();
  // @assert
  await expect(page.getByTestId("qty")).toHaveText("3");
});

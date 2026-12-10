import { test, expect } from "@playwright/test";

test("plus button adds one each time", async ({ page }) => {
  await page.goto("/product");
  await page.getByRole("button", { name: "Increase quantity" }).click();
  await page.getByRole("button", { name: "Accept cookies" }).click();
  // @step
  await page.getByRole("button", { name: "Increase quantity" }).click();
  // @assert
  await expect(page.getByTestId("qty")).toHaveText("3");
});

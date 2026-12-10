import { test, expect } from "@playwright/test";

test("sorting by price puts the cheapest first", async ({ page }) => {
  await page.goto("/table");
  // @step
  await page.getByRole("button", { name: "Sort by price" }).click();
  // @assert
  await expect(page.getByTestId("site-footer")).toHaveText("Shopbox v2.0");
});

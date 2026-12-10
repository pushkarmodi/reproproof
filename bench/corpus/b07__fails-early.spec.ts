import { test, expect } from "@playwright/test";

test("sorting by price puts the cheapest first", async ({ page }) => {
  await page.goto("/table");
  await page.getByRole("button", { name: "Accept cookies" }).click();
  // @step
  await page.getByRole("button", { name: "Sort by price" }).click();
  // @assert
  await expect(page.getByTestId("first-row")).toContainText("Pen");
});

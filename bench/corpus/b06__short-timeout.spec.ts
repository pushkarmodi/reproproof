import { test, expect } from "@playwright/test";

test("Next goes to page 2", async ({ page }) => {
  await page.goto("/list");
  page.setDefaultTimeout(150);
  // @step
  await page.getByRole("button", { name: "Next" }).click();
  // @assert
  await expect(page.getByTestId("page-indicator")).toHaveText("Page 2 of 3");
});

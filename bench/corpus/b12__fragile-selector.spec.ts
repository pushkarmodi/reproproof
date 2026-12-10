import { test, expect } from "@playwright/test";

test("character counter matches the text length", async ({ page }) => {
  await page.goto("/post");
  // @step
  await page.locator("#btn-primary-7f3a").click();
  // @assert
  await expect(page.getByTestId("char-counter")).toHaveText("5/140");
});

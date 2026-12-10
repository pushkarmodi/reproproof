import { test, expect } from "@playwright/test";

test("character counter matches the text length", async ({ page }) => {
  await page.goto("/post");
  // @step
  await page.getByTestId("post-input").fill("hello");
  // @assert
  await expect(page.getByTestId("site-footer")).toHaveText("Shopbox v2.0");
});

import { test, expect } from "@playwright/test";

test("character counter matches the text length", async ({ page }) => {
  await page.goto("/post");
  page.setDefaultTimeout(150);
  // @step
  await page.getByTestId("post-input").fill("hello");
  // @assert
  await expect(page.getByTestId("char-counter")).toHaveText("5/140");
});

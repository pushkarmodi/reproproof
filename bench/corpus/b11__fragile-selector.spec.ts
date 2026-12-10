import { test, expect } from "@playwright/test";

test("a name with an apostrophe can be saved", async ({ page }) => {
  await page.goto("/profile");
  await page.getByTestId("name-input").fill("O'Brien");
  // @step
  await page.locator("#btn-primary-7f3a").click();
  // @assert
  await expect(page.getByTestId("save-status")).toHaveText("Saved");
});

import { test, expect } from "@playwright/test";

test("a name with an apostrophe can be saved", async ({ page }) => {
  await page.goto("/profile");
  await page.getByTestId("name-input").fill("O'Brien");
  await page.getByRole("button", { name: "Accept cookies" }).click();
  // @step
  await page.getByRole("button", { name: "Save profile" }).click();
  // @assert
  await expect(page.getByTestId("save-status")).toHaveText("Saved");
});

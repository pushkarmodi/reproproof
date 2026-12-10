import { test, expect } from "@playwright/test";

test("dark mode survives a reload", async ({ page }) => {
  await page.goto("/settings");
  await page.getByTestId("dark-toggle").check();
  await page.getByRole("button", { name: "Accept cookies" }).click();
  // @step
  await page.getByRole("button", { name: "Save settings" }).click();
  await expect(page.getByTestId("settings-status")).toHaveText("Saved");
  await page.reload();
  // @assert
  await expect(page.getByTestId("dark-toggle")).toBeChecked();
});

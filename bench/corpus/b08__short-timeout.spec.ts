import { test, expect } from "@playwright/test";

test("dark mode survives a reload", async ({ page }) => {
  await page.goto("/settings");
  page.setDefaultTimeout(150);
  await page.getByTestId("dark-toggle").check();
  // @step
  await page.getByRole("button", { name: "Save settings" }).click();
  await expect(page.getByTestId("settings-status")).toHaveText("Saved");
  await page.reload();
  // @assert
  await expect(page.getByTestId("dark-toggle")).toBeChecked();
});

import { test, expect } from "@playwright/test";

test("a valid .io address is accepted", async ({ page }) => {
  await page.goto("/signup");
  await page.getByTestId("email-input").fill("sam@example.io");
  // @step
  await page.locator("#btn-primary-7f3a").click();
  // @assert
  await expect(page.getByTestId("email-error")).toHaveCount(0);
});

import { test, expect } from "@playwright/test";

test("a valid .io address is accepted", async ({ page }) => {
  await page.goto("/signup");
  await page.getByTestId("email-input").fill("sam@example.io");
  await page.getByRole("button", { name: "Accept cookies" }).click();
  // @step
  await page.getByRole("button", { name: "Sign up" }).click();
  // @assert
  await expect(page.getByTestId("email-error")).toHaveCount(0);
});

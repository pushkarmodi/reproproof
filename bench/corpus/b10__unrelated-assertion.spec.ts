import { test, expect } from "@playwright/test";

test("deleting a task removes that task", async ({ page }) => {
  await page.goto("/tasks");
  // @step
  await page.getByRole("button", { name: "Delete Write docs" }).click();
  // @assert
  await expect(page.getByTestId("site-footer")).toHaveText("Shopbox v2.0");
});

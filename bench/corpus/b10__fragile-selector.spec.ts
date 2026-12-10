import { test, expect } from "@playwright/test";

test("deleting a task removes that task", async ({ page }) => {
  await page.goto("/tasks");
  // @step
  await page.locator("#btn-primary-7f3a").click();
  // @assert
  await expect(page.getByTestId("task-row-write-docs")).toHaveCount(0);
});

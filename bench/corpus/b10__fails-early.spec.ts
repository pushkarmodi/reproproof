import { test, expect } from "@playwright/test";

test("deleting a task removes that task", async ({ page }) => {
  await page.goto("/tasks");
  await page.getByRole("button", { name: "Accept cookies" }).click();
  // @step
  await page.getByRole("button", { name: "Delete Write docs" }).click();
  // @assert
  await expect(page.getByTestId("task-row-write-docs")).toHaveCount(0);
});

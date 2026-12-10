import { defineConfig } from "@playwright/test";
import { readFileSync } from "node:fs";

const cfg = JSON.parse(readFileSync(new URL("./reproproof.config.json", import.meta.url), "utf8"));
export default defineConfig({
  testDir: process.env.RP_TEST_DIR ?? "./bench",
  testMatch: "**/*.spec.ts",
  retries: 0,
  workers: 1,
  fullyParallel: false,
  timeout: cfg.timeouts.testMs,
  expect: { timeout: cfg.timeouts.expectMs },
  use: { baseURL: process.env.BASE_URL, actionTimeout: cfg.timeouts.actionMs, navigationTimeout: cfg.timeouts.actionMs, headless: true },
});

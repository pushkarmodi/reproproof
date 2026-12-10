import { spawn } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { parseReport } from "./parse";
import { judge } from "./judge";
import type { RunOutcome, Symptom, VerifyResult } from "./types";

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");

export function runPlaywrightOnce(testFile: string, baseUrl: string): Promise<RunOutcome> {
  const abs = path.resolve(testFile);
  const dir = mkdtempSync(path.join(tmpdir(), "rp-"));
  const out = path.join(dir, "report.json");
  const started = Date.now();
  return new Promise((resolve) => {
    const child = spawn(
      path.join(root, "node_modules/.bin/playwright"),
      ["test", "--config", path.join(root, "playwright.config.ts"), "--reporter=json", "--output", path.join(dir, "out"), `${abs.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`],
      { cwd: root, env: { ...process.env, BASE_URL: baseUrl, RP_TEST_DIR: path.dirname(abs), PLAYWRIGHT_JSON_OUTPUT_NAME: out, FORCE_COLOR: "0", NO_COLOR: "1" }, stdio: "ignore" },
    );
    child.on("close", () => {
      let json = "";
      try { json = readFileSync(out, "utf8"); } catch {}
      rmSync(dir, { recursive: true, force: true });
      resolve(parseReport(json, Date.now() - started));
    });
  });
}

export interface VerifyOptions {
  testFile: string;
  symptom: Symptom;
  buggyUrl: string;
  fixedUrl?: string;
  runs: { buggy: number; fixed: number };
}

export async function verifyTest(o: VerifyOptions): Promise<VerifyResult> {
  const buggy: RunOutcome[] = [];
  for (let i = 0; i < o.runs.buggy; i++) buggy.push(await runPlaywrightOnce(o.testFile, o.buggyUrl));
  const early = judge(buggy, null, o.symptom);
  if (early.verdict !== "UNCONFIRMED" || !o.fixedUrl) return early;
  const fixed: RunOutcome[] = [];
  for (let i = 0; i < o.runs.fixed; i++) fixed.push(await runPlaywrightOnce(o.testFile, o.fixedUrl));
  return judge(buggy, fixed, o.symptom);
}

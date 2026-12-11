import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { createClientFromEnv, generateTest, MissingKeyError, PlaywrightTools, resolveModel } from "./generator";
import { generateVerified } from "./loop";
import { startServer } from "./servers";
import { chromium } from "@playwright/test";
import { loadSymptoms, config } from "./suite";

if (existsSync(".env")) process.loadEnvFile(".env");

const { values: v } = parseArgs({
  options: { bug: { type: "string" }, count: { type: "string" }, "no-verify": { type: "boolean" } },
});

let client;
try { client = createClientFromEnv(); } catch (e) {
  if (e instanceof MissingKeyError) { console.error(`error: ${e.message}`); process.exit(2); }
  throw e;
}
const symptoms = loadSymptoms();
const bugs = v.bug ? [v.bug] : Object.keys(symptoms).sort();
const count = Number(v.count ?? config.generationsPerBug);
const model = await resolveModel(client);
console.log(`model: ${model}  step budget: ${config.stepBudget}  tests per bug: ${count}`);

const ALL = Object.keys(symptoms).join(",");
const buggy = await startServer({ cmd: `BUGS=${ALL} npx tsx sandbox/server.ts`, port: config.ports.buggy });
const fixed = await startServer({ cmd: `BUGS= npx tsx sandbox/server.ts`, port: config.ports.fixed });
mkdirSync("bench/generated", { recursive: true });
const logPath = "bench/generated/log.json";
const log: unknown[] = existsSync(logPath) ? JSON.parse(readFileSync(logPath, "utf8")) : [];
try {
  for (const bug of bugs) for (let k = 1; k <= count; k++) {
    const file = v["no-verify"] ? `bench/generated/${bug}__${k}.spec.ts` : `bench/accepted/${bug}__${k}.spec.ts`;
    const sym = symptoms[bug];
    if (v["no-verify"]) {
      const browser = await chromium.launch();
      const page = await (await browser.newContext({ baseURL: buggy.url })).newPage();
      const g = await generateTest({ client, model, issue: sym.issue, tools: new PlaywrightTools(page), stepBudget: config.stepBudget });
      await browser.close();
      if (g.code) writeFileSync(file, g.code);
      log.push({ file, bug, steps: g.steps, inputTokens: g.inputTokens, outputTokens: g.outputTokens, model, reason: g.reason });
    } else {
      const r = await generateVerified({ client, model, issue: sym.issue, symptom: sym, buggyUrl: buggy.url, fixedUrl: fixed.url, stepBudget: config.stepBudget, maxAttempts: 3, runs: config.runs, outFile: file });
      log.push({ file, bug, accepted: r.accepted, attempts: r.attempts.map((a) => ({ steps: a.gen.steps, inputTokens: a.gen.inputTokens, outputTokens: a.gen.outputTokens, verdict: a.verify?.verdict ?? a.gen.reason })) });
    }
    writeFileSync(logPath, JSON.stringify(log, null, 2) + "\n");
    console.log(`${file} done`);
  }
} finally { buggy.stop(); fixed.stop(); }
process.exit(0);

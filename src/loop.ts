import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { chromium } from "@playwright/test";
import { generateTest, PlaywrightTools, type GenerateResult, type LlmClient } from "./generator";
import { verifyTest } from "./verify";
import type { Symptom, VerifyResult } from "./types";

export interface LoopOptions {
  client: LlmClient; model: string; issue: string; symptom: Symptom;
  buggyUrl: string; fixedUrl?: string; stepBudget: number; maxAttempts: number;
  runs: { buggy: number; fixed: number }; outFile: string;
  makeTools?: (buggyUrl: string) => Promise<{ tools: import("./generator").BrowserTools; close(): Promise<void> }>;
  verify?: typeof verifyTest;
}

export interface Attempt { gen: GenerateResult; verify?: VerifyResult }

async function playwrightTools(url: string) {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ baseURL: url });
  return { tools: new PlaywrightTools(await ctx.newPage()), close: () => browser.close() };
}

/** Generate, then verify (red x3, right reason, green x3 on fix); on rejection feed the verdict back and retry. */
export async function generateVerified(o: LoopOptions): Promise<{ accepted: boolean; attempts: Attempt[] }> {
  const attempts: Attempt[] = [];
  const verify = o.verify ?? verifyTest;
  let feedback: string | undefined;
  for (let n = 0; n < o.maxAttempts; n++) {
    const session = await (o.makeTools ?? playwrightTools)(o.buggyUrl);
    let gen: GenerateResult;
    try {
      gen = await generateTest({ client: o.client, model: o.model, issue: o.issue, tools: session.tools, stepBudget: o.stepBudget, feedback });
    } finally { await session.close(); }
    if (!gen.code) { attempts.push({ gen }); feedback = `no test was submitted (${gen.reason})`; continue; }
    mkdirSync(path.dirname(o.outFile), { recursive: true });
    writeFileSync(o.outFile, gen.code);
    const v = await verify({ testFile: o.outFile, symptom: o.symptom, buggyUrl: o.buggyUrl, fixedUrl: o.fixedUrl, runs: o.runs });
    attempts.push({ gen, verify: v });
    if (v.verdict === "VERIFIED") return { accepted: true, attempts };
    feedback = `${v.verdict}: ${v.reason}. First failing run: ${v.buggyRuns[0]?.message?.slice(0, 300) ?? "n/a"}`;
  }
  return { accepted: false, attempts };
}

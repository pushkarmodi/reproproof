import { readFileSync, readdirSync } from "node:fs";
import { startServer } from "./servers";
import { verifyTest } from "./verify";
import type { Symptom, VerifyResult } from "./types";

export const config = JSON.parse(readFileSync(new URL("../reproproof.config.json", import.meta.url), "utf8"));

export const loadSymptoms = (): Record<string, Symptom & { issue: string; route: string }> =>
  Object.fromEntries(
    readdirSync("bench/oracles").filter((f) => f.endsWith(".json")).map((f) => {
      const o = JSON.parse(readFileSync(`bench/oracles/${f}`, "utf8"));
      return [o.id, o];
    }),
  );

export interface SuiteItem { file: string; bug: string }
export interface SuiteResult extends VerifyResult {
  file: string;
  bug: string;
  baselineReproduced: boolean;
}

const ALL_BUGS = Array.from({ length: 12 }, (_, i) => `b${String(i + 1).padStart(2, "0")}`).join(",");

export async function verifySuite(items: SuiteItem[], log: (s: string) => void = console.log): Promise<SuiteResult[]> {
  const symptoms = loadSymptoms();
  const buggy = await startServer({ cmd: `BUGS=${ALL_BUGS} npx tsx sandbox/server.ts`, port: config.ports.buggy });
  const fixed = await startServer({ cmd: `BUGS= npx tsx sandbox/server.ts`, port: config.ports.fixed });
  const out: SuiteResult[] = new Array(items.length);
  let next = 0, done = 0;
  const worker = async () => {
    while (next < items.length) {
      const i = next++;
      const it = items[i];
      const r = await verifyTest({ testFile: it.file, symptom: symptoms[it.bug], buggyUrl: buggy.url, fixedUrl: fixed.url, runs: config.runs });
      out[i] = { ...r, ...it, baselineReproduced: r.buggyRuns[0].status === "failed" };
      log(`[${++done}/${items.length}] ${it.file} -> ${r.verdict}`);
    }
  };
  try { await Promise.all(Array.from({ length: config.concurrency }, worker)); }
  finally { buggy.stop(); fixed.stop(); }
  return out;
}

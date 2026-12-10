import { readFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { startServer } from "./servers";
import { verifyTest } from "./verify";

const cfg = JSON.parse(readFileSync(new URL("../reproproof.config.json", import.meta.url), "utf8"));
const { values: v } = parseArgs({
  options: {
    test: { type: "string" }, symptom: { type: "string" },
    "buggy-cmd": { type: "string" }, "fixed-cmd": { type: "string" }, json: { type: "boolean" },
  },
});
if (!v.test || !v.symptom || !v["buggy-cmd"]) {
  console.error('usage: verify --test <file> --symptom <symptom.json> --buggy-cmd "<cmd using {port}>" [--fixed-cmd "<cmd>"] [--json]');
  process.exit(2);
}
const symptom = JSON.parse(readFileSync(v.symptom, "utf8"));
const buggy = await startServer({ cmd: v["buggy-cmd"], port: cfg.ports.buggy });
const fixed = v["fixed-cmd"] ? await startServer({ cmd: v["fixed-cmd"], port: cfg.ports.fixed }) : undefined;
try {
  const r = await verifyTest({ testFile: v.test, symptom, buggyUrl: buggy.url, fixedUrl: fixed?.url, runs: cfg.runs });
  if (v.json) console.log(JSON.stringify(r, null, 2));
  else {
    console.log(`${r.verdict}: ${r.reason}`);
    for (const [n, runs] of [["bug", r.buggyRuns], ["fix", r.fixedRuns]] as const)
      runs.forEach((x, i) => console.log(`  ${n} #${i + 1}: ${x.status}${x.kind ? ` ${x.kind}` : ""}${x.locator ? ` ${x.locator}` : ""}${x.received ? ` received=${x.received}` : ""}`));
  }
} finally { buggy.stop(); fixed?.stop(); }
process.exit(0);

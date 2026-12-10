import { readFileSync, writeFileSync } from "node:fs";
import { verifySuite } from "../src/suite";

const corpus = JSON.parse(readFileSync("bench/corpus.json", "utf8")) as { file: string; bug: string; label: string; variant: string }[];
const results = await verifySuite(corpus);
const merged = results.map((r, i) => ({ ...corpus[i], ...r }));
writeFileSync("bench/results-corpus.json", JSON.stringify(merged, null, 2) + "\n");
const tally: Record<string, number> = {};
for (const r of merged) tally[`${r.label}:${r.verdict}`] = (tally[`${r.label}:${r.verdict}`] ?? 0) + 1;
console.log(tally);
process.exit(0);

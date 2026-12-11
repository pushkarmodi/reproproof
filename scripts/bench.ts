import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { loadSymptoms, verifySuite, type SuiteResult } from "../src/suite";

const symptoms = loadSymptoms();

// Ground truth is deliberately separate from src/judge.ts: it only looks at raw
// pass/fail counts and at whether the oracle element or wrong value appears in the failing error text.
function groundTruth(r: Pick<SuiteResult, "bug" | "buggyRuns" | "fixedRuns">): boolean {
  const o = symptoms[r.bug];
  const redOnBug = r.buggyRuns.length > 0 && r.buggyRuns.every((x) => x.status === "failed");
  const greenOnFix = r.fixedRuns.length > 0 && r.fixedRuns.every((x) => x.status === "passed");
  const targetsOracle = r.buggyRuns.every((x) => (x.message ?? "").includes(o.element.testid));
  return redOnBug && greenOnFix && targetsOracle;
}

interface Row { file: string; bug: string; truth: boolean; baseline: boolean; reproproof: boolean; verdict: string }
function score(rows: Row[]) {
  const rule = (k: "baseline" | "reproproof") => ({
    accepted: rows.filter((r) => r[k]).length,
    trueAccepts: rows.filter((r) => r[k] && r.truth).length,
    falseAccepts: rows.filter((r) => r[k] && !r.truth).length,
    falseRejects: rows.filter((r) => !r[k] && r.truth).length,
  });
  const baseline = rule("baseline"), reproproof = rule("reproproof");
  const falseAcceptedByBaseline = rows.filter((r) => r.baseline && !r.truth);
  return {
    total: rows.length,
    trueRepros: rows.filter((r) => r.truth).length,
    baseline, reproproof,
    headline: {
      baselineMarkedReproduced: baseline.accepted,
      ofThoseWrongReason: falseAcceptedByBaseline.length,
      reproproofRejectedOfThose: falseAcceptedByBaseline.filter((r) => !r.reproproof).length,
      reproproofKeptTrueRepros: rows.filter((r) => r.truth && r.reproproof).length,
      trueRepros: rows.filter((r) => r.truth).length,
    },
  };
}

const table = (name: string, s: ReturnType<typeof score>) => {
  console.log(`\n${name} (n=${s.total}, true repros=${s.trueRepros})`);
  console.log("rule        | accepted | true accepts | false accepts | false rejects");
  for (const [k, v] of [["single-run", s.baseline], ["ReproProof", s.reproproof]] as const)
    console.log(`${k.padEnd(11)} | ${String(v.accepted).padStart(8)} | ${String(v.trueAccepts).padStart(12)} | ${String(v.falseAccepts).padStart(13)} | ${String(v.falseRejects).padStart(13)}`);
};

const corpusRes = JSON.parse(readFileSync("bench/results-corpus.json", "utf8")) as (SuiteResult & { label: string; variant: string })[];
const corpusRows: Row[] = corpusRes.map((r) => ({
  file: r.file, bug: r.bug, truth: r.label === "correct", baseline: r.baselineReproduced, reproproof: r.verdict === "VERIFIED", verdict: r.verdict,
}));
const agree = corpusRes.filter((r) => groundTruth(r) === (r.label === "correct")).length;
const byVariant: Record<string, Record<string, number>> = {};
for (const r of corpusRes) { (byVariant[r.variant] ??= {})[r.verdict] = (byVariant[r.variant][r.verdict] ?? 0) + 1; }
const corpus = { ...score(corpusRows), groundTruthAgreesWithLabels: `${agree}/${corpusRes.length}`, verdictsByVariant: byVariant };

let generated: Record<string, unknown>;
const genFiles = existsSync("bench/generated") ? readdirSync("bench/generated").filter((f) => f.endsWith(".spec.ts")) : [];
if (genFiles.length === 0) {
  generated = { status: "pending", reason: "bench/generated is empty: the generator is implemented but has not been run against the live API" };
} else {
  const items = genFiles.map((f) => ({ file: `bench/generated/${f}`, bug: f.split("__")[0] }));
  const res = await verifySuite(items);
  const rows: Row[] = res.map((r) => ({ file: r.file, bug: r.bug, truth: groundTruth(r), baseline: r.baselineReproduced, reproproof: r.verdict === "VERIFIED", verdict: r.verdict }));
  generated = { status: "measured", ...score(rows), tests: res.map((r, i) => ({ file: r.file, verdict: r.verdict, reason: r.reason, truth: rows[i].truth, baseline: rows[i].baseline })) };
}

writeFileSync("bench/results.json", JSON.stringify({
  note: "baseline = the documented single-run rule (red on first run = Reproduced), re-implemented here; it is not Vera's product.",
  corpus, generated,
}, null, 2) + "\n");
table("Labelled corpus", corpus);
console.log(`ground-truth rule agrees with corpus labels on ${corpus.groundTruthAgreesWithLabels}`);
if ((generated as { status: string }).status === "pending") console.log(`\nGenerated tests: PENDING - ${(generated as { reason: string }).reason}`);
else table("Generated tests", generated as unknown as ReturnType<typeof score>);
process.exit(0);

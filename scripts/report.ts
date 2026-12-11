import { mkdirSync, readFileSync, writeFileSync } from "node:fs";

const results = JSON.parse(readFileSync("bench/results.json", "utf8"));
const rows = JSON.parse(readFileSync("bench/results-corpus.json", "utf8"));
const c = results.corpus, g = results.generated;
const esc = (s: unknown) => String(s ?? "").replace(/[&<>]/g, (m) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[m]!);
const pct = (a: number, b: number) => (b ? `${((100 * a) / b).toFixed(1)}%` : "n/a");

const color: Record<string, string> = { VERIFIED: "#15803d", WRONG_REASON: "#b45309", FLAKY: "#7c3aed", NOT_RED_ON_BUG: "#6b7280", NOT_GREEN_ON_FIX: "#b91c1c", UNCONFIRMED: "#0369a1" };
const runCell = (runs: any[]) => runs.map((r) => (r.status === "passed" ? "green" : `red${r.kind ? `(${r.kind})` : ""}`)).join(", ") || "not run";

const tr = rows.map((r: any) => `<tr>
<td>${esc(r.file.split("/").pop())}</td><td>${esc(r.variant)}</td><td>${r.label}</td>
<td>${r.baselineReproduced ? "Reproduced" : "Not reproduced"}</td>
<td><b style="color:${color[r.verdict]}">${r.verdict}</b></td>
<td>${esc(r.reason)}<details><summary>evidence</summary><pre>bug runs: ${esc(runCell(r.buggyRuns))}
fix runs: ${esc(runCell(r.fixedRuns))}
${esc(r.buggyRuns[0]?.locator ?? "")}
expected: ${esc(r.buggyRuns[0]?.expected ?? "")}
received: ${esc(r.buggyRuns[0]?.received ?? "")}
${esc(r.buggyRuns[0]?.kind === "assertion" ? "" : r.buggyRuns[0]?.message ?? "")}</pre></details></td></tr>`).join("\n");

const sumTable = (s: any) => `<table><tr><th>rule</th><th>accepted</th><th>true accepts</th><th>false accepts</th><th>false rejects</th></tr>
<tr><td>single-run (documented rule, re-implemented)</td><td>${s.baseline.accepted}</td><td>${s.baseline.trueAccepts}</td><td>${s.baseline.falseAccepts}</td><td>${s.baseline.falseRejects}</td></tr>
<tr><td>ReproProof</td><td>${s.reproproof.accepted}</td><td>${s.reproproof.trueAccepts}</td><td>${s.reproproof.falseAccepts}</td><td>${s.reproproof.falseRejects}</td></tr></table>`;

mkdirSync("report", { recursive: true });
writeFileSync("report/index.html", `<!doctype html><meta charset="utf-8"><title>ReproProof report</title>
<style>body{font-family:system-ui;max-width:1100px;margin:24px auto;padding:0 16px}table{border-collapse:collapse;width:100%;margin:12px 0}
td,th{border:1px solid #ddd;padding:6px 8px;font-size:13px;vertical-align:top;text-align:left}pre{white-space:pre-wrap;background:#f5f5f5;padding:8px}</style>
<h1>ReproProof report</h1><p>${esc(results.note)}</p>
<h2>Labelled corpus (n=${c.total}, ${c.trueRepros} correct repro tests)</h2>${sumTable(c)}
<h2>AI-generated tests</h2>${g.status === "pending" ? `<p><b>PENDING.</b> ${esc(g.reason)}</p>` : sumTable(g)}
<h2>Every corpus test</h2>
<table><tr><th>test</th><th>variant</th><th>label</th><th>single-run rule</th><th>ReproProof</th><th>why</th></tr>${tr}</table>`);

const h = c.headline;
writeFileSync("README.md", `# ReproProof

Verifies that an AI-generated (or human-written) Playwright bug-reproduction test fails **for the reported reason**, fails **stably**, and **passes once the bug is fixed**. Tools such as Vera document a single-run rule: red means "Reproduced", green means "Not reproduced". ReproProof checks the three things that rule skips.

Verdicts: \`VERIFIED\`, \`WRONG_REASON\`, \`FLAKY\`, \`NOT_RED_ON_BUG\`, \`NOT_GREEN_ON_FIX\`, \`UNCONFIRMED\` (no fixed version available).

## Results (generated from \`bench/results.json\`)

The baseline is **the documented single-run rule, re-implemented by us**. It is not Vera's product and was never run against it.

### Labelled corpus (${c.total} tests: ${c.trueRepros} correct, ${c.total - c.trueRepros} deliberately broken)

| rule | accepted | true accepts | false accepts | false rejects |
|---|---|---|---|---|
| single-run | ${c.baseline.accepted} | ${c.baseline.trueAccepts} | ${c.baseline.falseAccepts} | ${c.baseline.falseRejects} |
| ReproProof | ${c.reproproof.accepted} | ${c.reproproof.trueAccepts} | ${c.reproproof.falseAccepts} | ${c.reproproof.falseRejects} |

On the ${c.total} corpus tests, the single-run rule marked ${h.baselineMarkedReproduced} as Reproduced. ${h.ofThoseWrongReason} of those (${pct(h.ofThoseWrongReason, h.baselineMarkedReproduced)}) failed for the wrong reason. ReproProof rejected ${h.reproproofRejectedOfThose} of those ${h.ofThoseWrongReason}, and kept ${h.reproproofKeptTrueRepros} of ${h.trueRepros} true reproductions.

Caveat: the 48 broken tests are built by deterministic mutations that are all red on the buggy app, so the single-run rule accepting all of them is true by construction. The corpus shows that the verifier separates the cases; it is not an estimate of how often real tools write wrong-reason tests.

### AI-generated tests

${g.status === "pending" ? `**Pending.** ${g.reason}. No generated-test number is reported because none was measured. To fill it in, set \`ANTHROPIC_API_KEY\`, implement/run M4 and then \`npm run bench\`.` : `See \`bench/results.json\` (\`generated\`).`}

## Quick start

\`\`\`
npm install && npx playwright install chromium
\`\`\`

The verifier, the corpus and the corpus benchmark need **no API key**.

### Bring your own Anthropic key

The Claude test-generation stage (M4) uses your own key. It is read only from the \`ANTHROPIC_API_KEY\` environment variable:

\`\`\`
export ANTHROPIC_API_KEY=sk-ant-...   # your key from console.anthropic.com
export CLAUDE_MODEL=<model id>        # optional; default is the newest Sonnet from GET /v1/models
\`\`\`

\`.env.example\` lists the variables. \`.env\` is git-ignored. Do not commit a key.

**Status of the Claude stage: not implemented and unmeasured.** In this release no code calls the Anthropic API yet, so setting the key changes nothing today. \`bench/generated/\` is empty and no AI-generated-test result is reported. Once the generator exists, \`npm run bench\` will score tests in \`bench/generated/\` automatically.

## Usage

\`\`\`
npm install && npx playwright install chromium
npm run sandbox                      # app with 12 seeded bugs on :4100
npm run verify-bugs                  # every bug visible when on, gone when off
npm test                             # verifier unit tests
npm run verify -- --test bench/tests/b01.spec.ts --symptom bench/oracles/b01.json \\
  --buggy-cmd "BUGS=b01 PORT={port} npx tsx sandbox/server.ts" \\
  --fixed-cmd "BUGS= PORT={port} npx tsx sandbox/server.ts"
npm run corpus && npm run bench && npm run report
\`\`\`

Settings (runs, ports, timeouts, step budget, model) are in \`reproproof.config.json\`.

## How the verifier decides

3 runs on the buggy build; all must be red, the failure must be an \`expect\` assertion (not a timeout, missing locator or navigation error), its locator must be the symptom element and its expected or received value must match the symptom, and no earlier error may be recorded. Then 3 runs on the fixed build, all green. Matching is deterministic string comparison.

## Limitations

- Symptom matching needs the failing assertion's locator to be \`getByTestId\` of the symptom element, so it fits apps with test ids; other locator styles need extra matching rules.
- The sandbox is 12 small bugs in one synthetic app with 4 hostile behaviours. Results do not transfer to real apps without more evaluation.
- "Earlier step passed" is checked through the error count: a test that continues after a failed soft assertion is rejected; hard failures stop the test, so they are the only recorded error.
- The corpus reflects our mutations, not real-world tool output (see caveat above).
- Generation (M4) is not implemented in this run: no \`ANTHROPIC_API_KEY\` was available.
`);
console.log("wrote report/index.html and README.md");

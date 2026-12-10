import type { RunEvidence, RunOutcome, Symptom, VerifyResult } from "./types";

const norm = (s?: string) => (s ?? "").replace(/\s+/g, " ").trim().toLowerCase();

export function matchesSymptom(o: RunOutcome, sym: Symptom): boolean {
  if (o.kind !== "assertion") return false;
  const loc = norm(o.locator);
  const t = sym.element.testid.toLowerCase();
  const locatorHit = loc.includes(`getbytestid('${t}')`) || loc.includes(`getbytestid("${t}")`) || loc.includes(`[data-testid="${t}"]`);
  if (!locatorHit) return false;
  const exp = norm(o.expected), rec = norm(o.received);
  if (sym.right === "(absent)") return exp === "0" || rec.includes(norm(sym.wrong));
  return exp.includes(norm(sym.right)) || rec.includes(norm(sym.wrong));
}

const describe = (o: RunOutcome) =>
  o.status === "passed" ? "passed" : `${o.kind}${o.locator ? ` on ${o.locator}` : ""}`;

export function judge(buggy: RunOutcome[], fixed: RunOutcome[] | null, sym: Symptom): VerifyResult {
  const b: RunEvidence[] = buggy.map((o) => ({ ...o, matchesSymptom: o.status === "failed" ? matchesSymptom(o, sym) : undefined }));
  const f: RunEvidence[] = (fixed ?? []).map((o) => ({ ...o }));
  const res = (verdict: VerifyResult["verdict"], reason: string): VerifyResult => ({ verdict, reason, buggyRuns: b, fixedRuns: f });

  const reds = b.filter((o) => o.status === "failed");
  if (reds.length === 0) return res("NOT_RED_ON_BUG", `test passed on all ${b.length} buggy runs, so it does not detect the bug`);
  if (reds.length < b.length) return res("FLAKY", `${reds.length}/${b.length} buggy runs were red`);
  const hits = b.filter((o) => o.matchesSymptom).length;
  if (hits === 0) return res("WRONG_REASON", `red ${b.length}/${b.length} but not for the reported symptom: ${describe(b[0])}`);
  if (hits < b.length) return res("FLAKY", `red ${b.length}/${b.length} but only ${hits} failures match the symptom; reasons differ across runs`);
  const multi = b.filter((o) => o.errorCount > 1).length;
  if (multi) return res("WRONG_REASON", "an earlier step failed before the failing assertion (multiple errors recorded)");
  if (!fixed) return res("UNCONFIRMED", "red for the right reason 3/3, but no fixed version was available");
  const fixRed = f.filter((o) => o.status === "failed").length;
  if (fixRed === f.length) return res("NOT_GREEN_ON_FIX", `still red on the fixed version (${describe(f[0])})`);
  if (fixRed > 0) return res("FLAKY", `${fixRed}/${f.length} fixed runs were red`);
  return res("VERIFIED", `red ${b.length}/${b.length} on the bug at the symptom element, green ${f.length}/${f.length} on the fix`);
}

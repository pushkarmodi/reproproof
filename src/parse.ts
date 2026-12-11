import type { FailureKind, RunOutcome } from "./types";

const ANSI = /\u001b\[[0-9;]*m/g;
export const stripAnsi = (s: string) => s.replace(ANSI, "");

interface PwError { message?: string; location?: { line?: number } }
interface PwResult { status?: string; duration?: number; errors?: PwError[]; error?: PwError }
interface PwSuite { specs?: { tests: { results: PwResult[] }[] }[]; suites?: PwSuite[] }
interface PwReport { suites?: PwSuite[]; errors?: PwError[] }

function firstResult(report: PwReport): PwResult | null {
  const walk = (s: PwSuite): PwResult | null => {
    for (const sp of s.specs ?? []) for (const t of sp.tests) if (t.results.length) return t.results[t.results.length - 1];
    for (const c of s.suites ?? []) { const r = walk(c); if (r) return r; }
    return null;
  };
  for (const s of report.suites ?? []) { const r = walk(s); if (r) return r; }
  return null;
}

export function classify(message: string): FailureKind {
  const m = stripAnsi(message).split(/\n\s*Call log:/)[0];
  if (/^(Error: )?expect\(/.test(m)) {
    if (/Received:\s*<element\(s\) not found>/.test(m)) return "locator_not_found";
    return "assertion";
  }
  if (/page\.goto|net::ERR|Navigation|navigat/i.test(m)) return "navigation";
  if (/Timeout \d+ms exceeded|Test timeout of/.test(m)) return "timeout";
  return "other";
}

const field = (m: string, name: string) => {
  const mm = new RegExp(`^${name}:\\s*(.*)$`, "m").exec(m);
  return mm ? mm[1].trim().replace(/^"(.*)"$/, "$1") : undefined;
};

export function parseReport(json: string, fallbackDurationMs = 0): RunOutcome {
  let report: PwReport;
  try { report = JSON.parse(json); } catch {
    return { status: "failed", durationMs: fallbackDurationMs, errorCount: 1, kind: "other", message: "no parsable reporter output" };
  }
  const r = firstResult(report);
  if (!r) {
    const msg = stripAnsi(report.errors?.[0]?.message ?? "no test result");
    return { status: "failed", durationMs: fallbackDurationMs, errorCount: 1, kind: "other", message: msg.slice(0, 400) };
  }
  const durationMs = r.duration ?? fallbackDurationMs;
  if (r.status === "passed") return { status: "passed", durationMs, errorCount: 0 };
  const errs = r.errors?.length ? r.errors : r.error ? [r.error] : [];
  const first = errs[0];
  const message = stripAnsi(first?.message ?? "test failed without an error message");
  const kind = classify(message);
  return {
    status: "failed", durationMs, errorCount: errs.length, kind,
    message: message.split("\n\nCall log:")[0].slice(0, 600),
    locator: field(message, "Locator"),
    expected: field(message, "Expected(?: substring| string| pattern)?"),
    received: field(message, "Received(?: string)?"),
    line: first?.location?.line,
  };
}

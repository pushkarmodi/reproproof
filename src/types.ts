export type Verdict = "VERIFIED" | "WRONG_REASON" | "FLAKY" | "NOT_RED_ON_BUG" | "NOT_GREEN_ON_FIX" | "UNCONFIRMED";

export interface Symptom {
  id: string;
  element: { testid: string };
  wrong: string;
  right: string;
}

export type FailureKind = "assertion" | "locator_not_found" | "timeout" | "navigation" | "other";

export interface RunOutcome {
  status: "passed" | "failed";
  durationMs: number;
  errorCount: number;
  kind?: FailureKind;
  message?: string;
  locator?: string;
  expected?: string;
  received?: string;
  line?: number;
}

export interface RunEvidence extends RunOutcome {
  matchesSymptom?: boolean;
}

export interface VerifyResult {
  verdict: Verdict;
  reason: string;
  buggyRuns: RunEvidence[];
  fixedRuns: RunEvidence[];
}

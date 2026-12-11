import { describe, expect, it } from "vitest";
import { parseReport } from "../src/parse";
import { judge } from "../src/judge";
import type { Symptom } from "../src/types";

const sym: Symptom = { id: "b01", element: { testid: "cart-total" }, wrong: "$40.00", right: "$37.00" };

const report = (status: "passed" | "failed", message?: string) =>
  JSON.stringify({
    suites: [{ specs: [{ tests: [{ results: [{ status, duration: 1200, errors: message ? [{ message, location: { line: 9 } }] : [] }] }] }] }],
  });

const PASS = parseReport(report("passed"));
const RIGHT_REASON = parseReport(report("failed",
  "Error: expect(locator).toHaveText(expected) failed\n\nLocator:  getByTestId('cart-total')\nExpected: \"$37.00\"\nReceived: \"$40.00\"\nTimeout:  8000ms\n\nCall log:\n  - waiting"));
const OTHER_ELEMENT = parseReport(report("failed",
  "Error: expect(locator).toHaveText(expected) failed\n\nLocator:  getByTestId('site-footer')\nExpected: \"Version 2.0\"\nReceived: \"Shopbox v1.4\"\nTimeout:  8000ms"));
const CLICK_TIMEOUT = parseReport(report("failed",
  "Error: locator.click: Timeout 150ms exceeded.\nCall log:\n  - waiting for getByRole('button', { name: 'Remove Pen' })"));
const NOT_FOUND = parseReport(report("failed",
  "Error: expect(locator).toHaveText(expected) failed\n\nLocator:  getByTestId('cart-total')\nExpected: \"$37.00\"\nReceived: <element(s) not found>\nTimeout:  8000ms"));
const NAV = parseReport(report("failed", "Error: page.goto: net::ERR_CONNECTION_REFUSED at http://localhost:1/cart"));
const x3 = <T,>(o: T) => [o, o, o];

describe("parseReport", () => {
  it("classifies failures", () => {
    expect(RIGHT_REASON.kind).toBe("assertion");
    expect(RIGHT_REASON.locator).toBe("getByTestId('cart-total')");
    expect(RIGHT_REASON.received).toBe("$40.00");
    expect(CLICK_TIMEOUT.kind).toBe("timeout");
    expect(NOT_FOUND.kind).toBe("locator_not_found");
    expect(NAV.kind).toBe("navigation");
    const withLog = parseReport(report("failed", "Error: locator.click: Timeout 150ms exceeded.\nCall log:\n  - waiting for scheduled navigations to finish"));
    expect(withLog.kind).toBe("timeout");
  });
  it("handles unparsable output", () => {
    expect(parseReport("").status).toBe("failed");
  });
});

describe("judge verdicts", () => {
  it("VERIFIED", () => expect(judge(x3(RIGHT_REASON), x3(PASS), sym).verdict).toBe("VERIFIED"));
  it("UNCONFIRMED without a fixed version", () => expect(judge(x3(RIGHT_REASON), null, sym).verdict).toBe("UNCONFIRMED"));
  it("NOT_RED_ON_BUG", () => expect(judge(x3(PASS), null, sym).verdict).toBe("NOT_RED_ON_BUG"));
  it("NOT_GREEN_ON_FIX", () => expect(judge(x3(RIGHT_REASON), x3(RIGHT_REASON), sym).verdict).toBe("NOT_GREEN_ON_FIX"));
  it("FLAKY when bug runs differ", () => expect(judge([RIGHT_REASON, PASS, RIGHT_REASON], null, sym).verdict).toBe("FLAKY"));
  it("FLAKY when fixed runs differ", () => expect(judge(x3(RIGHT_REASON), [PASS, RIGHT_REASON, PASS], sym).verdict).toBe("FLAKY"));
  it("FLAKY when failure reasons differ", () => expect(judge([RIGHT_REASON, CLICK_TIMEOUT, RIGHT_REASON], null, sym).verdict).toBe("FLAKY"));
  it("WRONG_REASON: unrelated assertion", () => expect(judge(x3(OTHER_ELEMENT), x3(PASS), sym).verdict).toBe("WRONG_REASON"));
  it("WRONG_REASON: action timeout", () => expect(judge(x3(CLICK_TIMEOUT), x3(PASS), sym).verdict).toBe("WRONG_REASON"));
  it("WRONG_REASON: locator not found", () => expect(judge(x3(NOT_FOUND), x3(PASS), sym).verdict).toBe("WRONG_REASON"));
  it("WRONG_REASON: navigation error", () => expect(judge(x3(NAV), x3(PASS), sym).verdict).toBe("WRONG_REASON"));
  it("WRONG_REASON: matching assertion but an earlier error was recorded", () => {
    const multi = { ...RIGHT_REASON, errorCount: 2 };
    expect(judge(x3(multi), x3(PASS), sym).verdict).toBe("WRONG_REASON");
  });
  it("matches by expected value when received differs", () => {
    const other = parseReport(report("failed",
      "Error: expect(locator).toHaveText(expected) failed\n\nLocator:  getByTestId('cart-total')\nExpected: \"$37.00\"\nReceived: \"$99.99\"\nTimeout:  8000ms"));
    expect(judge(x3(other), x3(PASS), sym).verdict).toBe("VERIFIED");
  });
});

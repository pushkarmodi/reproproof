import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { createClientFromEnv, generateTest, MissingKeyError, resolveModel, type BrowserTools, type CreateParams, type LlmClient } from "../src/generator";
import { generateVerified } from "../src/loop";
import type { VerifyResult } from "../src/types";
import session from "./fixtures/llm/cart-session.json";

function scripted(turns: unknown[]): LlmClient & { calls: CreateParams[] } {
  const calls: CreateParams[] = [];
  let i = 0;
  return {
    calls,
    messages: {
      async create(p) {
        calls.push(JSON.parse(JSON.stringify(p)));
        if (i >= turns.length) throw new Error("fixture exhausted");
        return turns[i++] as never;
      },
    },
  };
}

function fakeTools(over: Partial<BrowserTools> = {}): BrowserTools & { log: string[] } {
  const log: string[] = [];
  return {
    log,
    goto: async (p) => (log.push(`goto ${p}`), `opened ${p}`),
    click: async (t) => (log.push(`click ${t}`), `clicked ${t}`),
    fill: async (t, v) => (log.push(`fill ${t}=${v}`), "filled"),
    snapshot: async () => "- heading \"Your cart\"\n- button \"Remove Pen\"",
    console: async () => "(none)",
    network: async () => "GET /api/data/cart -> 200",
    ...over,
  };
}

describe("generateTest with a recorded-style session", () => {
  it("runs the tool loop and returns the submitted test", async () => {
    const client = scripted(session);
    const tools = fakeTools();
    const r = await generateTest({ client, model: "m", issue: "total wrong", tools, stepBudget: 40 });
    expect(r.reason).toBe("submitted");
    expect(r.steps).toBe(4);
    expect(r.inputTokens).toBe(900 + 1000 + 1500 + 1700);
    expect(r.outputTokens).toBe(40 + 55 + 60 + 300);
    expect(r.code).toContain('toHaveText("$37.00")');
    expect(tools.log).toEqual(["goto /cart", "click button:Remove Pen"]);
  });

  it("sends tool results back to the model and offers all tools", async () => {
    const client = scripted(session);
    await generateTest({ client, model: "m", issue: "x", tools: fakeTools(), stepBudget: 40 });
    const second = client.calls[1].messages;
    const last = second[second.length - 1].content as { type: string; tool_use_id: string; content: string }[];
    expect(last[0]).toMatchObject({ type: "tool_result", tool_use_id: "tu_1", content: "opened /cart" });
    expect((client.calls[0].tools as { name: string }[]).map((t) => t.name)).toEqual(["goto", "click", "fill", "snapshot", "console", "network", "submit_test"]);
  });

  it("stops at the step budget", async () => {
    const loop = Array.from({ length: 10 }, (_, i) => ({ content: [{ type: "tool_use", id: `t${i}`, name: "snapshot", input: {} }] }));
    const r = await generateTest({ client: scripted(loop), model: "m", issue: "x", tools: fakeTools(), stepBudget: 3 });
    expect(r).toMatchObject({ code: null, reason: "budget", steps: 3 });
  });

  it("reports tool failures to the model instead of crashing", async () => {
    const client = scripted([
      { content: [{ type: "tool_use", id: "a", name: "click", input: { target: "button:Nope" } }] },
      { content: [{ type: "tool_use", id: "b", name: "submit_test", input: { code: "x" } }] },
    ]);
    const tools = fakeTools({ click: async () => { throw new Error("locator.click: Timeout 8000ms exceeded.\nCall log:"); } });
    const r = await generateTest({ client, model: "m", issue: "x", tools, stepBudget: 40 });
    expect(r.reason).toBe("submitted");
    const res = (client.calls[1].messages.at(-1)!.content as { is_error: boolean; content: string }[])[0];
    expect(res.is_error).toBe(true);
    expect(res.content).toBe("locator.click: Timeout 8000ms exceeded.");
  });

  it("returns no_submit when the model stops calling tools", async () => {
    const r = await generateTest({ client: scripted([{ content: [{ type: "text", text: "I give up" }] }]), model: "m", issue: "x", tools: fakeTools(), stepBudget: 40 });
    expect(r).toMatchObject({ code: null, reason: "no_submit" });
  });

  it("includes verifier feedback in the prompt", async () => {
    const client = scripted([{ content: [{ type: "tool_use", id: "z", name: "submit_test", input: { code: "y" } }] }]);
    await generateTest({ client, model: "m", issue: "x", tools: fakeTools(), stepBudget: 5, feedback: "WRONG_REASON: timeout" });
    expect(client.calls[0].messages[0].content).toContain("WRONG_REASON: timeout");
  });
});

describe("environment handling", () => {
  it("refuses to start without ANTHROPIC_API_KEY", () => {
    expect(() => createClientFromEnv({})).toThrow(MissingKeyError);
    expect(() => createClientFromEnv({ ANTHROPIC_API_KEY: "  " })).toThrow(/ANTHROPIC_API_KEY is not set/);
  });
  it("builds a client when the key is present", () => {
    expect(createClientFromEnv({ ANTHROPIC_API_KEY: "sk-test" })).toBeTruthy();
  });
  it("prefers CLAUDE_MODEL", async () => {
    expect(await resolveModel(scripted([]), { CLAUDE_MODEL: "my-model" })).toBe("my-model");
  });
  it("otherwise picks the newest Sonnet from the models list", async () => {
    const client = { ...scripted([]), models: { list: async () => ({ data: [
      { id: "claude-opus-x", created_at: "2026-03-01T00:00:00Z" },
      { id: "claude-sonnet-old", created_at: "2025-01-01T00:00:00Z" },
      { id: "claude-sonnet-new", created_at: "2026-01-01T00:00:00Z" },
    ] }) } };
    expect(await resolveModel(client, {})).toBe("claude-sonnet-new");
  });
  it("fails clearly when no Sonnet exists", async () => {
    const client = { ...scripted([]), models: { list: async () => ({ data: [{ id: "claude-opus-x" }] }) } };
    await expect(resolveModel(client, {})).rejects.toThrow(/no Sonnet/);
  });
});

describe("generate and verify loop", () => {
  const submit = (code: string) => ({ content: [{ type: "tool_use", id: "s", name: "submit_test", input: { code } }] });
  const vr = (verdict: VerifyResult["verdict"], reason: string): VerifyResult => ({ verdict, reason, buggyRuns: [{ status: "failed", durationMs: 1, errorCount: 1, message: "locator.click: Timeout" }], fixedRuns: [] });
  const base = (client: LlmClient, verify: never, out: string) => ({
    client, model: "m", issue: "total wrong", symptom: { id: "b01", element: { testid: "cart-total" }, wrong: "$40.00", right: "$37.00" },
    buggyUrl: "http://b", fixedUrl: "http://f", stepBudget: 5, maxAttempts: 3, runs: { buggy: 3, fixed: 3 }, outFile: out, verify,
    makeTools: async () => ({ tools: fakeTools(), close: async () => {} }),
  });

  it("retries with the verdict as feedback and accepts a VERIFIED test", async () => {
    const dir = mkdtempSync(path.join(tmpdir(), "gen-"));
    const out = path.join(dir, "t.spec.ts");
    const client = scripted([submit("bad test"), submit("good test")]);
    const verdicts = [vr("WRONG_REASON", "red 3/3 but not for the reported symptom: timeout"), vr("VERIFIED", "ok")];
    const seen: string[] = [];
    const verify = (async (o: { testFile: string }) => { seen.push(readFileSync(o.testFile, "utf8")); return verdicts.shift()!; }) as never;
    const r = await generateVerified(base(client, verify, out));
    expect(r.accepted).toBe(true);
    expect(r.attempts).toHaveLength(2);
    expect(seen).toEqual(["bad test", "good test"]);
    expect(client.calls[1].messages[0].content).toContain("WRONG_REASON");
    expect(readFileSync(out, "utf8")).toBe("good test");
  });

  it("gives up after maxAttempts without accepting", async () => {
    const out = path.join(mkdtempSync(path.join(tmpdir(), "gen-")), "t.spec.ts");
    const client = scripted([submit("a"), submit("b"), submit("c")]);
    const verify = (async () => vr("NOT_GREEN_ON_FIX", "still red")) as never;
    const r = await generateVerified(base(client, verify, out));
    expect(r.accepted).toBe(false);
    expect(r.attempts).toHaveLength(3);
  });

  it("treats a missing submission as a failed attempt without calling the verifier", async () => {
    const out = path.join(mkdtempSync(path.join(tmpdir(), "gen-")), "t.spec.ts");
    const client = scripted([{ content: [{ type: "text", text: "no" }] }, submit("ok")]);
    let calls = 0;
    const verify = (async () => (calls++, vr("VERIFIED", "ok"))) as never;
    const r = await generateVerified(base(client, verify, out));
    expect(r.accepted).toBe(true);
    expect(calls).toBe(1);
  });
});

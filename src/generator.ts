import Anthropic from "@anthropic-ai/sdk";
import type { Page } from "@playwright/test";

export type Block =
  | { type: "text"; text: string }
  | { type: "tool_use"; id: string; name: string; input: Record<string, unknown> };
export interface CreateParams {
  model: string;
  max_tokens: number;
  system: string;
  tools: unknown[];
  messages: { role: "user" | "assistant"; content: unknown }[];
}
export interface LlmClient {
  messages: { create(p: CreateParams): Promise<{ content: Block[]; stop_reason?: string | null; usage?: { input_tokens: number; output_tokens: number } }> };
  models?: { list(p?: { limit?: number }): Promise<{ data: { id: string; created_at?: string }[] }> };
}

export interface BrowserTools {
  goto(path: string): Promise<string>;
  click(target: string): Promise<string>;
  fill(target: string, value: string): Promise<string>;
  snapshot(): Promise<string>;
  console(): Promise<string>;
  network(): Promise<string>;
}

export class MissingKeyError extends Error {
  constructor() {
    super("ANTHROPIC_API_KEY is not set. Export your own key (see .env.example), e.g. `export ANTHROPIC_API_KEY=sk-ant-...`, then rerun. CLAUDE_MODEL is optional.");
  }
}

export function createClientFromEnv(env: NodeJS.ProcessEnv = process.env): LlmClient {
  const key = env.ANTHROPIC_API_KEY?.trim();
  if (!key) throw new MissingKeyError();
  return new Anthropic({ apiKey: key }) as unknown as LlmClient;
}

export async function resolveModel(client: LlmClient, env: NodeJS.ProcessEnv = process.env): Promise<string> {
  if (env.CLAUDE_MODEL?.trim()) return env.CLAUDE_MODEL.trim();
  if (!client.models) throw new Error("CLAUDE_MODEL is unset and the client cannot list models");
  const { data } = await client.models.list({ limit: 100 });
  const sonnets = data.filter((m) => /sonnet/i.test(m.id));
  if (!sonnets.length) throw new Error("CLAUDE_MODEL is unset and no Sonnet model was returned by GET /v1/models");
  sonnets.sort((a, b) => (b.created_at ?? "").localeCompare(a.created_at ?? ""));
  return sonnets[0].id;
}

const str = { type: "string" };
export const TOOLS = [
  { name: "goto", description: "Open a path of the app, e.g. /cart.", input_schema: { type: "object", properties: { path: str }, required: ["path"] } },
  { name: "click", description: "Click an element by accessible role and name, written as role:name, e.g. button:Remove Pen, or testid:cart-total.", input_schema: { type: "object", properties: { target: str }, required: ["target"] } },
  { name: "fill", description: "Fill an input. target is testid:<id> or label:<text> or placeholder:<text>.", input_schema: { type: "object", properties: { target: str, value: str }, required: ["target", "value"] } },
  { name: "snapshot", description: "Accessibility tree (ARIA snapshot) of the current page.", input_schema: { type: "object", properties: {} } },
  { name: "console", description: "Console messages seen so far.", input_schema: { type: "object", properties: {} } },
  { name: "network", description: "Network requests seen so far with status codes.", input_schema: { type: "object", properties: {} } },
  { name: "submit_test", description: "Finish: submit the complete Playwright test file. Use only after you have seen the bug.", input_schema: { type: "object", properties: { code: str }, required: ["code"] } },
];

export const SYSTEM = `You write Playwright regression tests that reproduce a bug from a vague user report.
Explore the running app with the tools, observe the wrong behaviour, then call submit_test exactly once.
Rules for the test file:
- TypeScript, \`import { test, expect } from "@playwright/test";\`, one test.
- The base URL is configured; use relative paths such as page.goto("/cart").
- Prefer getByTestId and getByRole. Element ids are randomised on every load, so never use #id selectors.
- The app loads content slowly (1-3 s), animates buttons and shows a toast that may cover buttons. Rely on Playwright auto-waiting; do not use fixed sleeps and do not shorten timeouts.
- End with ONE web-first expect() on the element that shows the symptom, asserting the CORRECT value so that the test fails while the bug exists.
- Do not assert on unrelated elements.`;

export interface GenerateResult {
  code: string | null;
  steps: number;
  inputTokens: number;
  outputTokens: number;
  model: string;
  reason: "submitted" | "budget" | "no_submit";
}

export async function generateTest(o: {
  client: LlmClient; model: string; issue: string; tools: BrowserTools; stepBudget: number; feedback?: string;
}): Promise<GenerateResult> {
  const messages: CreateParams["messages"] = [
    { role: "user", content: `Bug report: "${o.issue}"${o.feedback ? `\n\nYour previous test was rejected by the verifier: ${o.feedback}\nWrite a better one.` : ""}` },
  ];
  let steps = 0, inTok = 0, outTok = 0;
  const done = (code: string | null, reason: GenerateResult["reason"]): GenerateResult =>
    ({ code, steps, inputTokens: inTok, outputTokens: outTok, model: o.model, reason });

  while (steps < o.stepBudget) {
    const res = await o.client.messages.create({ model: o.model, max_tokens: 4096, system: SYSTEM, tools: TOOLS, messages });
    inTok += res.usage?.input_tokens ?? 0;
    outTok += res.usage?.output_tokens ?? 0;
    const uses = res.content.filter((b): b is Extract<Block, { type: "tool_use" }> => b.type === "tool_use");
    if (!uses.length) return done(null, "no_submit");
    messages.push({ role: "assistant", content: res.content });
    const results: unknown[] = [];
    for (const u of uses) {
      steps++;
      if (u.name === "submit_test") return done(String(u.input.code ?? ""), "submitted");
      let out: string, isError = false;
      try { out = await runTool(o.tools, u.name, u.input); } catch (e) { out = (e as Error).message.split("\n")[0]; isError = true; }
      results.push({ type: "tool_result", tool_use_id: u.id, content: out.slice(0, 6000), is_error: isError });
    }
    messages.push({ role: "user", content: results });
  }
  return done(null, "budget");
}

async function runTool(t: BrowserTools, name: string, i: Record<string, unknown>): Promise<string> {
  switch (name) {
    case "goto": return t.goto(String(i.path));
    case "click": return t.click(String(i.target));
    case "fill": return t.fill(String(i.target), String(i.value));
    case "snapshot": return t.snapshot();
    case "console": return t.console();
    case "network": return t.network();
    default: throw new Error(`unknown tool ${name}`);
  }
}

export class PlaywrightTools implements BrowserTools {
  private logs: string[] = [];
  private reqs: string[] = [];
  constructor(private page: Page, actionTimeoutMs = 8000) {
    page.setDefaultTimeout(actionTimeoutMs);
    page.on("console", (m) => this.logs.push(`${m.type()}: ${m.text()}`));
    page.on("response", (r) => this.reqs.push(`${r.request().method()} ${new URL(r.url()).pathname} -> ${r.status()}`));
  }
  private locate(target: string) {
    const i = target.indexOf(":");
    const kind = target.slice(0, i), val = target.slice(i + 1);
    switch (kind) {
      case "testid": return this.page.getByTestId(val);
      case "label": return this.page.getByLabel(val);
      case "placeholder": return this.page.getByPlaceholder(val);
      default: return this.page.getByRole(kind as Parameters<Page["getByRole"]>[0], { name: val });
    }
  }
  async goto(path: string) { await this.page.goto(path); return `opened ${path}`; }
  async click(target: string) { await this.locate(target).click(); return `clicked ${target}`; }
  async fill(target: string, value: string) { await this.locate(target).fill(value); return `filled ${target}`; }
  async snapshot() { return this.page.locator("body").ariaSnapshot(); }
  async console() { return this.logs.join("\n") || "(no console messages)"; }
  async network() { return this.reqs.slice(-40).join("\n") || "(no requests)"; }
}

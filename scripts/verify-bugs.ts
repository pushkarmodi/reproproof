import { chromium, type Page } from "@playwright/test";
import { readFileSync, readdirSync } from "node:fs";
import { spawn } from "node:child_process";
import { waitForPort } from "../src/servers";

const cfg = JSON.parse(readFileSync("reproproof.config.json", "utf8"));
const oracles = readdirSync("bench/oracles").filter((f) => f.endsWith(".json")).map((f) => JSON.parse(readFileSync(`bench/oracles/${f}`, "utf8")));
const tid = (p: Page, id: string) => p.getByTestId(id);

const probes: Record<string, (p: Page) => Promise<string>> = {
  b01: async (p) => { await p.getByRole("button", { name: "Remove Pen" }).click(); await p.waitForTimeout(300); return (await tid(p, "cart-total").textContent())!; },
  b02: async (p) => { await tid(p, "coupon-input").fill("SAVE10"); await p.getByRole("button", { name: "Apply" }).click(); await p.waitForTimeout(300); return (await tid(p, "order-total").textContent())!; },
  b03: async (p) => { const b = p.getByRole("button", { name: "Increase quantity" }); await b.click(); await b.click(); await p.waitForTimeout(300); return (await tid(p, "qty").textContent())!; },
  b04: async (p) => { await tid(p, "search-input").fill("apple"); await p.waitForTimeout(300); return (await tid(p, "result-count").textContent())!; },
  b05: async (p) => { await tid(p, "email-input").fill("sam@example.io"); await p.getByRole("button", { name: "Sign up" }).click(); await p.waitForTimeout(300); return (await tid(p, "email-error").count()) ? (await tid(p, "email-error").textContent())! : "(absent)"; },
  b06: async (p) => { await p.getByRole("button", { name: "Next" }).click(); await p.waitForTimeout(300); return (await tid(p, "page-indicator").textContent())!; },
  b07: async (p) => { await p.getByRole("button", { name: "Sort by price" }).click(); await p.waitForTimeout(300); return (await tid(p, "first-row").locator("td").first().textContent())!; },
  b08: async (p) => { await tid(p, "dark-toggle").check(); await p.getByRole("button", { name: "Save settings" }).click(); await tid(p, "settings-status").getByText("Saved").waitFor(); await p.reload(); await tid(p, "dark-toggle").waitFor(); return (await tid(p, "dark-toggle").isChecked()) ? "checked" : "unchecked"; },
  b09: async (p) => { await p.getByRole("button", { name: "Show details" }).click(); await p.waitForTimeout(300); return (await tid(p, "order-date").textContent())!; },
  b10: async (p) => { await p.getByRole("button", { name: "Delete Write docs" }).click(); await p.waitForTimeout(300); return String(await tid(p, "task-row-write-docs").count()); },
  b11: async (p) => { await tid(p, "name-input").fill("O'Brien"); await p.getByRole("button", { name: "Save profile" }).click(); await tid(p, "save-status").getByText(/Saved|Error/).waitFor(); return (await tid(p, "save-status").textContent())!; },
  b12: async (p) => { await tid(p, "post-input").fill("hello"); await p.waitForTimeout(300); return (await tid(p, "char-counter").textContent())!; },
};

const port = cfg.ports.sandbox;
const srv = spawn("npx", ["tsx", "sandbox/server.ts"], { env: { ...process.env, PORT: String(port) }, stdio: "ignore", detached: true });
let failed = 0;
try {
  await waitForPort(port);
  const browser = await chromium.launch();
  for (const o of oracles) {
    const seen: Record<string, string> = {};
    for (const mode of ["on", "off"] as const) {
      const ctx = await browser.newContext({ baseURL: `http://localhost:${port}` });
      const page = await ctx.newPage();
      page.setDefaultTimeout(cfg.timeouts.actionMs);
      await page.goto(`${o.route}?bugs=${mode === "on" ? o.id : ""}`);
      seen[mode] = await probes[o.id](page);
      await ctx.close();
    }
    const ok = seen.on === o.wrong && seen.off === o.right;
    if (!ok) failed++;
    console.log(`${ok ? "OK  " : "FAIL"} ${o.id} on=${JSON.stringify(seen.on)} (want ${JSON.stringify(o.wrong)}) off=${JSON.stringify(seen.off)} (want ${JSON.stringify(o.right)})`);
  }
  await browser.close();
} finally {
  try { process.kill(-srv.pid!); } catch {}
}
console.log(failed ? `${failed} bug(s) failed verification` : "all 12 bugs visible when on and gone when off");
process.exit(failed ? 1 : 0);

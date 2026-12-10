import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";

const VARIANTS = ["unrelated-assertion", "short-timeout", "fragile-selector", "fails-early"] as const;
type Variant = (typeof VARIANTS)[number];

function mutate(src: string, v: Variant, id: string): string {
  const lines = src.split("\n");
  const at = (marker: string) => lines.findIndex((l) => l.trim() === marker);
  const step = at("// @step"), assert = at("// @assert");
  if (step < 0 || assert < 0) throw new Error(`${id}: missing markers`);
  const indent = lines[step].match(/^\s*/)![0];
  switch (v) {
    case "unrelated-assertion":
      lines[assert + 1] = `${indent}await expect(page.getByTestId("site-footer")).toHaveText("Shopbox v2.0");`;
      break;
    case "short-timeout": {
      const gotoIdx = lines.findIndex((l) => l.includes("page.goto"));
      lines.splice(gotoIdx + 1, 0, `${indent}page.setDefaultTimeout(150);`);
      break;
    }
    case "fragile-selector":
      lines[step + 1] = `${indent}await page.locator("#btn-primary-7f3a").click();`;
      break;
    case "fails-early":
      lines.splice(step, 0, `${indent}await page.getByRole("button", { name: "Accept cookies" }).click();`);
      break;
  }
  return lines.join("\n");
}

rmSync("bench/corpus", { recursive: true, force: true });
mkdirSync("bench/corpus", { recursive: true });
const entries: { file: string; bug: string; label: "correct" | "broken"; variant: string }[] = [];
for (const f of readdirSync("bench/tests").filter((f) => f.endsWith(".spec.ts")).sort()) {
  const id = f.replace(".spec.ts", "");
  const src = readFileSync(`bench/tests/${f}`, "utf8");
  writeFileSync(`bench/corpus/${id}__correct.spec.ts`, src);
  entries.push({ file: `bench/corpus/${id}__correct.spec.ts`, bug: id, label: "correct", variant: "correct" });
  for (const v of VARIANTS) {
    writeFileSync(`bench/corpus/${id}__${v}.spec.ts`, mutate(src, v, id));
    entries.push({ file: `bench/corpus/${id}__${v}.spec.ts`, bug: id, label: "broken", variant: v });
  }
}
writeFileSync("bench/corpus.json", JSON.stringify(entries, null, 2) + "\n");
console.log(`corpus: ${entries.filter((e) => e.label === "correct").length} correct, ${entries.filter((e) => e.label === "broken").length} broken`);

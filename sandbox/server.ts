import express from "express";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { readFileSync } from "node:fs";

const here = path.dirname(fileURLToPath(import.meta.url));
const cfg = JSON.parse(readFileSync(path.join(here, "../reproproof.config.json"), "utf8"));
const port = Number(process.env.PORT ?? cfg.ports.sandbox);
const envBugs = (process.env.BUGS ?? "").split(",").filter(Boolean);
const envHostile = (process.env.HOSTILE ?? "slow,randids,anim,toast").split(",").filter(Boolean);

const DATA: Record<string, unknown> = {
  shell: { ok: true },
  cart: [
    { name: "Book", price: 12 },
    { name: "Pen", price: 3 },
    { name: "Lamp", price: 25 },
  ],
  checkout: { subtotal: 100 },
  search: ["Apple Pie", "Green Apple", "Banana", "Cherry"],
  list: Array.from({ length: 25 }, (_, i) => `Item ${i + 1}`),
  table: [
    { name: "Lamp", price: 25 },
    { name: "Book", price: 12 },
    { name: "Pen", price: 3 },
  ],
  orders: { id: "A-1001", date: "2026-12-11" },
  tasks: ["Write docs", "Fix build", "Ship release"],
};

const sessions = new Map<string, { settings: { dark: boolean } }>();
const sess = (sid: string) => {
  if (!sessions.has(sid)) sessions.set(sid, { settings: { dark: false } });
  return sessions.get(sid)!;
};
const bugsOf = (req: express.Request) => {
  const h = req.header("x-bugs");
  return h === undefined ? envBugs : h.split(",").filter(Boolean);
};
const hostileOf = (req: express.Request) => {
  const h = req.header("x-hostile");
  return h === undefined ? envHostile : h.split(",").filter(Boolean);
};
const delay = (req: express.Request) => {
  if (!hostileOf(req).includes("slow")) return Promise.resolve();
  const { slowMinMs: a, slowMaxMs: b } = cfg.hostile;
  return new Promise((r) => setTimeout(r, a + Math.random() * (b - a)));
};

const app = express();
app.use(express.json());
app.get("/api/config", (_req, res) => res.json({ bugs: envBugs, hostile: envHostile }));
app.get("/api/data/:name", async (req, res) => {
  await delay(req);
  res.json(DATA[req.params.name] ?? null);
});
app.get("/api/settings", async (req, res) => {
  await delay(req);
  res.json(sess(req.header("x-sid") ?? "").settings);
});
app.post("/api/settings", (req, res) => {
  if (!bugsOf(req).includes("b08")) sess(req.header("x-sid") ?? "").settings = { dark: !!req.body.dark };
  res.json({ ok: true });
});
app.post("/api/profile", (req, res) => {
  const name = String(req.body.name ?? "");
  if (bugsOf(req).includes("b11") && name.includes("'")) return res.status(400).json({ error: "invalid name" });
  res.json({ ok: true });
});
app.use(express.static(path.join(here, "dist")));
app.use((_req, res) => res.sendFile(path.join(here, "dist/index.html")));
app.listen(port, () => console.log(`sandbox listening on ${port} bugs=[${envBugs}] hostile=[${envHostile}]`));

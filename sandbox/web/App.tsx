import { useEffect, useRef, useState, type ReactNode } from "react";

type Flags = { bugs: string[]; hostile: string[] };
const params = new URLSearchParams(location.search);
const sid = sessionStorage.getItem("sid") ?? Math.random().toString(36).slice(2);
sessionStorage.setItem("sid", sid);
let flags: Flags = { bugs: [], hostile: [] };
const list = (v: string) => v.split(",").filter(Boolean);
const rnd = () => Math.random().toString(36).slice(2, 6);
const rid = (name: string) => (flags.hostile.includes("randids") ? `${name}-${rnd()}` : name);

const headers = () => ({
  "content-type": "application/json",
  "x-bugs": flags.bugs.join(","),
  "x-hostile": flags.hostile.join(","),
  "x-sid": sid,
});
const api = (url: string, init?: RequestInit) => fetch(url, { ...init, headers: headers() });
const bug = (id: string) => flags.bugs.includes(id);

function useData<T>(name: string): T | null {
  const [d, setD] = useState<T | null>(null);
  useEffect(() => {
    api(`/api/data/${name}`).then((r) => r.json()).then(setD);
  }, [name]);
  return d;
}
const Loading = () => <p data-testid="loading">Loading…</p>;
const money = (n: number) => `$${n.toFixed(2)}`;
const slug = (s: string) => s.toLowerCase().replace(/\W+/g, "-");

function Cart() {
  const data = useData<{ name: string; price: number }[]>("cart");
  const [items, setItems] = useState<{ name: string; price: number }[] | null>(null);
  const [total, setTotal] = useState(0);
  useEffect(() => {
    if (data) {
      setItems(data);
      setTotal(data.reduce((s, i) => s + i.price, 0));
    }
  }, [data]);
  if (!items) return <Loading />;
  const remove = (it: { name: string; price: number }) => {
    const rest = items.filter((i) => i.name !== it.name);
    setItems(rest);
    if (!(bug("b01") && it.price < 5)) setTotal(rest.reduce((s, i) => s + i.price, 0));
  };
  return (
    <section>
      <ul>
        {items.map((it) => (
          <li key={it.name} data-testid={`cart-item-${slug(it.name)}`}>
            {it.name} {money(it.price)}
            <button id={rid(`btn-remove-${slug(it.name)}`)} onClick={() => remove(it)}>Remove {it.name}</button>
          </li>
        ))}
      </ul>
      <p>Total: <span data-testid="cart-total">{money(total)}</span></p>
    </section>
  );
}

function Checkout() {
  const data = useData<{ subtotal: number }>("checkout");
  const [code, setCode] = useState("");
  const [total, setTotal] = useState<number | null>(null);
  useEffect(() => { if (data) setTotal(data.subtotal); }, [data]);
  if (!data || total === null) return <Loading />;
  const apply = () => {
    if (code === "SAVE10") setTotal(data.subtotal * (bug("b02") ? 0.99 : 0.9));
  };
  return (
    <section>
      <p>Subtotal: <span data-testid="subtotal">{money(data.subtotal)}</span></p>
      <input id={rid("coupon")} data-testid="coupon-input" placeholder="Coupon code" value={code} onChange={(e) => setCode(e.target.value)} />
      <button id={rid("btn-apply")} onClick={apply}>Apply</button>
      <p>Order total: <span data-testid="order-total">{money(total)}</span></p>
    </section>
  );
}

function Product() {
  const [qty, setQty] = useState(1);
  return (
    <section>
      <h2>Desk Lamp</h2>
      <button id={rid("btn-dec")} onClick={() => setQty((q) => Math.max(1, q - 1))}>Decrease quantity</button>
      <span data-testid="qty">{qty}</span>
      <button id={rid("btn-inc")} onClick={() => setQty((q) => q + (bug("b03") && q > 1 ? 2 : 1))}>Increase quantity</button>
    </section>
  );
}

function Search() {
  const data = useData<string[]>("search");
  const [q, setQ] = useState("");
  if (!data) return <Loading />;
  const hits = data.filter((n) => (bug("b04") ? n.includes(q) : n.toLowerCase().includes(q.toLowerCase())));
  return (
    <section>
      <input id={rid("search")} data-testid="search-input" placeholder="Search products" value={q} onChange={(e) => setQ(e.target.value)} />
      <p data-testid="result-count">{hits.length} results</p>
      <ul>{hits.map((h) => <li key={h}>{h}</li>)}</ul>
    </section>
  );
}

function Signup() {
  const [email, setEmail] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [ok, setOk] = useState(false);
  const submit = () => {
    const re = bug("b05") ? /^[^@\s]+@[^@\s]+\.[a-z]{3,}$/i : /^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i;
    if (re.test(email)) { setErr(null); setOk(true); } else { setErr("Invalid email"); setOk(false); }
  };
  return (
    <section>
      <input id={rid("email")} data-testid="email-input" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} />
      <button id={rid("btn-signup")} onClick={submit}>Sign up</button>
      {err && <p data-testid="email-error">{err}</p>}
      {ok && <p data-testid="signup-success">Welcome aboard</p>}
    </section>
  );
}

function Pager() {
  const data = useData<string[]>("list");
  const [page, setPage] = useState(1);
  if (!data) return <Loading />;
  const pages = Math.ceil(data.length / 10);
  const next = () => setPage((p) => Math.min(pages, p + (bug("b06") && p === 1 ? 2 : 1)));
  return (
    <section>
      <ul>{data.slice((page - 1) * 10, page * 10).map((d) => <li key={d}>{d}</li>)}</ul>
      <button id={rid("btn-prev")} onClick={() => setPage((p) => Math.max(1, p - 1))}>Previous</button>
      <button id={rid("btn-next")} onClick={next}>Next</button>
      <p data-testid="page-indicator">Page {page} of {pages}</p>
    </section>
  );
}

function Table() {
  const data = useData<{ name: string; price: number }[]>("table");
  const [rows, setRows] = useState<{ name: string; price: number }[] | null>(null);
  useEffect(() => { if (data) setRows(data); }, [data]);
  if (!rows) return <Loading />;
  const sort = () =>
    setRows([...rows].sort((a, b) => (bug("b07") ? String(a.price).localeCompare(String(b.price)) : a.price - b.price)));
  return (
    <section>
      <button id={rid("btn-sort")} onClick={sort}>Sort by price</button>
      <table><tbody>
        {rows.map((r, i) => (
          <tr key={r.name} data-testid={i === 0 ? "first-row" : undefined}><td>{r.name}</td><td>{r.price}</td></tr>
        ))}
      </tbody></table>
    </section>
  );
}

function Settings() {
  const [dark, setDark] = useState<boolean | null>(null);
  const [status, setStatus] = useState("");
  useEffect(() => { api("/api/settings").then((r) => r.json()).then((s) => setDark(s.dark)); }, []);
  if (dark === null) return <Loading />;
  const save = async () => {
    await api("/api/settings", { method: "POST", body: JSON.stringify({ dark }) });
    setStatus("Saved");
  };
  return (
    <section>
      <label><input id={rid("dark")} data-testid="dark-toggle" type="checkbox" checked={dark} onChange={(e) => setDark(e.target.checked)} /> Dark mode</label>
      <button id={rid("btn-save")} onClick={save}>Save settings</button>
      <p data-testid="settings-status">{status}</p>
    </section>
  );
}

function Orders() {
  const data = useData<{ id: string; date: string }>("orders");
  const [shown, setShown] = useState(false);
  if (!data) return <Loading />;
  const [y, m, d] = data.date.split("-").map(Number);
  const mon = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const label = `${d} ${mon[bug("b09") ? m - 2 : m - 1]} ${y}`;
  return (
    <section>
      <p>Order {data.id}</p>
      <button id={rid("btn-details")} onClick={() => setShown(true)}>Show details</button>
      {shown && <p>Placed on <span data-testid="order-date">{label}</span></p>}
    </section>
  );
}

function Tasks() {
  const data = useData<string[]>("tasks");
  const [tasks, setTasks] = useState<string[] | null>(null);
  useEffect(() => { if (data) setTasks(data); }, [data]);
  if (!tasks) return <Loading />;
  const del = (i: number) => setTasks(tasks.filter((_, j) => j !== (bug("b10") ? i + 1 : i)));
  return (
    <ul>
      {tasks.map((t, i) => (
        <li key={t} data-testid={`task-row-${slug(t)}`}>
          {t}
          <button id={rid(`btn-del-${slug(t)}`)} onClick={() => del(i)}>Delete {t}</button>
        </li>
      ))}
    </ul>
  );
}

function Profile() {
  const [name, setName] = useState("");
  const [status, setStatus] = useState("");
  const save = async () => {
    const r = await api("/api/profile", { method: "POST", body: JSON.stringify({ name }) });
    setStatus(r.ok ? "Saved" : "Error: invalid name");
  };
  return (
    <section>
      <input id={rid("name")} data-testid="name-input" placeholder="Display name" value={name} onChange={(e) => setName(e.target.value)} />
      <button id={rid("btn-save-profile")} onClick={save}>Save profile</button>
      <p data-testid="save-status">{status}</p>
    </section>
  );
}

function Post() {
  const [text, setText] = useState("");
  return (
    <section>
      <textarea id={rid("post")} data-testid="post-input" value={text} onChange={(e) => setText(e.target.value)} />
      <p data-testid="char-counter">{text.length + (bug("b12") && text.length > 0 ? 1 : 0)}/140</p>
    </section>
  );
}

const PAGES: Record<string, [string, () => ReactNode]> = {
  "/cart": ["Your cart", Cart],
  "/checkout": ["Checkout", Checkout],
  "/product": ["Product", Product],
  "/search": ["Search", Search],
  "/signup": ["Sign up", Signup],
  "/list": ["Catalog", Pager],
  "/table": ["Price table", Table],
  "/settings": ["Settings", Settings],
  "/orders": ["Orders", Orders],
  "/tasks": ["Tasks", Tasks],
  "/profile": ["Profile", Profile],
  "/post": ["New post", Post],
};

const GATED = new Set(["/product", "/signup", "/profile", "/post"]);
function Gate({ children }: { children: ReactNode }) {
  const d = useData<{ ok: boolean }>("shell");
  return d ? <>{children}</> : <Loading />;
}

function Toast() {
  const [on, setOn] = useState(false);
  useEffect(() => {
    const a = setTimeout(() => setOn(true), 600);
    const b = setTimeout(() => setOn(false), 2800);
    return () => { clearTimeout(a); clearTimeout(b); };
  }, []);
  return on ? <div className="toast" data-testid="promo-toast" role="status">Subscribe to our newsletter!</div> : null;
}

export function App() {
  const [ready, setReady] = useState(false);
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    fetch("/api/config").then((r) => r.json()).then((c) => {
      flags = {
        bugs: params.has("bugs") ? list(params.get("bugs")!) : c.bugs,
        hostile: params.has("hostile") ? list(params.get("hostile")!) : c.hostile,
      };
      setReady(true);
    });
  }, []);
  if (!ready) return null;
  const entry = PAGES[location.pathname];
  const Page = entry?.[1];
  return (
    <div className={flags.hostile.includes("anim") ? "" : "noanim"}>
      <header>
        <nav>{Object.entries(PAGES).map(([p, [t]]) => <a key={p} href={p}>{t}</a>)}</nav>
        <h1 data-testid="page-title">{entry?.[0] ?? "Shopbox"}</h1>
      </header>
      <main>{Page ? GATED.has(location.pathname) ? <Gate><Page /></Gate> : <Page /> : <p>Pick a page.</p>}</main>
      <footer data-testid="site-footer">Shopbox v1.4</footer>
      {flags.hostile.includes("toast") && <Toast />}
    </div>
  );
}

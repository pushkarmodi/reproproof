import { spawn, type ChildProcess } from "node:child_process";
import net from "node:net";

export async function waitForPort(port: number, timeoutMs = 30000) {
  const end = Date.now() + timeoutMs;
  while (Date.now() < end) {
    const ok = await new Promise<boolean>((res) => {
      const s = net.connect(port, "127.0.0.1");
      s.on("connect", () => { s.destroy(); res(true); });
      s.on("error", () => res(false));
    });
    if (ok) return;
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error(`port ${port} did not open`);
}

export interface Target { cmd: string; port: number }
export interface RunningServer { url: string; stop(): void }

export async function startServer(t: Target): Promise<RunningServer> {
  const child: ChildProcess = spawn(t.cmd.replaceAll("{port}", String(t.port)), {
    shell: true, stdio: "ignore", detached: true, env: { ...process.env, PORT: String(t.port) },
  });
  try {
    await waitForPort(t.port);
  } catch (e) {
    try { process.kill(-child.pid!); } catch {}
    throw e;
  }
  return {
    url: `http://localhost:${t.port}`,
    stop() { try { process.kill(-child.pid!); } catch {} },
  };
}

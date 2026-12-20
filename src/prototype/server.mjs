import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { spawn, execFile } from "node:child_process";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = 8945;
const DSH = "C:\\Users\\21289\\AppData\\Local\\Programs\\DeepSeek Harness\\DeepSeek Harness.exe";

let launchPromise = null;

function probe() {
  return new Promise((resolve) => {
    const ps = "Get-Process -Name 'DeepSeek Harness' -ErrorAction SilentlyContinue | Where-Object { $_.MainWindowHandle -ne 0 } | Select-Object -First 1 | ForEach-Object { $_.MainWindowTitle }";
    execFile("powershell.exe", ["-NoProfile", "-Command", ps], { timeout: 6000 }, (err, stdout) => {
      if (err) { resolve({ ready: false, title: "" }); return; }
      const title = String(stdout || "").trim();
      resolve({ ready: title.length > 0, title: title });
    });
  });
}

function start() {
  if (launchPromise) return launchPromise;
  launchPromise = new Promise((resolve) => {
    if (!fs.existsSync(DSH)) { resolve({ ok: false, reason: "missing", path: DSH }); return; }
    try {
      const child = spawn(DSH, [], { detached: true, stdio: "ignore" });
      child.unref();
      resolve({ ok: true, pid: child.pid });
    } catch (e) {
      resolve({ ok: false, reason: String(e) });
    }
  });
  return launchPromise;
}

function focus() {
  return new Promise((resolve) => {
    execFile("powershell.exe",
      ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", path.join(__dirname, "focus.ps1")],
      { timeout: 8000 },
      (err, stdout) => { resolve({ ok: !err, out: String(stdout || "").trim() }); });
  });
}

const server = http.createServer(async (req, res) => {
  const json = (code, obj) => {
    res.writeHead(code, { "Content-Type": "application/json; charset=utf-8" });
    res.end(JSON.stringify(obj));
  };
  if (req.url === "/prewarm" || req.url === "/launch") {
    const r = await start();
    json(r.ok ? 200 : 500, r);
    return;
  }
  if (req.url === "/status") {
    const r = await probe();
    json(200, r);
    return;
  }
  if (req.url === "/focus") {
    const r = await focus();
    json(200, r);
    return;
  }
  if (req.url === "/" || req.url === "/index.html") {
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
    res.end(fs.readFileSync(path.join(__dirname, "index.html")));
    return;
  }
  json(404, { ok: false });
});

server.listen(PORT, "127.0.0.1", () => {
  console.log("AEMEATH prototype -> http://127.0.0.1:" + PORT);
});

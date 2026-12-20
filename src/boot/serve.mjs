import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { spawn, execFile } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = path.dirname(fileURLToPath(import.meta.url));
const PORT = 8952;
const DSH = "C:\\Users\\21289\\AppData\\Local\\Programs\\DeepSeek Harness\\DeepSeek Harness.exe";
const types = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".mp3": "audio/mpeg",
  ".mp4": "video/mp4",
  ".wav": "audio/wav",
  ".ogg": "audio/ogg",
  ".hdr": "application/octet-stream"
};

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

function startDsh() {
  if (launchPromise) return launchPromise;
  launchPromise = new Promise((resolve) => {
    if (!fs.existsSync(DSH)) {
      launchPromise = null;
      resolve({ ok: false, reason: "missing" });
      return;
    }
    try {
      const child = spawn(DSH, [], { detached: true, stdio: "ignore" });
      child.unref();
      launchPromise = null;
      resolve({ ok: true, pid: child.pid });
    } catch (e) {
      launchPromise = null;
      resolve({ ok: false, reason: String(e) });
    }
  });
  return launchPromise;
}

function focusDsh() {
  return new Promise((resolve) => {
    execFile("powershell.exe",
      ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", path.join(root, "focus.ps1")],
      { timeout: 8000 },
      (err, stdout) => { resolve({ ok: !err, out: String(stdout || "").trim() }); });
  });
}

http.createServer(async (req, res) => {
  const json = (code, obj) => {
    res.writeHead(code, { "Content-Type": "application/json; charset=utf-8" });
    res.end(JSON.stringify(obj));
  };
  const url = (req.url || "/").split("?")[0];

  if (req.method === "POST" && (url === "/launch" || url === "/prewarm")) {
    const r = await startDsh();
    json(r.ok ? 200 : 500, r);
    return;
  }
  if (url === "/web-url") {
    try {
      const p = "E:\\21289\\DSH\\launcher\\last-url.txt";
      if (fs.existsSync(p)) {
        const u = fs.readFileSync(p, "utf8").trim().split(/\r?\n/).pop();
        if (/^http:\/\/127\.0\.0\.1:\d+\//.test(u || "")) { json(200, { url: u }); return; }
      }
    } catch (e) {}
    json(200, { url: "" });
    return;
  }
  if (url === "/status") {
    const r = await probe();
    json(200, r);
    return;
  }
  if (req.method === "POST" && url === "/focus") {
    const r = await focusDsh();
    json(200, r);
    return;
  }

  let p = decodeURIComponent(url);
  if (p === "/") p = "/index.html";
  const fp = path.normalize(path.join(root, p));
  if (!fp.startsWith(root) || !fs.existsSync(fp)) { res.writeHead(404); res.end("nf"); return; }
  // 一律 no-store：之前没有缓存头，浏览器按启发式缓存把 index.html 存下来，
  // 改完一刷新看到的还是几十版之前的页面 —— 用户报的「反应堆又在转」就是旧页面在转。
  const ext = path.extname(fp).toLowerCase();
  res.writeHead(200, {
    "Content-Type": types[ext] || "application/octet-stream",
    "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0",
    "Pragma": "no-cache",
    "Expires": "0"
  });
  fs.createReadStream(fp).pipe(res);
}).listen(PORT, "127.0.0.1", () => console.log("boot http://127.0.0.1:" + PORT));
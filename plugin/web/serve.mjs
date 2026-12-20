// AEMEATH-ORIGIN · Aemeath 自产资产（AEMEATH 开屏插件 · 通用宿主版）· 2026-11-21
//
// 通用宿主启动器（serve.mjs）
// ------------------------------------------------------------
// 与项目里那份的区别：这份不再把宿主写死在代码里，全部从包根 config.json 读。
// 换宿主只要改 config.json 的 host 段，页面与动画一行都不用动。
//
//   host.procName   进程名（PowerShell Get-Process -Name，用来判断"窗口起来了没有"）
//   host.exe        桌面端可执行文件绝对路径（留空 = 没有桌面端，只走网页）
//   host.urlFile    宿主自己写的"当前入口 URL"文本文件（逐行/取最后一行）
//   host.webUrl     兜底网页地址（urlFile 不可用时直接用它）
//   brand.vendor / brand.channel / brand.title   左侧品牌角标与文档标题

import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { spawn, execFile } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = path.dirname(fileURLToPath(import.meta.url));
const cfgPath = path.join(root, "..", "config.json");

const DEFAULT = {
  server: { port: 8952, bind: "127.0.0.1" },
  target: "desktop",
  brand: { vendor: "AEMEATH INDUSTRIES", channel: "HARNESS / LOCAL", title: "AEMEATH BOOT · FULL FLOW" },
  host: { name: "Harness", procName: "", exe: "", urlFile: "", webUrl: "" }
};

let cfg = DEFAULT;
try {
  const raw = JSON.parse(fs.readFileSync(cfgPath, "utf8"));
  cfg = {
    server: Object.assign({}, DEFAULT.server, raw.server || {}),
    target: raw.target || DEFAULT.target,
    brand: Object.assign({}, DEFAULT.brand, raw.brand || {}),
    host: Object.assign({}, DEFAULT.host, raw.host || {})
  };
} catch (e) {
  console.log("[boot] config.json 读取失败，用内置默认值：", e && e.message);
}

const PORT = Number(cfg.server.port) || 8952;
const BIND = cfg.server.bind || "127.0.0.1";
const HOST = cfg.host;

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

const json = (res, code, obj) => {
  res.writeHead(code, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
  res.end(JSON.stringify(obj));
};

function probe() {
  return new Promise((resolve) => {
    if (!HOST.procName) { resolve({ ready: false, title: "" }); return; }
    const ps = "Get-Process -Name '" + String(HOST.procName).replace(/'/g, "''") +
      "' -ErrorAction SilentlyContinue | Where-Object { $_.MainWindowHandle -ne 0 } | Select-Object -First 1 | ForEach-Object { $_.MainWindowTitle }";
    execFile("powershell.exe", ["-NoProfile", "-Command", ps], { timeout: 6000 }, (err, stdout) => {
      if (err) { resolve({ ready: false, title: "" }); return; }
      const title = String(stdout || "").trim();
      resolve({ ready: title.length > 0, title });
    });
  });
}

let launchPromise = null;
function launchHost() {
  if (launchPromise) return launchPromise;
  launchPromise = new Promise((resolve) => {
    if (!HOST.exe) { launchPromise = null; resolve({ ok: false, reason: "no-exe" }); return; }
    if (!fs.existsSync(HOST.exe)) { launchPromise = null; resolve({ ok: false, reason: "missing" }); return; }
    try {
      const child = spawn(HOST.exe, [], { detached: true, stdio: "ignore" });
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

function focusHost() {
  return new Promise((resolve) => {
    const ps1 = path.join(root, "focus.ps1");
    if (!fs.existsSync(ps1)) { resolve({ ok: false, reason: "no-focus-script" }); return; }
    execFile("powershell.exe",
      ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", ps1,
        "-ProcName", HOST.procName || ""],
      { timeout: 8000 },
      (err, stdout) => resolve({ ok: !err, out: String(stdout || "").trim() }));
  });
}

function webUrlNow() {
  try {
    if (HOST.urlFile && fs.existsSync(HOST.urlFile)) {
      const u = fs.readFileSync(HOST.urlFile, "utf8").trim().split(/\r?\n/).pop();
      if (/^https?:\/\//.test(u || "")) return u;
    }
  } catch (e) {}
  return HOST.webUrl || "";
}

// 把 config 的品牌/宿主信息注入页面：页面里所有宿主相关的字都从这里来
const bootCfgScript = "<script>window.__BOOT_CFG=" +
  JSON.stringify({ brand: cfg.brand, host: { name: HOST.name }, target: cfg.target }).replace(/</g, "\\u003c") +
  ";</script>";

let indexCache = null;
function renderIndex() {
  if (indexCache) return indexCache;
  const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
  indexCache = html.includes("</head>")
    ? html.replace("</head>", bootCfgScript + "\n</head>")
    : bootCfgScript + html;
  return indexCache;
}

http.createServer(async (req, res) => {
  const url = (req.url || "/").split("?")[0];

  if (req.method === "POST" && (url === "/launch" || url === "/prewarm")) {
    json(res, 200, await launchHost());
    return;
  }
  if (url === "/web-url") {
    const u = webUrlNow();
    json(res, 200, { url: u });
    return;
  }
  if (url === "/status") {
    json(res, 200, await probe());
    return;
  }
  if (req.method === "POST" && url === "/focus") {
    json(res, 200, await focusHost());
    return;
  }

  let p = decodeURIComponent(url);
  if (p === "/") p = "/index.html";
  const fp = path.normalize(path.join(root, p));
  if (!fp.startsWith(root) || !fs.existsSync(fp)) { res.writeHead(404); res.end("nf"); return; }

  const ext = path.extname(fp).toLowerCase();
  // 一律 no-store：页面每次刷新都拿新的，改完立刻能看到
  const head = {
    "Content-Type": types[ext] || "application/octet-stream",
    "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0",
    "Pragma": "no-cache",
    "Expires": "0"
  };
  if (p === "/index.html") {
    const body = renderIndex();
    res.writeHead(200, Object.assign({ "Content-Length": Buffer.byteLength(body) }, head));
    res.end(body);
    return;
  }
  res.writeHead(200, head);
  fs.createReadStream(fp).pipe(res);
}).listen(PORT, BIND, () => console.log("boot http://" + BIND + ":" + PORT));

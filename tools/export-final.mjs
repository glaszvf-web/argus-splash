// 纯享版逐帧导出器（2026-11-19）
//
// 为什么要有它：页面时间轴是 `at(ms, fn) = setTimeout`，绑在真实时间上，
// 截一帧等下一帧的话动画会自己往前走，拿不到「一帧一帧」的确定性。
// 这里在页面脚本执行**之前**注入一个虚拟时钟，把 setTimeout / rAF / Date
// 全部接管，然后用 __vt.tick(16.667) 一格一格推进，每格截一张图。
//
// 用法：
//   node tools/export-final.mjs --out build/final/frames --w 1920 --h 1080 --fps 60 --sec 40
//   node tools/export-final.mjs --w 3840 --h 2160 ...   # 4K，会更慢
//
// 前置：8952 的 serve.mjs 在跑；页面用 ?export=1 关掉 DSH 交接。

import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const args = Object.fromEntries(
  process.argv.slice(2).reduce((acc, cur, i, arr) => {
    if (cur.startsWith('--')) acc.push([cur.slice(2), arr[i + 1] && !arr[i + 1].startsWith('--') ? arr[i + 1] : true]);
    return acc;
  }, [])
);

const W = parseInt(args.w || '1920', 10);
const H = parseInt(args.h || '1080', 10);
const FPS = parseInt(args.fps || '60', 10);
const SEC = parseFloat(args.sec || '40');
const OUT = path.resolve(args.out || 'build/final/frames');
const URL_BASE = args.url || 'http://127.0.0.1:8952/?target=web&nohandoff=1&export=1&nlow=1';
const PORT = parseInt(args.port || '9333', 10);

const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';

fs.mkdirSync(OUT, { recursive: true });

const shim = `
(function () {
  var now = 0, seq = 0;
  var timers = [], rafQ = [];
  var realNow = performance.now.bind(performance);
  window.__vt = {
    now: function () { return now; },
    tick: function (ms) {
      now += ms;
      var due = timers.filter(function (t) { return !t.cancelled && t.at <= now; })
                       .sort(function (a, b) { return a.at - b.at; });
      for (var i = 0; i < due.length; i++) {
        var t = due[i];
        if (t.cancelled) continue;
        t.cancelled = true;
        if (t.every) { t.at = now + t.every; t.cancelled = false; timers.push(t); }
        try { t.fn(); } catch (e) { window.__vtErr = String(e); }
      }
      timers = timers.filter(function (t) { return !t.cancelled; });
      var q = rafQ.splice(0);
      for (var j = 0; j < q.length; j++) { try { q[j](now); } catch (e) { window.__vtErr = String(e); } }
      return now;
    }
  };
  window.setTimeout = function (fn, d) {
    var id = ++seq;
    timers.push({ id: id, at: now + (d || 0), fn: fn, cancelled: false });
    return id;
  };
  window.clearTimeout = function (id) {
    timers.forEach(function (t) { if (t.id === id) t.cancelled = true; });
  };
  window.setInterval = function (fn, d) {
    var id = ++seq;
    timers.push({ id: id, at: now + (d || 0), fn: fn, every: Math.max(16, d || 0), cancelled: false });
    return id;
  };
  window.clearInterval = window.clearTimeout;
  window.requestAnimationFrame = function (cb) { rafQ.push(cb); return rafQ.length; };
  window.cancelAnimationFrame = function () {};
  try { Date.now = function () { return 1763600000000 + now; }; } catch (e) {}
  window.__vtReady = true;
})();
`;

function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

async function waitPort(port, tries = 60) {
  for (let i = 0; i < tries; i++) {
    try {
      const r = await fetch(`http://127.0.0.1:${port}/json/version`);
      if (r.ok) return await r.json();
    } catch (e) {}
    await sleep(250);
  }
  throw new Error('CDP port not ready');
}

class CDP {
  constructor(ws) { this.ws = ws; this.id = 0; this.pending = new Map(); this.handlers = new Map(); }
  static async connect(url) {
    const ws = new WebSocket(url);
    await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
    const c = new CDP(ws);
    ws.onmessage = (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.id && c.pending.has(msg.id)) {
        const { res, rej } = c.pending.get(msg.id);
        c.pending.delete(msg.id);
        if (msg.error) rej(new Error(JSON.stringify(msg.error))); else res(msg.result);
      } else if (msg.method && c.handlers.has(msg.method)) {
        c.handlers.get(msg.method).forEach(fn => fn(msg.params));
      }
    };
    return c;
  }
  send(method, params = {}) {
    const id = ++this.id;
    return new Promise((res, rej) => {
      this.pending.set(id, { res, rej });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
  on(method, fn) {
    if (!this.handlers.has(method)) this.handlers.set(method, []);
    this.handlers.get(method).push(fn);
  }
}

const profile = path.resolve('build/final/_chrome-profile-' + (args.port || '9333') + '-' + (args.from || '0'));
fs.mkdirSync(profile, { recursive: true });

const edgeArgs = [
  `--remote-debugging-port=${PORT}`,
  `--user-data-dir=${profile}`,
  '--no-first-run',
  '--no-default-browser-check',
  '--disable-gpu-sandbox',
  '--hide-scrollbars',
  '--force-device-scale-factor=1',
  '--window-size=' + W + ',' + H,
  '--disable-background-timer-throttling',
  '--disable-backgrounding-occluded-windows',
  '--disable-renderer-backgrounding',
  '--disable-features=CalculateNativeWinOcclusion',
  'about:blank'
];
// 默认走无头。但这台机器的无头 WebGL 落到软件渲染，星云段 0.1 帧/秒；
// 加 --headed 让窗口真渲染（GPU），速度回到 5 帧/秒以上，逐帧仍然是精确的。
if (!args.headed) edgeArgs.unshift('--headless=new');
const browser = spawn(EDGE, edgeArgs, { stdio: 'ignore' });

let cdp;
try {
  const ver = await waitPort(PORT);
  const targets = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
  const page = targets.find(t => t.type === 'page');
  cdp = await CDP.connect(ver.webSocketDebuggerUrl.replace('/json/version', '') ? page.webSocketDebuggerUrl : page.webSocketDebuggerUrl);
  await cdp.send('Page.enable');
  await cdp.send('Runtime.enable');
  await cdp.send('Emulation.setDeviceMetricsOverride', {
    width: W, height: H, deviceScaleFactor: 1, mobile: false
  });
  await cdp.send('Page.addScriptToEvaluateOnNewDocument', { source: shim });

  const loaded = new Promise(res => cdp.on('Page.loadEventFired', res));
  await cdp.send('Page.navigate', { url: URL_BASE });
  await loaded;

  // 注入完 shim 之后，页面自己的 setTimeout 才会被接管 —— 确认一下
  const probe = await cdp.send('Runtime.evaluate', { expression: 'typeof window.__vt', returnByValue: true });
  if (probe.result.value !== 'object') throw new Error('virtual clock not injected');

  const total = Math.round(FPS * SEC);
  const step = 1000 / FPS;
  // 分段导出：页面连跑超过六百来帧，CDP 连接会 unsettled（WebGL 上下文被榨干）。
  // 所以支持 --from/--to，每段换一个全新的浏览器实例，从头 tick 到起点（这一路不截图，很快）。
  const FROM = parseInt(args.from || '0', 10);
  const TO = Math.min(total, parseInt(args.to || String(total), 10));
  const FORMAT = args.png === true ? 'png' : 'jpeg';
  const EXT = FORMAT === 'png' ? 'png' : 'jpg';
  console.log(`export ${W}x${H} @${FPS}fps  frames ${FROM}..${TO} of ${total} [${FORMAT}] -> ${OUT}`);

  for (let f = 0; f < total; f++) {
    await cdp.send('Runtime.evaluate', { expression: `__vt.tick(${step})` });
    if (f < FROM || f >= TO) continue;
    const shot = await cdp.send('Page.captureScreenshot',
      FORMAT === 'png'
        ? { format: 'png', captureBeyondViewport: false }
        : { format: 'jpeg', quality: 92, captureBeyondViewport: false });
    fs.writeFileSync(path.join(OUT, `f${String(f).padStart(5, '0')}.${EXT}`), Buffer.from(shot.data, 'base64'));
    if (f % 300 === 0) console.log(`  ${f}/${TO}`);
  }
  const err = await cdp.send('Runtime.evaluate', { expression: 'window.__vtErr || ""', returnByValue: true });
  if (err.result.value) console.log('PAGE ERROR:', err.result.value);
  console.log('DONE', total);
} catch (e) {
  console.error('FAIL', e.message);
  process.exitCode = 1;
} finally {
  try { browser.kill(); } catch (e) {}
}




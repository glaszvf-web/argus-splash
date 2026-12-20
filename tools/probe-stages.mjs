// 三阶段全屏排查（2026-11-22）
//
// 八屏错位的根因是「坐标按初始窗口算死」，修完必须回头确认另外两段没有被
// 同一个毛病牵连：
//   阶段 1 反应堆：视频层是不是始终居中铺满（宽 = min(100vw, 177.78vh)）
//   阶段 2 八屏：位置 / 连线（probe-fullscreen.mjs 专测，这里只复述结论）
//   阶段 3 战甲 HUD：整层 fixed inset:0，里面那些侧栏/仪表有没有跑出视口
//
// 这个探针只读 rect，不截图、不点击，窗口推到屏幕外。
// 用法：node tools/probe-stages.mjs

import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const PORT = 9373;
const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const URL_ = process.env.PROBE_URL || 'http://127.0.0.1:8952/?target=web&nohandoff=1&export=1';

const profile = path.resolve('build/final/_chrome-profile-probe-stages-' + Date.now());
fs.mkdirSync(profile, { recursive: true });

const browser = spawn(EDGE, [
  '--remote-debugging-port=' + PORT,
  '--user-data-dir=' + profile,
  '--no-first-run', '--no-default-browser-check',
  '--hide-scrollbars', '--force-device-scale-factor=1',
  '--window-size=1300,900',
  '--window-position=-2600,-1600',
  '--disable-background-timer-throttling',
  '--disable-backgrounding-occluded-windows',
  '--disable-renderer-backgrounding',
  '--disable-features=CalculateNativeWinOcclusion',
  'about:blank'
], { stdio: 'ignore' });

class CDP {
  constructor(ws) {
    this.ws = ws; this.id = 0; this.pending = new Map(); this.handlers = new Map();
    ws.onmessage = (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.id && this.pending.has(msg.id)) {
        const { res, rej } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) rej(new Error(JSON.stringify(msg.error))); else res(msg.result);
      }
    };
  }
  send(method, params = {}) {
    const id = ++this.id;
    return new Promise((res, rej) => {
      this.pending.set(id, { res, rej });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
}

async function waitPort(port) {
  for (let i = 0; i < 120; i++) {
    try {
      const r = await fetch(`http://127.0.0.1:${port}/json/version`);
      if (r.ok) return await r.json();
    } catch (e) {}
    await new Promise(r => setTimeout(r, 250));
  }
  throw new Error('devtools port not ready');
}

const sleep = ms => new Promise(r => setTimeout(r, ms));

let ws, cdp;
const evalJs = async (expr) => {
  const r = await cdp.send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.text);
  return r.result && r.result.value;
};

const STAGE1 = `(() => {
  const v = document.getElementById('reactor-vid');
  const sc = document.getElementById('reactor-scene');
  const r = v ? v.getBoundingClientRect() : null;
  const s = sc ? sc.getBoundingClientRect() : null;
  return { vw: innerWidth, vh: innerHeight,
    video: r ? { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) } : null,
    scene: s ? { w: Math.round(s.width), h: Math.round(s.height) } : null };
})()`;

const STAGE3 = `(() => {
  const layer = document.getElementById('hud-layer');
  const hud = document.getElementById('hud');
  const out = [];
  const walk = (el, d) => {
    if (!el || d > 2) return;
    if (el.id === 'orbital' || el.id === 'orb-canvas') return;   // 左下角装饰环，故意溢出画面，不算错位
    const r = el.getBoundingClientRect();
    if (r.width > 40 && r.height > 18) {
      out.push({ t: (el.id || el.className || el.tagName).toString().slice(0, 28),
        x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), d });
    }
    const kids = [...el.children].slice(0, 14);
    kids.forEach(c => walk(c, d + 1));
  };
  if (hud) walk(hud, 0);
  const sc = document.getElementById('seal-canvas');
  const sr = sc ? sc.getBoundingClientRect() : null;
  return { vw: innerWidth, vh: innerHeight, n: out.length, items: out,
    seal: sr ? { w: Math.round(sr.width), h: Math.round(sr.height), display: getComputedStyle(sc).display } : null };
})()`;

function checkStage1(label, s) {
  const issues = [];
  if (!s.video) issues.push('reactor-vid 缺失');
  else {
    const v = s.video;
    // 期望：宽度 = min(100vw, 177.78vh)，居中，纵向也居中
    const wantW = Math.min(s.vw, Math.round(1.7778 * s.vh));
    if (Math.abs(v.w - wantW) > 4) issues.push(`视频宽 ${v.w} ≠ 期望 ${wantW}`);
    if (Math.abs((v.x + v.w / 2) - s.vw / 2) > 3) issues.push(`视频水平不居中 (${v.x}+${v.w}/2)`);
    if (Math.abs((v.y + v.h / 2) - s.vh / 2) > 3) issues.push(`视频垂直不居中 (${v.y}+${v.h}/2)`);
  }
  console.log(`\n[阶段1 反应堆 · ${label}] ${s.vw}x${s.vh}  video=${JSON.stringify(s.video)}`);
  console.log(issues.length ? '   ✗ ' + issues.join(' | ') : '   ✓ 居中且按 min(100vw,177.78vh) 铺满，无黑边偏差');
  return issues.length === 0;
}

function checkStage3(label, s) {
  const issues = [];
  s.items.forEach(i => {
    if (i.x < -2 || i.y < -2) issues.push(`${i.t} 越界左上 (${i.x},${i.y})`);
    if (i.x + i.w > s.vw + 2) issues.push(`${i.t} 越界右 ${i.x + i.w}>${s.vw}`);
    if (i.y + i.h > s.vh + 2) issues.push(`${i.t} 越界下 ${i.y + i.h}>${s.vh}`);
  });
  if (s.seal && s.seal.display !== 'none' && (Math.abs(s.seal.w - s.vw) > 2 || Math.abs(s.seal.h - s.vh) > 2)) {
    issues.push(`seal-canvas ${s.seal.w}x${s.seal.h} 未等于视口 ${s.vw}x${s.vh}`);
  }
  console.log(`\n[阶段3 战甲HUD · ${label}] ${s.vw}x${s.vh}  元素=${s.n} seal=${JSON.stringify(s.seal)}`);
  console.log(issues.length ? '   ✗ ' + [...new Set(issues)].slice(0, 6).join(' | ') : '   ✓ 所有容器都在视口内，粒子层铺满窗口');
  return issues.length === 0;
}

async function setViewport(w, h) {
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false });
  await sleep(1300);
}

let ok = true;
try {
  await waitPort(PORT);
  const targets = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
  const page = targets.find(t => t.type === 'page');
  ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  cdp = new CDP(ws);
  await cdp.send('Page.enable');
  await cdp.send('Runtime.enable');
  await cdp.send('Page.navigate', { url: URL_ });
  await sleep(4000);

  ok = checkStage1('窗口模式', await evalJs(STAGE1)) && ok;

  await setViewport(2560, 1440);
  ok = checkStage1('全屏', await evalJs(STAGE1)) && ok;

  // 强制把 HUD 摆出来（正常要播完八屏按 ENTER 才到 34 秒，探针不等那一段）
  await evalJs(`(() => { const l = document.getElementById('hud-layer'); l.classList.add('on'); l.style.opacity = '1'; return 1; })()`);
  await sleep(800);
  ok = checkStage3('全屏', await evalJs(STAGE3)) && ok;

  await setViewport(1024, 700);
  ok = checkStage3('小窗', await evalJs(STAGE3)) && ok;

  await cdp.send('Emulation.clearDeviceMetricsOverride').catch(() => {});
} catch (e) {
  ok = false;
  console.log('PROBE ERROR:', e.message);
} finally {
  try { ws && ws.close(); } catch (e) {}
  try { browser.kill(); } catch (e) {}
  // 只杀自己这棵树：Edge 会散出独立子进程，光 kill 主进程会留下一堆
  // 占着调试端口的孤儿，下一次探针就接到旧页面、读一堆假数据。
  try { spawn('C:\\Windows\\System32\\taskkill.exe', ['/PID', String(browser.pid), '/T', '/F'], { stdio: 'ignore' }); } catch (e) {}
  await sleep(1500);
  try { fs.rmSync(profile, { recursive: true, force: true }); } catch (e) {}
}

console.log('\nRESULT:', ok ? 'PASS' : 'FAIL');
process.exit(ok ? 0 : 1);



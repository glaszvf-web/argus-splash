// 全屏自适应探针（2026-11-22）
//
// 起因：窗口模式开着开屏，播到第二阶段按 F11 进全屏，八块屏全挤回
// 「页面打开那一刻」的旧坐标上，右侧空出一大片黑 —— defs 里的 x/y 是
// 用初始 innerWidth/innerHeight 算死的绝对值，没有 resize 重排。
// 修法：补 ANC 锚点表 + relayout()，resize / fullscreenchange / ResizeObserver 都触发。
//
// 这个探针用 CDP 的 Emulation.setDeviceMetricsOverride 模拟「窗口 → 全屏 → 小窗」，
// 不真的动窗口，也不截图：只读 #panels 每块的 getBoundingClientRect，
// 看它在三种视口下是不是都还待在左右两侧、互不重叠、全在视口内。
//
// 用法：node tools/probe-fullscreen.mjs

import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const PORT = 9372;
const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const URL_ = process.env.PROBE_URL || 'http://127.0.0.1:8952/?target=web&nohandoff=1&export=1';

const profile = path.resolve('build/final/_chrome-profile-probe-fs-' + Date.now());
fs.mkdirSync(profile, { recursive: true });

const browser = spawn(EDGE, [
  '--remote-debugging-port=' + PORT,
  '--user-data-dir=' + profile,
  '--no-first-run', '--no-default-browser-check',
  '--hide-scrollbars', '--force-device-scale-factor=1',
  '--window-size=1300,900',
  '--window-position=-2600,-1600',      // 推到屏外，别抢正在看屏幕的人的焦点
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
      } else if (msg.method && this.handlers.has(msg.method)) {
        this.handlers.get(msg.method).forEach(fn => fn(msg.params));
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

const LEFT = ['brief_01', 'brief_02', 'brief_03', 'brief_04'];
const RIGHT = ['brief_05', 'brief_06', 'brief_07', 'brief_08'];

function judge(label, snap) {
  const byKey = {};
  snap.items.forEach(i => { byKey[i.k] = i; });
  const vw = snap.vw, vh = snap.vh;
  const issues = [];

  LEFT.forEach(k => {
    const it = byKey[k];
    if (!it) return issues.push(k + ' missing');
    else if (it.x > vw * 0.35) issues.push(`${k} x=${it.x} 跑到中间（左列应贴左）`);
    else if (it.x + it.w > vw) issues.push(`${k} 右边超出视口`);
  });
  RIGHT.forEach(k => {
    const it = byKey[k];
    if (!it) return issues.push(k + ' missing');
    else if (it.x < vw * 0.55) issues.push(`${k} x=${it.x} 跑到中间（右列应贴右）`);
    else if (it.x + it.w > vw) issues.push(`${k} 右边超出视口 ${it.x + it.w}>${vw}`);
  });

  // 同侧纵向不重叠：只比同列相邻两块
  [LEFT, RIGHT].forEach(col => {
    const arr = col.map(k => byKey[k]).filter(Boolean).sort((a, b) => a.y - b.y);
    for (let i = 1; i < arr.length; i++) {
      const prev = arr[i - 1], cur = arr[i];
      if (cur.y < prev.y + prev.h - 2) issues.push(`同列重叠 ${prev.k}/${cur.k} (${prev.y + prev.h} vs ${cur.y})`);
    }
  });

  const inView = snap.items.every(i => i.y + i.h <= vh + 1);
  if (!inView) issues.push('有面板底部超出视口');

  console.log(`\n[${label}] viewport ${vw}x${vh} dpr=${snap.dpr} relayout=${snap.relayout}`);
  snap.items.forEach(i => console.log(`   ${i.k}  x=${i.x}  y=${i.y}  ${i.w}x${i.h}`));
  console.log(issues.length ? '   ✗ ' + issues.join(' | ') : '   ✓ 左右分列、无重叠、全在视口内');
  return issues.length === 0;
}

let ws, cdp;
const evalJs = async (expr) => {
  const r = await cdp.send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.text + ' ' + (r.exceptionDetails.exception && r.exceptionDetails.exception.description));
  return r.result && r.result.value;
};

async function snapshot() {
  return evalJs(`(() => {
    const app = document.getElementById('panels');
    const items = [...app.children].map(el => {
      const r = el.getBoundingClientRect();
      return { k: el.dataset.key || '', x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) };
    });
    return { vw: innerWidth, vh: innerHeight, dpr: devicePixelRatio, items, relayout: typeof window.__relayoutPanels };
  })()`);
}

// 视口改了之后先读一次「事件自己有没有触发」，再手动调一次做对照：
// 两次一致 = 事件链路通了；只有手动那次对 = 事件没派发（兜底轮询会补上）。
async function snapshotWithControl(label) {
  const auto = await snapshot();
  const forced = await evalJs(`(() => { window.__relayoutPanels && window.__relayoutPanels();
    const app = document.getElementById('panels');
    return [...app.children].map(el => { const r = el.getBoundingClientRect();
      return { k: el.dataset.key || '', x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) }; });
  })()`);
  const same = JSON.stringify(auto.items) === JSON.stringify(forced);
  console.log(`   [链路] ${label}: 事件自动=${same ? '已生效' : '未生效'}（手动对照 ${same ? '一致' : '不同'}）`);
  return auto;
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
  await sleep(4000);                    // 面板在 DOM 里已经建好，只是还没到 8.2s 露脸

  ok = judge('窗口 1280x800', await snapshotWithControl('1280x800')) && ok;

  // 模拟 F11 全屏：视口直接跳到 2560x1440
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 2560, height: 1440, deviceScaleFactor: 1, mobile: false });
  await sleep(1200);
  ok = judge('全屏 2560x1440', await snapshotWithControl('2560x1440')) && ok;

  // 再缩回小窗：验证是双向的，不是只能放大
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1024, height: 700, deviceScaleFactor: 1, mobile: false });
  await sleep(1200);
  ok = judge('小窗 1024x700', await snapshotWithControl('1024x700')) && ok;

  await cdp.send('Emulation.clearDeviceMetricsOverride').catch(() => {});
} catch (e) {
  ok = false;
  console.log('PROBE ERROR:', e.message);
} finally {
  try { ws && ws.close(); } catch (e) {}
  try { browser.kill(); } catch (e) {}
  // 只杀自己这份（独立 profile、独立进程树）：不要用 taskkill /IM msedge.exe，
  // 那会把用户正在用的浏览器一起关掉。但必须带 /T 杀整棵树 ——
  // Edge 会散出独立子进程，只 kill 主进程会留下占着调试端口的孤儿，
  // 下一次探针就会接到旧页面、读一堆过期数据。
  try { spawn('C:\\Windows\\System32\\taskkill.exe', ['/PID', String(browser.pid), '/T', '/F'], { stdio: 'ignore' }); } catch (e) {}
  await sleep(1500);
  try { fs.rmSync(profile, { recursive: true, force: true }); } catch (e) {}
}

console.log('\nRESULT:', ok ? 'PASS' : 'FAIL');
process.exit(ok ? 0 : 1);



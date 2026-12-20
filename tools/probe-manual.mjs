// 手动交互探针（2026-11-21）
//
// 验证三件事：
//   1. 带 export=1（不带 auto=1）打开时，八块屏**不会**自己巡览；
//   2. I'm here 播完之后，八块屏才可点（pointerEvents 从 none 变 auto）；
//   3. 同一块屏正在念的时候再点，不会从头重播。
//
// 用法：node tools/probe-manual.mjs

import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const PORT = 9370;
const W = 1600, H = 900;
const URL_ = 'http://127.0.0.1:8952/?target=web&nohandoff=1&export=1';
const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';

const profile = path.resolve('build/final/_chrome-profile-probe-manual-' + Date.now());
fs.mkdirSync(profile, { recursive: true });
const browser = spawn(EDGE, [
  '--remote-debugging-port=' + PORT,
  '--user-data-dir=' + profile,
  '--no-first-run', '--no-default-browser-check',
  '--hide-scrollbars', '--force-device-scale-factor=1',
  '--window-size=' + W + ',' + (H + 120),
  // 窗口推到屏幕外：探针跑的时候人也在看这台机器，
  // 窗口落在可见区里会被误点（上一轮 T+20s 读到 brief_08 就是这么来的）。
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

try {
  await waitPort(PORT);
  const targets = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
  const page = targets.find(t => t.type === 'page');
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  const cdp = new CDP(ws);
  await cdp.send('Page.enable');
  await cdp.send('Runtime.enable');
  await cdp.send('Page.navigate', { url: URL_ }).catch(() => {});
  await cdp.send('Page.bringToFront').catch(() => {});

  const evalJs = async (expr) => {
    const r = await cdp.send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
    return r.result && r.result.value;
  };

  // 等 I'm here（8.2s 起播 1.75s）说完 + 给一点余量
  await sleep(12000);

  const state = await evalJs(`(() => {
    const ps = [...document.querySelectorAll('#panels .p3')];
    const d = window.__voiceDbg || {};
    return {
      n: ps.length,
      tour: window.__tourMode,
      isNewCode: document.documentElement.outerHTML.indexOf('__tourMode') > -1,
      search: location.search,
      live: ps.map(o => getComputedStyle(o).pointerEvents).join('/'),
      active: ps.filter(o => o.classList.contains('active')).length,
      sirDur: d.sir && isFinite(d.sir.duration) ? +d.sir.duration.toFixed(2) : null,
      playState: Object.keys(d).filter(k => !d[k].paused).join(',')
    };
  })()`);
  console.log('T+12s  ', JSON.stringify(state));

  // 再等 8 秒：如果有自动巡览，这里一定已经点到第一块了
  await sleep(8000);
  const idle = await evalJs(`(() => {
    const ps = [...document.querySelectorAll('#panels .p3')];
    return { active: ps.filter(o => o.classList.contains('active')).length,
             playState: Object.keys(window.__voiceDbg||{}).filter(k => !(window.__voiceDbg[k].paused)).join(',') };
  })()`);
  console.log('T+20s  ', JSON.stringify(idle), '(active 应为 0 —— 自动巡览没起来)');

  // 真实鼠标点第一块（x=214,y=143 是 01 号面板中心）
  const click = async (x, y) => {
    await cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 });
    await cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 });
  };
  await click(214, 143);
  await sleep(600);
  const afterClick = await evalJs(`(() => {
    const d = window.__voiceDbg || {};
    const a = d.brief_01;
    return { active: [...document.querySelectorAll('#panels .p3')].filter(o => o.classList.contains('active')).length,
             t: a ? +a.currentTime.toFixed(2) : null, paused: a ? a.paused : null,
             playing: Object.keys(d).filter(k => !d[k].paused).join(',') };
  })()`);
  console.log('点 01 ', JSON.stringify(afterClick));

  // 同一块正在念时再点一次 —— currentTime 应该继续往前走，不能归零
  await sleep(1200);
  const before = await evalJs(`+window.__voiceDbg.brief_01.currentTime.toFixed(2)`);
  await click(214, 143);
  await sleep(300);
  const after = await evalJs(`+window.__voiceDbg.brief_01.currentTime.toFixed(2)`);
  console.log('连点 ', 'before=' + before, 'after=' + after, before < after ? 'OK 未重播' : 'FAIL 从头重播');

  ws.close();
} catch (e) {
  console.log('ERR', e && e.message);
} finally {
  await sleep(300);
  try { spawn('taskkill', ['/PID', String(browser.pid), '/T', '/F'], { stdio: 'ignore' }); } catch (e) {}
  try { fs.rmSync(profile, { recursive: true, force: true }); } catch (e) {}
}

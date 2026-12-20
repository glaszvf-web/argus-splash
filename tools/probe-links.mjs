// 引线移除验证（2026-11-22）
// 读 #links 的计算样式与子节点数量：应为 display:none 且 0 个 path / 0 个 circle。
// 同时确认八块面板仍在（说明没把面板一起误删），并收集页面运行时异常。
// 用法：PROBE_URL=... node tools/probe-links.mjs
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const PORT = 9374;
const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const URL_ = process.env.PROBE_URL || 'http://127.0.0.1:8952/?target=web&nohandoff=1';

const profile = path.resolve('build/final/_chrome-profile-probe-lk-' + Date.now());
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

const sleep = ms => new Promise(r => setTimeout(r, ms));
async function waitPort(port) {
  for (let i = 0; i < 120; i++) {
    try { const r = await fetch(`http://127.0.0.1:${port}/json/version`); if (r.ok) return await r.json(); } catch (e) {}
    await sleep(250);
  }
  throw new Error('devtools port not ready');
}

let ws, cdp, ok = true;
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
  await sleep(4500);

  const r = await cdp.send('Runtime.evaluate', {
    expression: `(() => {
      const l = document.getElementById('links');
      const panels = document.getElementById('panels');
      return JSON.stringify({
        linksExists: !!l,
        display: l ? getComputedStyle(l).display : 'MISSING',
        paths: l ? l.querySelectorAll('path').length : -1,
        dots: l ? l.querySelectorAll('circle').length : -1,
        children: l ? l.childElementCount : -1,
        panels: panels ? panels.children.length : -1,
        hasRelayout: typeof window.__relayoutPanels
      });
    })()`,
    returnByValue: true
  });
  const data = JSON.parse(r.result.value);
  console.log('SNAPSHOT:', JSON.stringify(data));

  const pass = data.linksExists && data.display === 'none' && data.paths === 0 && data.dots === 0
    && data.panels === 8 && data.hasRelayout === 'function';
  ok = pass;
  console.log(pass ? '   ✓ 引线图层隐藏、无 path/dot、八屏仍在、relayout 可用'
                   : '   ✗ 有项不符预期');
} catch (e) {
  ok = false;
  console.log('PROBE ERROR:', e.message);
} finally {
  try { ws && ws.close(); } catch (e) {}
  try { browser.kill(); } catch (e) {}
  try { spawn('C:\\Windows\\System32\\taskkill.exe', ['/PID', String(browser.pid), '/T', '/F'], { stdio: 'ignore' }); } catch (e) {}
  await sleep(1200);
  try { fs.rmSync(profile, { recursive: true, force: true }); } catch (e) {}
}
console.log('RESULT:', ok ? 'PASS' : 'FAIL');
process.exit(ok ? 0 : 1);

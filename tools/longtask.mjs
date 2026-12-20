// 主线程长任务 / rAF 断档探针（2026-11-21）
//
// 用途：录制里那些「画面忽然跳一大步」不一定是动画本身有问题，
// 更常见是主线程被一个 300ms 的任务占住，screencast 直接漏掉几帧。
// 这个工具不开 screencast（排除录制自身负载），只做三件事：
//   1. 用 PerformanceObserver 记 longtask（浏览器认定 >50ms 的同步块）
//   2. 自己跑一条 rAF，记相邻两帧墙钟间隔 > 45ms 的断档
//   3. 到点自动点 ENTER，把两份记录取回来写 JSON
//
// 用法：node tools/longtask.mjs --sec 34 --click-at 24 --out build/longtask.json

import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const args = Object.fromEntries(
  process.argv.slice(2).reduce((acc, cur, i, arr) => {
    if (cur.startsWith('--')) acc.push([cur.slice(2), arr[i + 1] && !arr[i + 1].startsWith('--') ? arr[i + 1] : true]);
    return acc;
  }, [])
);

const W = parseInt(args.w || '1600', 10);
const H = parseInt(args.h || '900', 10);
const SEC = parseFloat(args.sec || '34');
const OUTJSON = path.resolve(args.out || 'build/longtask.json');
const PORT = parseInt(args.port || '9350', 10);
const URL_BASE = args.url || 'http://127.0.0.1:8952/?target=web&nohandoff=1&export=1';
const CLICK_AT = args['click-at'] ? parseFloat(args['click-at']) : 0;

const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const profile = path.resolve('build/final/_chrome-profile-lt-' + PORT + '-' + Date.now());
fs.mkdirSync(profile, { recursive: true });

const browser = spawn(EDGE, [
  '--remote-debugging-port=' + PORT,
  '--user-data-dir=' + profile,
  '--no-first-run', '--no-default-browser-check',
  '--hide-scrollbars', '--force-device-scale-factor=1',
  '--window-size=' + W + ',' + (H + 120),
  '--disable-background-timer-throttling',
  '--disable-backgrounding-occluded-windows',
  '--disable-renderer-backgrounding',
  '--disable-features=CalculateNativeWinOcclusion',
  'about:blank'
], { stdio: 'ignore' });

async function waitPort(port) {
  for (let i = 0; i < 120; i++) {
    try {
      const r = await fetch(`http://127.0.0.1:${port}/json/version`);
      if (r.ok) return await r.json();
    } catch (e) {}
    await new Promise(r => setTimeout(r, 250));
  }
  throw new Error('debug port not ready');
}

class CDP {
  constructor(ws) { this.ws = ws; this.id = 0; this.waiters = new Map(); this.handlers = new Map();
    ws.onmessage = (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.id && this.waiters.has(msg.id)) {
        const w = this.waiters.get(msg.id); this.waiters.delete(msg.id);
        msg.error ? w.rej(new Error(msg.error.message)) : w.res(msg.result);
      } else if (msg.method) {
        (this.handlers.get(msg.method) || []).forEach(fn => fn(msg.params));
      }
    };
  }
  send(method, params) {
    const id = ++this.id;
    return new Promise((res, rej) => {
      this.waiters.set(id, { res, rej });
      this.ws.send(JSON.stringify({ id, method, params: params || {} }));
    });
  }
  on(m, fn) { if (!this.handlers.has(m)) this.handlers.set(m, []); this.handlers.get(m).push(fn); }
}

const INJECT = `(function(){
  window.__lt = []; window.__gaps = [];
  try {
    new PerformanceObserver(function(l){
      l.getEntries().forEach(function(e){
        window.__lt.push({ t: Math.round(e.startTime), d: Math.round(e.duration) });
      });
    }).observe({ entryTypes: ['longtask'] });
  } catch (e) {}
  var last = 0;
  function loop(n){
    if (last && (n - last) > 45) window.__gaps.push({ t: Math.round(n), d: Math.round(n - last) });
    last = n;
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);
  return 'ok';
})()`;

try {
  await waitPort(PORT);
  const targets = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
  const page = targets.find(t => t.type === 'page');
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  const cdp = new CDP(ws);

  await cdp.send('Page.enable');
  await cdp.send('Runtime.enable');
  const loaded = new Promise(res => cdp.on('Page.loadEventFired', res));
  await cdp.send('Page.navigate', { url: URL_BASE }).catch(() => {});
  await cdp.send('Page.bringToFront').catch(() => {});
  await loaded.catch(() => {});

  await cdp.send('Runtime.evaluate', { expression: INJECT, returnByValue: true });

  console.log('probe', SEC, 's ...');
  if (CLICK_AT > 0) {
    setTimeout(async () => {
      try {
        const r = await cdp.send('Runtime.evaluate', {
          expression: "(function(){var b=document.getElementById('enter');if(!b)return 'no-btn';b.click();return 'clicked';})()",
          returnByValue: true
        });
        console.log('[probe] enter click at', CLICK_AT, '->', r.result && r.result.value);
      } catch (e) { console.log('[probe] click failed', e.message); }
    }, CLICK_AT * 1000);
  }

  await new Promise(r => setTimeout(r, SEC * 1000));

  const out = await cdp.send('Runtime.evaluate', {
    expression: 'JSON.stringify({ lt: window.__lt || [], gaps: window.__gaps || [] })',
    returnByValue: true
  });
  const data = JSON.parse(out.result.value);
  fs.writeFileSync(OUTJSON, JSON.stringify(data, null, 1));
  console.log('longtasks=' + data.lt.length + ' gaps=' + data.gaps.length);
  const worst = data.lt.slice().sort((a, b) => b.d - a.d).slice(0, 8);
  worst.forEach(w => console.log('  LT t=' + (w.t / 1000).toFixed(2) + 's ' + w.d + 'ms'));
  const gw = data.gaps.slice().sort((a, b) => b.d - a.d).slice(0, 8);
  gw.forEach(w => console.log('  GAP t=' + (w.t / 1000).toFixed(2) + 's ' + w.d + 'ms'));
} catch (e) {
  console.error('FAIL', e.message);
} finally {
  try { spawn('taskkill', ['/PID', String(browser.pid), '/T', '/F'], { stdio: 'ignore' }); } catch (e) {}
  await new Promise(r => setTimeout(r, 500));
  process.exit(0);
}

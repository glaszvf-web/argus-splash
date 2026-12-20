// 交接段逐帧状态采样（2026-11-21）
//
// 目的：jitter 只能告诉我们「28.4 秒有一帧跳了 9」，不能告诉我们是哪个量在跳。
// 这个探针在页面里每 30ms 采一次所有可能跳的量（星云 uniform、画布 opacity/transform、
// HUD 层 opacity），自动点 ENTER，然后取回整段轨迹。
//
// 用法：node tools/nebstate.mjs --sec 34 --click-at 26 --out build/nebstate.json

import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const args = Object.fromEntries(
  process.argv.slice(2).reduce((acc, cur, i, arr) => {
    if (cur.startsWith('--')) acc.push([cur.slice(2), arr[i + 1] && !arr[i + 1].startsWith('--') ? arr[i + 1] : true]);
    return acc;
  }, [])
);

const SEC = parseFloat(args.sec || '34');
const OUTJSON = path.resolve(args.out || 'build/nebstate.json');
const PORT = parseInt(args.port || '9351', 10);
const URL_BASE = args.url || 'http://127.0.0.1:8952/?target=web&nohandoff=1&export=1';
const CLICK_AT = args['click-at'] ? parseFloat(args['click-at']) : 0;

const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const profile = path.resolve('build/final/_chrome-profile-ns-' + PORT + '-' + Date.now());
fs.mkdirSync(profile, { recursive: true });

const browser = spawn(EDGE, [
  '--remote-debugging-port=' + PORT,
  '--user-data-dir=' + profile,
  '--no-first-run', '--no-default-browser-check',
  '--hide-scrollbars', '--force-device-scale-factor=1',
  '--window-size=1600,1020',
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

// 采样器：所有取值都做 toFixed，避免 JSON 里出现超长小数
const INJECT = `(function(){
  window.__smp = [];
  var nc = document.getElementById('nebula-canvas');
  var rc = document.getElementById('ribbon-canvas');
  var hud = document.getElementById('hud-layer');
  var cp = document.getElementById('core-p');
  var co = document.getElementById('core');
  function g(el){ return el && getComputedStyle(el); }
  setInterval(function(){
    var rt = window.__nebulaRt;
    var st = rt && rt.state ? rt.state() : {};
    var rec = {
      t: Math.round((performance.now()/1000) * 100),
      nb: nc ? +nc.style.opacity || 0 : 0,
      nbc: nc ? (getComputedStyle(nc).opacity) : '',
      rbc: rc ? (getComputedStyle(rc).opacity) : '',
      rbt: rc ? (rc.style.transform || '') : '',
      hud: hud ? +getComputedStyle(hud).opacity : 0,
      cp: cp ? +getComputedStyle(cp).opacity : 0,
      cpt: cp ? (cp.style.transform || '') : '',
      core: co ? +getComputedStyle(co).opacity : 0,
      q: st.speak, b: st.bright, e: st.expand, gs: st.gaspT, sp: st.speaking, en: st.energy
    };
    window.__smp.push(rec);
  }, 33);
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
  console.log('sample', SEC, 's ...');

  if (CLICK_AT > 0) {
    setTimeout(async () => {
      await cdp.send('Runtime.evaluate', {
        expression: "(function(){var b=document.getElementById('enter');if(b)b.click();return 1;})()",
        returnByValue: true
      }).catch(() => {});
    }, CLICK_AT * 1000);
  }

  await new Promise(r => setTimeout(r, SEC * 1000));
  const out = await cdp.send('Runtime.evaluate', {
    expression: 'JSON.stringify(window.__smp || [])',
    returnByValue: true
  });
  fs.writeFileSync(OUTJSON, out.result.value);
  console.log('samples=' + JSON.parse(out.result.value).length);
} catch (e) {
  console.error('FAIL', e.message);
} finally {
  try { spawn('taskkill', ['/PID', String(browser.pid), '/T', '/F'], { stdio: 'ignore' }); } catch (e) {}
  await new Promise(r => setTimeout(r, 500));
  process.exit(0);
}

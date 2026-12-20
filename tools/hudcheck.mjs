// HUD 阶段状态检查（2026-11-21）
//
// 只做一件事：点完 ENTER 之后，把「第三阶段到底有没有出来」相关的状态全捞回来。
//   hud-layer 的 class / computed opacity、__bootEntered、core-p 的画布尺寸与样式、
//   #core 的 opacity、以及当前是否还有 JS 异常（Runtime.exceptionThrown 会转发到 stdout）。
//
// 用法：node tools/hudcheck.mjs --click-at 11 --sec 18

import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const args = Object.fromEntries(
  process.argv.slice(2).reduce((acc, cur, i, arr) => {
    if (cur.startsWith('--')) acc.push([cur.slice(2), arr[i + 1] && !arr[i + 1].startsWith('--') ? arr[i + 1] : true]);
    return acc;
  }, [])
);

const SEC = parseFloat(args.sec || '18');
const PORT = parseInt(args.port || '9352', 10);
const URL_BASE = args.url || 'http://127.0.0.1:8952/?target=web&nohandoff=1&export=1';
const CLICK_AT = args['click-at'] ? parseFloat(args['click-at']) : 0;

const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const profile = path.resolve('build/final/_chrome-profile-hc-' + PORT + '-' + Date.now());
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

const STATE = `(function(){
  var h = document.getElementById('hud-layer');
  var cp = document.getElementById('core-p');
  var core = document.getElementById('core');
  var cs = h ? getComputedStyle(h) : null;
  return JSON.stringify({
    hudCls: h ? h.className : 'no-el',
    hudOp: cs ? cs.opacity : 'no-el',
    hudInline: h ? (h.getAttribute('style') || '') : '',
    hudDisplay: cs ? cs.display : '',
    be: !!window.__bootEntered,
    hl: !!window.__hudInited,
    cpW: cp ? cp.width : 0, cpH: cp ? cp.height : 0,
    cpOp: cp ? getComputedStyle(cp).opacity : '',
    cpInline: cp ? (cp.getAttribute('style') || '') : '',
    coreOp: core ? getComputedStyle(core).opacity : 'no-el',
    coreAl: window.__coreAlignP
  });
})()`;

try {
  await waitPort(PORT);
  const targets = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
  const page = targets.find(t => t.type === 'page');
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  const cdp = new CDP(ws);
  cdp.on('Runtime.exceptionThrown', p => {
    const d = p.exceptionDetails || {};
    console.log('[EXC]', (d.exception && d.exception.description) || d.text || '');
  });

  await cdp.send('Page.enable');
  await cdp.send('Runtime.enable');
  const loaded = new Promise(res => cdp.on('Page.loadEventFired', res));
  await cdp.send('Page.navigate', { url: URL_BASE }).catch(() => {});
  await cdp.send('Page.bringToFront').catch(() => {});
  await loaded.catch(() => {});

  if (CLICK_AT > 0) {
    setTimeout(async () => {
      const r = await cdp.send('Runtime.evaluate', {
        expression: "(function(){var b=document.getElementById('enter');if(!b)return 'no-btn';b.click();return 'clicked';})()",
        returnByValue: true
      }).catch(e => ({ result: { value: 'err ' + e.message } }));
      console.log('[click]', r.result && r.result.value);
    }, CLICK_AT * 1000);
  }

  // 采样时点必须按「页面起播后的绝对秒」算，不能按「相对点击的等待」算 ——
  // 后者会把四次采样全部落在点击之前，读出来一片 false，白白误导一轮。
  const t0 = Date.now();
  const probes = [CLICK_AT + 0.6, CLICK_AT + 1.4, CLICK_AT + 2.2, CLICK_AT + 3.4, CLICK_AT + 5.0];
  for (const pt of probes) {
    const wait = pt * 1000 - (Date.now() - t0);
    if (wait > 0) await new Promise(r => setTimeout(r, wait));
    const out = await cdp.send('Runtime.evaluate', { expression: STATE, returnByValue: true });
    console.log('t=' + pt.toFixed(1) + 's (click@' + CLICK_AT + ')', out.result.value);
  }

  await new Promise(r => setTimeout(r, Math.max(0, SEC * 1000 - (CLICK_AT + 3.4) * 1000)));
} catch (e) {
  console.error('FAIL', e.message);
} finally {
  try { spawn('taskkill', ['/PID', String(browser.pid), '/T', '/F'], { stdio: 'ignore' }); } catch (e) {}
  await new Promise(r => setTimeout(r, 500));
  process.exit(0);
}

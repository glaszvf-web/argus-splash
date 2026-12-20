// 取证脚本：真时间跑 9 秒，找出屏幕上红色的来源元素，并截一张当时的图。
import { spawn } from 'node:child_process';
import fs from 'node:fs';

const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const PORT = 9334;
const URL0 = 'http://127.0.0.1:8952/?target=web&nohandoff=1&nlow=1';
const OUT = 'build/probe';

function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

class CDP {
  constructor(ws) { this.ws = ws; this.id = 0; this.pending = new Map(); this.handlers = new Map(); }
  static async connect(url) {
    const ws = new WebSocket(url);
    await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
    const c = new CDP(ws);
    ws.onmessage = (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.id && c.pending.has(msg.id)) {
        const { res, rej } = c.pending.get(msg.id); c.pending.delete(msg.id);
        if (msg.error) rej(new Error(JSON.stringify(msg.error))); else res(msg.result);
      } else if (msg.method && c.handlers.has(msg.method)) {
        c.handlers.get(msg.method).forEach(fn => fn(msg.params));
      }
    };
    return c;
  }
  send(method, params = {}) {
    const id = ++this.id;
    return new Promise((res, rej) => { this.pending.set(id, { res, rej }); this.ws.send(JSON.stringify({ id, method, params })); });
  }
  on(m, fn) { if (!this.handlers.has(m)) this.handlers.set(m, []); this.handlers.get(m).push(fn); }
}

fs.mkdirSync(OUT, { recursive: true });
const profile = 'build/probe/_profile';
fs.mkdirSync(profile, { recursive: true });
const browser = spawn(EDGE, ['--headless=new', `--remote-debugging-port=${PORT}`, `--user-data-dir=${profile}`,
  '--no-first-run', '--hide-scrollbars', '--window-size=1600,900', 'about:blank'], { stdio: 'ignore' });

try {
  let ver = null;
  for (let i = 0; i < 60 && !ver; i++) { try { const r = await fetch(`http://127.0.0.1:${PORT}/json/version`); if (r.ok) ver = await r.json(); } catch (e) {} if (!ver) await sleep(250); }
  const targets = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
  const page = targets.find(t => t.type === 'page');
  const cdp = await CDP.connect(page.webSocketDebuggerUrl);
  await cdp.send('Page.enable'); await cdp.send('Runtime.enable');
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1600, height: 900, deviceScaleFactor: 1, mobile: false });
  const loaded = new Promise(res => cdp.on('Page.loadEventFired', res));
  await cdp.send('Page.navigate', { url: URL0 });
  await loaded;
  await sleep(8000);

  const dump = await cdp.send('Runtime.evaluate', { returnByValue: true, expression: `
    (function(){
      const out = [];
      document.querySelectorAll('*').forEach(el => {
        const cs = getComputedStyle(el);
        const bg = cs.backgroundColor || '';
        const m = bg.match(/rgba?\\((\\d+),\\s*(\\d+),\\s*(\\d+)/);
        if (m) {
          const r=+m[1], g=+m[2], b=+m[3];
          if (r>120 && r > g*2 && r > b*2) out.push({id: el.id, cls: (el.className||'').toString().slice(0,40), tag: el.tagName, bg: bg, z: cs.zIndex, op: cs.opacity, disp: cs.display});
        }
      });
      const layers = [...document.querySelectorAll('#app > *')].map(el => {
        const cs = getComputedStyle(el);
        return {id: el.id, tag: el.tagName, disp: cs.display, op: cs.opacity, z: cs.zIndex, bg: cs.backgroundColor};
      });
      return { reds: out, layers, panelsHTML: (document.getElementById('panels')||{}).innerHTML ? String(document.getElementById('panels').innerHTML).slice(0,300) : '', moduleHTML: (document.getElementById('modules')||{}).innerHTML ? String(document.getElementById('modules').innerHTML).slice(0,200) : '' };
    })()
  ` });
  const v = dump.result.value;
  fs.writeFileSync(`${OUT}/probe.json`, JSON.stringify(v, null, 2), 'utf8');
  const shot = await cdp.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
  fs.writeFileSync(`${OUT}/probe.png`, Buffer.from(shot.data, 'base64'));
  console.log('REDS', (v.reds || []).length);
  console.log(JSON.stringify(v.layers, null, 1));
  console.log((v.reds || []).slice(0, 12));
  console.log('PANELS', v.panelsHTML.slice(0, 120));
} catch (e) {
  console.error('FAIL', e.message);
} finally { try { browser.kill(); } catch (e) {} }

// AEMEATH Boot 页面验证器：无第三方依赖，使用 Node 22 内置 WebSocket + Edge CDP。
// 用法：
//   node tools/verify-boot.mjs --url "http://127.0.0.1:8952/?target=web&nohandoff=1&export=1&auto=1&full=1" --out build/review-20261119/live --times 1,2.5,4,5.5,6.6,7.4,8.5,10,12,16,20,25,30,35,40,45,50,55,60,65,70,75,80,85,90,95,102
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const argv = process.argv.slice(2);
const argValue = (name, fallback) => {
  const i = argv.indexOf('--' + name);
  return i >= 0 && argv[i + 1] ? argv[i + 1] : fallback;
};
const URL_ = argValue('url', 'http://127.0.0.1:8952/?target=web&nohandoff=1&export=1&auto=1&full=1');
const OUT = path.resolve(argValue('out', 'build/review-20261119/live'));
const TIMES = argValue('times', '1,3,8,12,30,65,95').split(',').map(Number);
const WIDTH = Number(argValue('w', '1920'));
const HEIGHT = Number(argValue('h', '1080'));
const PORT = Number(argValue('port', '9337'));
const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const PROFILE = path.resolve('build/review-20261119/_edge-verify');

fs.mkdirSync(OUT, { recursive: true });
fs.mkdirSync(PROFILE, { recursive: true });
const sleep = ms => new Promise(r => setTimeout(r, ms));

class CDP {
  constructor(ws) { this.ws = ws; this.id = 0; this.pending = new Map(); this.handlers = new Map(); }
  static connect(url) {
    const ws = new WebSocket(url);
    return new Promise((resolve, reject) => {
      ws.onopen = () => resolve(new CDP(ws));
      ws.onerror = reject;
    });
  }
  send(method, params = {}) {
    const id = ++this.id;
    this.ws.send(JSON.stringify({ id, method, params }));
    return new Promise((resolve, reject) => this.pending.set(id, { resolve, reject }));
  }
  on(method, fn) {
    if (!this.handlers.has(method)) this.handlers.set(method, []);
    this.handlers.get(method).push(fn);
  }
  hook() {
    this.ws.onmessage = ev => {
      const m = JSON.parse(ev.data);
      if (m.id && this.pending.has(m.id)) {
        const p = this.pending.get(m.id);
        this.pending.delete(m.id);
        m.error ? p.reject(new Error(m.error.message)) : p.resolve(m.result);
      } else if (m.method && this.handlers.has(m.method)) {
        this.handlers.get(m.method).forEach(fn => fn(m.params));
      }
    };
  }
}

async function waitPort(tries = 100) {
  for (let i = 0; i < tries; i++) {
    try { const r = await fetch(`http://127.0.0.1:${PORT}/json/version`); if (r.ok) return true; } catch (e) {}
    await sleep(200);
  }
  throw new Error('CDP port not ready');
}

let browser;
let cdp;
const consoleLog = [];
try {
  browser = spawn(EDGE, [
    '--headless=new', `--remote-debugging-port=${PORT}`,
    `--user-data-dir=${PROFILE}`, '--no-first-run', '--no-default-browser-check',
    '--hide-scrollbars', '--force-device-scale-factor=1', '--disable-frame-rate-limit',
    '--autoplay-policy=no-user-gesture-required', `--window-size=${WIDTH},${HEIGHT}`, 'about:blank'
  ], { stdio: 'ignore' });
  await waitPort();
  const targets = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
  const page = targets.find(t => t.type === 'page');
  cdp = await CDP.connect(page.webSocketDebuggerUrl);
  cdp.hook();
  await cdp.send('Page.enable');
  await cdp.send('Runtime.enable');
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: WIDTH, height: HEIGHT, deviceScaleFactor: 1, mobile: false });
  cdp.on('Runtime.consoleAPICalled', p => {
    const text = (p.args || []).map(a => String(a.value ?? a.description ?? '')).join(' ');
    if (['error', 'warning'].includes(p.type)) consoleLog.push({ type: p.type, text });
  });
  cdp.on('Runtime.exceptionThrown', p => consoleLog.push({ type: 'exception', text: p.exceptionDetails?.text || String(p) }));

  const loaded = new Promise(r => cdp.on('Page.loadEventFired', r));
  const t0 = Date.now();
  await cdp.send('Page.navigate', { url: URL_ });
  await loaded;

  let cursor = 0;
  const report = [];
  for (const sec of TIMES) {
    const wait = sec * 1000 - (Date.now() - t0);
    if (wait > 0) await sleep(wait);
    const shot = await cdp.send('Page.captureScreenshot', { format: 'png' });
    const file = path.join(OUT, `t${String(sec).replace('.', '-')}.png`);
    fs.writeFileSync(file, Buffer.from(shot.data, 'base64'));
    const fpsProbe = cdp.send('Runtime.evaluate', {
      expression: `new Promise(resolve => {
        let n = 0;
        const start = performance.now();
        function frame() {
          n++;
          const elapsed = performance.now() - start;
          if (elapsed >= 900) resolve(+(n / elapsed * 1000).toFixed(1));
          else requestAnimationFrame(frame);
        }
        requestAnimationFrame(frame);
      })`, awaitPromise: true, returnByValue: true
    });
    const metrics = await cdp.send('Runtime.evaluate', { expression: `(() => {
      const nc=document.getElementById('nebula-canvas');
      const vid=document.getElementById('reactor-vid');
      const hud=document.getElementById('hud-layer');
      return {
        title: document.title,
        reactorVideo: vid ? {time:+vid.currentTime.toFixed(2), ready:vid.readyState, paused:vid.paused, error:vid.error ? vid.error.code : 0} : null,
        reactorOn: !!document.querySelector('#reactor-scene:not(.gone)'),
        nebulaClass: nc ? nc.className : '',
        nebulaReady: !!window.__nebulaRt,
        nebulaInfo: window.__nebulaRt && window.__nebulaRt.info ? window.__nebulaRt.info() : null,
        nebulaErr: window.__nebula5BootErr || null,
        activePanel: (document.querySelector('.p3.active .p3-title')||{}).textContent || '',
        activeCount: document.querySelectorAll('.p3.active').length,
        enterOn: document.getElementById('enter')?.classList.contains('on'),
        hudOn: hud ? hud.classList.contains('on') : false,
        bootEntered: !!window.__bootEntered,
        status: document.getElementById('handoff-status')?.textContent || ''
      };
    })()`, returnByValue: true });
    const fps = await fpsProbe;
    report.push({ sec, file: path.basename(file), fps: fps.result.value, metrics: metrics.result.value });
    cursor = sec;
    console.log(`captured t=${sec}s -> ${path.basename(file)}`);
  }

  fs.writeFileSync(path.join(OUT, 'console.json'), JSON.stringify(consoleLog, null, 2), 'utf8');
  fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(report, null, 2), 'utf8');
  console.log(JSON.stringify({ out: OUT, captured: cursor, console: consoleLog }, null, 2));
} catch (e) {
  console.error('VERIFY FAIL', e && e.stack || e);
  process.exitCode = 1;
} finally {
  try { browser && browser.kill(); } catch (e) {}
}

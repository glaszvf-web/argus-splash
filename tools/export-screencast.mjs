// 纯享版录屏导出器（2026-11-19 晚，替代逐帧方案）
//
// 为什么换：逐帧方案（__vt.tick + captureScreenshot）在星云段实测 12 秒/帧 ——
// 每次 tick 都要重渲染一遍全屏 WebGL，70 秒片子要跑两个小时以上，不现实。
//
// 换成 CDP 的 Page.startScreencast：让页面按**真实时间**播，浏览器把每次重绘
// 推一帧 JPEG 过来。录制期间不做任何干预，帧率由实际渲染速度决定。
// 时间戳一起存下来，编码时按真实时长还原（-vsync vfr），不会因为帧率波动而变慢。
//
// 用法：
//   node tools/export-screencast.mjs --out build/final/cast --w 1920 --h 1080 --sec 70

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
const SEC = parseFloat(args.sec || '70');
const OUT = path.resolve(args.out || 'build/final/cast');
const URL_BASE = args.url || 'http://127.0.0.1:8952/?target=web&nohandoff=1&export=1&auto=1';
const PORT = 9334;
const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';

fs.mkdirSync(OUT, { recursive: true });

function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

async function waitPort(port, tries = 80) {
  for (let i = 0; i < tries; i++) {
    try { const r = await fetch(`http://127.0.0.1:${port}/json/version`); if (r.ok) return await r.json(); } catch (e) {}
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
    return new Promise((res, rej) => { this.pending.set(id, { res, rej }); this.ws.send(JSON.stringify({ id, method, params })); });
  }
  on(m, fn) { if (!this.handlers.has(m)) this.handlers.set(m, []); this.handlers.get(m).push(fn); }
}

const profile = path.resolve('build/final/_chrome-cast');
fs.mkdirSync(profile, { recursive: true });

const browser = spawn(EDGE, [
  '--headless=new',
  `--remote-debugging-port=${PORT}`,
  `--user-data-dir=${profile}`,
  '--no-first-run', '--no-default-browser-check',
  '--hide-scrollbars', '--force-device-scale-factor=1',
  '--disable-frame-rate-limit',
  `--window-size=${W},${H}`,
  'about:blank'
], { stdio: 'ignore' });

let cdp;
try {
  const ver = await waitPort(PORT);
  const targets = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
  const page = targets.find(t => t.type === 'page');
  cdp = await CDP.connect(page.webSocketDebuggerUrl);
  await cdp.send('Page.enable');
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: false });

  const frames = [];
  cdp.on('Page.screencastFrame', async (p) => {
    frames.push({ ts: p.metadata && p.metadata.timestamp ? p.metadata.timestamp : Date.now() / 1000, data: p.data });
    try { await cdp.send('Page.screencastFrameAck', { sessionId: p.sessionId }); } catch (e) {}
  });

  const loaded = new Promise(res => cdp.on('Page.loadEventFired', res));
  await cdp.send('Page.navigate', { url: URL_BASE });
  await loaded;
  await sleep(800);

  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 90, maxWidth: W, maxHeight: H, everyNthFrame: 1 });
  console.log(`recording ${SEC}s at ${W}x${H} ...`);
  const t0 = Date.now();
  while (Date.now() - t0 < SEC * 1000) {
    await sleep(1000);
    process.stdout.write(`\r  ${((Date.now() - t0) / 1000).toFixed(0)}s / ${SEC}s  frames=${frames.length}`);
  }
  process.stdout.write('\n');
  await cdp.send('Page.stopScreencast');
  await sleep(300);

  console.log('captured', frames.length, 'frames');
  // screencast 帧间隔并不均匀；按平均 FPS 均匀编码会让白闪/HUD 整体漂移。
  // 写成 ffconcat：每帧携带“到下一帧的真实时长”，编码时用原始时间戳。
  const list = ['ffconcat version 1.0'];
  frames.forEach((f, i) => {
    const name = `c${String(i).padStart(5, '0')}.jpg`;
    fs.writeFileSync(path.join(OUT, name), Buffer.from(f.data, 'base64'));
    const next = frames[i + 1];
    const dur = next ? Math.max(0.001, next.ts - f.ts) : 0.044;
    list.push(`file '${name}'`);
    list.push(`duration ${dur.toFixed(5)}`);
  });
  if (frames.length) {
    const last = frames[frames.length - 1];
    const name = `c${String(frames.length - 1).padStart(5, '0')}.jpg`;
    list.push(`file '${name}'`);
  }
  fs.writeFileSync(path.join(OUT, 'list.txt'), list.join('\n'), 'utf8');

  const realDuration = frames.length > 1 ? frames[frames.length - 1].ts - frames[0].ts : SEC;
  const realFps = frames.length / Math.max(0.001, realDuration);
  fs.writeFileSync(path.join(OUT, 'meta.json'), JSON.stringify({
    frames: frames.length,
    sec: SEC,
    realDuration,
    realFps,
    firstTs: frames[0]?.ts,
    lastTs: frames[frames.length - 1]?.ts
  }, null, 2), 'utf8');
  console.log('realDuration', realDuration.toFixed(2), 'realFps', realFps.toFixed(2));
} catch (e) {
  console.error('FAIL', e.message);
  process.exitCode = 1;
} finally {
  try { browser.kill(); } catch (e) {}
}

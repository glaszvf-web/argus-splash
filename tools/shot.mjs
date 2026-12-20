// 定点截图：打开页面，在指定秒数抓静帧（比整段录屏快得多，用于形态验收）
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const PORT = 9339;
const shots = (process.argv[2] || '16,24,30').split(',').map(Number);
const tag = process.argv[3] || 'shot';
const profile = path.resolve('build/final/_chrome-profile-shot-' + Date.now());
fs.mkdirSync(profile, { recursive: true });
fs.mkdirSync('build/shot', { recursive: true });
const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const b = spawn(EDGE, ['--remote-debugging-port=' + PORT, '--user-data-dir=' + profile,
  '--no-first-run', '--hide-scrollbars', '--force-device-scale-factor=1',
  '--window-size=1600,900', '--window-position=0,0',
  '--disable-background-timer-throttling', '--disable-backgrounding-occluded-windows',
  '--disable-renderer-backgrounding', '--disable-features=CalculateNativeWinOcclusion',
  'about:blank'], { stdio: 'ignore' });

const sleep = ms => new Promise(r => setTimeout(r, ms));
async function waitPort(p) {
  for (let i = 0; i < 80; i++) {
    try { const r = await fetch(`http://127.0.0.1:${p}/json/version`); if (r.ok) return true; } catch (e) {}
    await sleep(250);
  }
  return false;
}

try {
  await waitPort(PORT);
  const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
  const page = list.find(t => t.type === 'page');
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
  let id = 0;
  const pend = new Map();
  const call = (method, params = {}) => new Promise((res, rej) => {
    const seq = ++id; pend.set(seq, res);
    ws.send(JSON.stringify({ id: seq, method, params }));
  });
  ws.onmessage = (ev) => {
    const m = JSON.parse(ev.data);
    if (m.id && pend.has(m.id)) { pend.get(m.id)(m.result); pend.delete(m.id); }
  };
  await call('Page.enable');
  await call('Emulation.setFocusEmulationEnabled', { enabled: true });
  await call('Runtime.enable');
  await call('Page.navigate', { url: 'http://127.0.0.1:8952/?target=web&nohandoff=1&export=1' });
  const t0 = Date.now();
  for (const s of shots) {
    const wait = s * 1000 - (Date.now() - t0);
    if (wait > 0) await sleep(wait);
    const r = await call('Page.captureScreenshot', { format: 'jpeg', quality: 88 });
    fs.writeFileSync(`build/shot/${tag}_${s}s.jpg`, Buffer.from(r.data, 'base64'));
    console.log('shot', s);
  }
} catch (e) {
  console.log('SHOT FAIL', e.message);
} finally {
  spawn('taskkill', ['/PID', String(b.pid), '/T', '/F'], { stdio: 'ignore' });
  setTimeout(() => process.exit(0), 500);
}

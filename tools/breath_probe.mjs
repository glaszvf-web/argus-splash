// 呼吸遥测：每 100ms 问一次页面 uBreath / gasp / bright，采 24 秒，落成 JSON 给画图用。
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const PORT = 9342;
const profile = path.resolve('build/final/_chrome-profile-breath-' + Date.now());
fs.mkdirSync(profile, { recursive: true });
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
  const call = (method, params = {}) => new Promise((res) => {
    const seq = ++id;
    ws.send(JSON.stringify({ id: seq, method, params }));
    const h = (ev) => {
      const m = JSON.parse(ev.data);
      if (m.id === seq) { ws.removeEventListener('message', h); res(m.result); }
    };
    ws.addEventListener('message', h);
  });

  await call('Page.enable');
  await call('Runtime.enable');
  await call('Page.navigate', { url: 'http://127.0.0.1:8952/?target=web&nohandoff=1&export=1' });
  await call('Page.bringToFront');

  const rows = [];
  const t0 = Date.now();
  while (Date.now() - t0 < 24000) {
    const r = await call('Runtime.evaluate', {
      expression: "(window.__nebulaRt && window.__nebulaRt.state) ? JSON.stringify(window.__nebulaRt.state()) : ''",
      returnByValue: true
    });
    const v = r.result && r.result.value;
    if (v) {
      try { const s = JSON.parse(v); s.wall = +((Date.now() - t0) / 1000).toFixed(2); rows.push(s); } catch (e) {}
    }
    await sleep(100);
  }
  fs.writeFileSync('build/breath_trace.json', JSON.stringify(rows));
  console.log('rows', rows.length);
} catch (e) {
  console.log('FAIL', e.message);
} finally {
  try { spawn('taskkill', ['/PID', String(b.pid), '/T', '/F'], { stdio: 'ignore' }); } catch (e) {}
  await sleep(400);
  process.exit(0);
}

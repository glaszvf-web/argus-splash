// 部件消隐测试：在星云稳定期同一秒内逐个隐藏子对象并截图，定位异常亮块来源
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const PORT = 9343;
const profile = path.resolve('build/final/_chrome-profile-kt-' + Date.now());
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
  const ws = new WebSocket(list.find(t => t.type === 'page').webSocketDebuggerUrl);
  await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
  let id = 0;
  const call = (method, params = {}) => new Promise((res) => {
    const seq = ++id;
    ws.send(JSON.stringify({ id: seq, method, params }));
    const h = (ev) => { const m = JSON.parse(ev.data); if (m.id === seq) { ws.removeEventListener('message', h); res(m.result); } };
    ws.addEventListener('message', h);
  });
  await call('Page.enable');
  await call('Emulation.setFocusEmulationEnabled', { enabled: true });
  await call('Page.navigate', { url: 'http://127.0.0.1:8952/?target=web&nohandoff=1&export=1' });
  await sleep(13000);

  const setVis = (i, v) => call('Runtime.evaluate', {
    expression: i === null ? '1' : `window.__nebulaRt.group.children[${i}].visible=${v};1`
  });
  const snap = async (tag) => {
    const s = await call('Page.captureScreenshot', { format: 'jpeg', quality: 85 });
    fs.writeFileSync(`build/shot/kt_${tag}.jpg`, Buffer.from(s.data, 'base64'));
    console.log('snap', tag);
  };

  await snap('base');
  for (const i of [2, 4, 5, 1]) {
    await setVis(i, 'false');
    await snap('hide' + i);
    await setVis(i, 'true');
  }
} catch (e) {
  console.log('KT FAIL', e.message);
} finally {
  spawn('taskkill', ['/PID', String(b.pid), '/T', '/F'], { stdio: 'ignore' });
  setTimeout(() => process.exit(0), 500);
}

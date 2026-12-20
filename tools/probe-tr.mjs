// 转场时序探针：点击 ENTER 之后逐秒读 DOM 状态，确认「八屏什么时候真的关、
// HUD 什么时候真的亮、中间那 0.92 秒过渡有没有跑」。
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const PORT = 9360;
const profile = path.resolve('build/final/_chrome-profile-tr-' + Date.now());
fs.mkdirSync(profile, { recursive: true });
const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
spawn(EDGE, ['--remote-debugging-port=' + PORT, '--user-data-dir=' + profile,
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
  const call = (method, params = {}) => new Promise(res => {
    const seq = ++id;
    const h = ev => {
      const m = JSON.parse(ev.data);
      if (m.id === seq) { ws.removeEventListener('message', h); res(m.result); }
    };
    ws.addEventListener('message', h);
    ws.send(JSON.stringify({ id: seq, method, params }));
  });
  await call('Page.enable');
  await call('Runtime.enable');
  await call('Page.navigate', { url: 'http://127.0.0.1:8952/?target=web&nohandoff=1&export=1' });
  await sleep(6000);
  console.log('page ready');

  const evalJS = async (expr) => {
    const r = await call('Runtime.evaluate', { expression: expr, returnByValue: true });
    return r && r.result ? r.result.value : null;
  };
  const snap = async (tag) => {
    const s = await evalJS(`(() => {
      const m = document.getElementById('modules');
      const h = document.getElementById('hud-layer');
      const p = document.querySelectorAll('.p3');
      return {
        t: Math.round(performance.now()),
        modOn: m.classList.contains('on'),
        modOp: getComputedStyle(m).opacity,
        p3: Array.from(p).map(e => getComputedStyle(e).opacity).join('|'),
        stageN: (document.getElementById('panels') || {}).childElementCount,
        stageTags: Array.from((document.getElementById('panels') || {children: []}).children || [])
          .map(e => (e.className || '') + ':' + getComputedStyle(e).opacity).join('|'),
        hudOn: h.classList.contains('on'),
        hudOp: getComputedStyle(h).opacity,
        hudInlineOp: h.style.opacity,
        hudTr: h.style.transition,
        entered: !!window.__bootEntered
      };
    })()`);
    console.log(tag, JSON.stringify(s));
  };

  await snap('before');
  // 24 秒后点 ENTER（与录制同样的路径）
  await sleep(18000);
  await snap('t-0');
  await evalJS(`document.getElementById('enter').click()`);
  await sleep(500);  await snap('t+0.5');
  await sleep(500);  await snap('t+1.0');
  await sleep(400);  await snap('t+1.4');
  await sleep(400);  await snap('t+1.8');
  await sleep(400);  await snap('t+2.2');
  await sleep(400);  await snap('t+2.6');
  await sleep(500);  await snap('t+3.1');
  await sleep(500);  await snap('t+3.6');
  await sleep(500);  await snap('t+4.1');
  await sleep(800);  await snap('t+4.9');
} catch (e) {
  console.log('ERR', String(e));
} finally {
  try { process.kill(0); } catch (e) {}
  await sleep(200);
  process.exit(0);
}

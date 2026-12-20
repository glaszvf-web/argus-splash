// 旋转归因探针：在反应堆阶段连抓三次，打印所有带 transform / animation 的元素，
// 以及视频的 currentTime，判断「转动」到底来自视频还是某个 CSS 图层。
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const PORT = 9341;
const profile = path.resolve('build/final/_chrome-profile-probe-' + Date.now());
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

const EXPR = `(function(){
  var out = {video:null, els:[]};
  var v = document.getElementById('reactor-vid');
  if (v) out.video = {cur:+v.currentTime.toFixed(2), paused:v.paused, rate:v.playbackRate,
    t:getComputedStyle(v).transform, loop:v.loop, src:v.currentSrc.split('/').pop(), op:getComputedStyle(v).opacity};
  document.querySelectorAll('body *').forEach(function(e){
    var cs = getComputedStyle(e);
    if (cs.display === 'none' || cs.opacity === '0') return;
    var tr = cs.transform, an = cs.animationName;
    var hasT = tr && tr !== 'none' && tr !== 'matrix(1, 0, 0, 1, 0, 0)';
    var hasA = an && an !== 'none';
    if (!hasT && !hasA) return;
    var box = e.getBoundingClientRect();
    if (box.width < 40 || box.height < 40) return;
    out.els.push({tag:e.tagName, id:e.id, cls:(e.className||'').toString().slice(0,36),
      tr:tr, an:an, w:Math.round(box.width), h:Math.round(box.height)});
  });
  return out;
})()`;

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
  await sleep(300);

  let prev = 0;
  for (const t of [3000, 4500, 6000]) {
    await sleep(t - prev); prev = t;
    const r = await call('Runtime.evaluate', { expression: EXPR, returnByValue: true });
    const v = r.result && r.result.value;
    console.log('=== t=' + t);
    console.log('VIDEO', JSON.stringify(v && v.video));
    for (const o of (v ? v.els : [])) console.log('  ', JSON.stringify(o));
  }
} catch (e) {
  console.log('FAIL', e.message);
} finally {
  try { spawn('taskkill', ['/PID', String(b.pid), '/T', '/F'], { stdio: 'ignore' }); } catch (e) {}
  await sleep(500);
  process.exit(0);
}

// 实时录屏导出（2026-11-20）
//
// 为什么要换掉逐帧那套：虚拟时钟 tick + captureScreenshot 一帧要 1.4 秒，
// 而且跑到 360 帧左右 CDP 就 unsettled 断连，52 秒的片根本跑不完。
// 这里让页面按真实时间自己跑（GPU 渲染、rAF 正常），再用 Page.startScreencast
// 边跑边抓帧。整片墙钟只要 53 秒。
//
// 用法：
//   node tools/record-live.mjs --out build/live/frames --sec 53
//
// 输出：frames/f00000.jpg ... + manifest.json（每帧的 CDP 时间戳，供 ffmpeg 重采样）

import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const args = Object.fromEntries(
  process.argv.slice(2).reduce((acc, cur, i, arr) => {
    if (cur.startsWith('--')) acc.push([cur.slice(2), arr[i + 1] && !arr[i + 1].startsWith('--') ? arr[i + 1] : true]);
    return acc;
  }, [])
);

const W = parseInt(args.w || '1600', 10);
const H = parseInt(args.h || '900', 10);
const SEC = parseFloat(args.sec || '53');
const OUT = path.resolve(args.out || 'build/live/frames');
const PORT = parseInt(args.port || '9334', 10);
// 2026-11-21：页面里的自动巡览不再由 export=1 驱动（实机带 export 看现场时
// 会手点一块之后又被自动巡览从头念一遍）。录制必须显式加 auto=1 才起巡览。
const URL_BASE = args.url || 'http://127.0.0.1:8952/?target=web&nohandoff=1&export=1&auto=1';
// auto tour 演完八屏后会停在 ENTER 按钮上不动（画面静止 → screencast 不再发帧），
// 所以这里要能在录制中途主动点一下。--click-at 给秒数。
const CLICK_AT = args['click-at'] ? parseFloat(args['click-at']) : 0;

const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';

fs.mkdirSync(OUT, { recursive: true });
for (const f of fs.readdirSync(OUT)) fs.unlinkSync(path.join(OUT, f));

const profile = path.resolve('build/final/_chrome-profile-live-' + PORT + '-' + Date.now());
fs.mkdirSync(profile, { recursive: true });

const edgeArgs = [
  '--remote-debugging-port=' + PORT,
  '--user-data-dir=' + profile,
  '--no-first-run', '--no-default-browser-check',
  '--hide-scrollbars', '--force-device-scale-factor=1',
  '--window-size=' + W + ',' + (H + 120),
  '--disable-background-timer-throttling',
  '--disable-backgrounding-occluded-windows',
  '--disable-renderer-backgrounding',
  '--disable-features=CalculateNativeWinOcclusion',
  'about:blank'
];
const browser = spawn(EDGE, edgeArgs, { stdio: 'ignore' });

async function waitPort(port) {
  for (let i = 0; i < 120; i++) {
    try {
      const r = await fetch(`http://127.0.0.1:${port}/json/version`);
      if (r.ok) return await r.json();
    } catch (e) {}
    await new Promise(r => setTimeout(r, 250));
  }
  throw new Error('devtools port not ready');
}

class CDP {
  constructor(ws) {
    this.ws = ws; this.id = 0; this.pending = new Map(); this.handlers = new Map();
    ws.onmessage = (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.id && this.pending.has(msg.id)) {
        const { res, rej } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) rej(new Error(JSON.stringify(msg.error))); else res(msg.result);
      } else if (msg.method && this.handlers.has(msg.method)) {
        this.handlers.get(msg.method).forEach(fn => fn(msg.params));
      }
    };
  }
  send(method, params = {}) {
    const id = ++this.id;
    return new Promise((res, rej) => {
      this.pending.set(id, { res, rej });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
  on(method, fn) {
    if (!this.handlers.has(method)) this.handlers.set(method, []);
    this.handlers.get(method).push(fn);
  }
}

let frames = 0;
const manifest = [];

// 事件监听必须在 startScreencast 之前注册，否则第一批帧会漏掉。
const onFrame = ({ data, metadata, sessionId }) => {
  const idx = frames++;
  const name = 'f' + String(idx).padStart(5, '0') + '.jpg';
  fs.writeFileSync(path.join(OUT, name), Buffer.from(data, 'base64'));
  manifest.push({ i: idx, t: metadata.timestamp });
  try { cdpRef.send('Page.screencastFrameAck', { sessionId }).catch(() => {}); } catch (e) {}
};
let cdpRef = null;

try {
  await waitPort(PORT);
  const targets = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
  const page = targets.find(t => t.type === 'page');
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  const cdp = new CDP(ws);
  cdpRef = cdp;
  cdp.on('Page.screencastFrame', onFrame);

  await cdp.send('Page.enable');
  await cdp.send('Runtime.enable');

  // 顺序很关键：先导航、把页面激活，再开投屏。
  // 反过来的话 startScreencast 会报 "Not attached to an active page"——
  // 页面还没真正挂上，投屏没有可投的对象。
  const loaded = new Promise(res => cdp.on('Page.loadEventFired', res));
  await cdp.send('Page.navigate', { url: URL_BASE }).catch(() => {});
  await cdp.send('Page.bringToFront').catch(() => {});
  await new Promise(r => setTimeout(r, 120));

  let started = false;
  for (let k = 0; k < 6 && !started; k++) {
    try {
      await cdp.send('Page.startScreencast', {
        /* quality 94 → 86：screencast 是在浏览器侧编码 JPEG 再走 CDP 传 base64，
           94 一帧要 25~35ms 编码，直接把采集上限卡在 35fps 上下，转场那几帧
           还会掉出 300~500ms 的空洞（成片看起来就是「卡一下」）。
           86 的体积差不多小一半，编码时间跟着降，采集能顶到 45fps 以上；
           源头多出来的 JPEG 噪点，最后 x264 crf18 这一道会磨掉大半。 */
        format: 'jpeg', quality: 86,
        maxWidth: W, maxHeight: H, everyNthFrame: 1
      });
      started = true;
    } catch (e) {
      await new Promise(r => setTimeout(r, 250));
    }
  }
  if (!started) throw new Error('startScreencast failed');
  await loaded.catch(() => {});
  console.log('recording', SEC, 's ...');
  if (CLICK_AT > 0) {
    setTimeout(async () => {
      try {
        const r = await cdp.send('Runtime.evaluate', {
          expression: "(function(){var b=document.getElementById('enter');if(!b)return 'no-btn';b.click();return 'clicked';})()",
          returnByValue: true
        });
        console.log('[rec] enter click at', CLICK_AT, '->', r.result && r.result.value);
      } catch (e) {
        console.log('[rec] enter click failed', e.message);
      }
    }, CLICK_AT * 1000);
  }

  await new Promise(r => setTimeout(r, SEC * 1000));
  await Promise.race([cdp.send('Page.stopScreencast').catch(() => {}), new Promise(r => setTimeout(r, 3000))]);

  fs.writeFileSync(path.join(OUT, '..', 'manifest.json'), JSON.stringify(manifest));
  console.log('DONE frames=' + frames);
} catch (e) {
  console.error('FAIL', e.message);
} finally {
  try {
    spawn('taskkill', ['/PID', String(browser.pid), '/T', '/F'], { stdio: 'ignore' });
  } catch (e) {}
  await new Promise(r => setTimeout(r, 600));
  process.exit(0);
}


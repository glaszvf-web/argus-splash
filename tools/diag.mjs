// 页面诊断：抓 JS 异常与 console 错误（星云构造期出错的排查工具）
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const PORT = 9337;
const profile = path.resolve('build/final/_chrome-profile-diag-' + Date.now());
fs.mkdirSync(profile, { recursive: true });
const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const b = spawn(EDGE, ['--remote-debugging-port=' + PORT, '--user-data-dir=' + profile,
  '--no-first-run', '--hide-scrollbars', '--window-size=1600,900', 'about:blank'], { stdio: 'ignore' });

async function waitPort(p) {
  for (let i = 0; i < 80; i++) {
    try { const r = await fetch(`http://127.0.0.1:${p}/json/version`); if (r.ok) return true; } catch (e) {}
    await new Promise(r => setTimeout(r, 250));
  }
  return false;
}

const logs = [];
try {
  await waitPort(PORT);
  const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
  const page = list.find(t => t.type === 'page');
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
  let id = 0;
  const send = (method, params = {}) => { ws.send(JSON.stringify({ id: ++id, method, params })); };
  ws.onmessage = (ev) => {
    const m = JSON.parse(ev.data);
    if (m.method === 'Runtime.exceptionThrown') {
      const d = m.params.exceptionDetails;
      logs.push('EXCEPTION: ' + (d.exception && d.exception.description || d.text));
    } else if (m.method === 'Runtime.consoleAPICalled' && (m.params.type === 'error' || m.params.type === 'warning')) {
      logs.push('CONSOLE ' + m.params.type + ': ' + m.params.args.map(a => a.value || a.description || '').join(' '));
    }
  };
  send('Runtime.enable');
  send('Page.enable');
  send('Page.navigate', { url: 'http://127.0.0.1:8952/?target=web&nohandoff=1&export=1' });
  await new Promise(r => setTimeout(r, 14000));
  const st = await new Promise(res => {
    const seq = ++id;
    ws.onmessage = (ev) => {
      const m = JSON.parse(ev.data);
      if (m.id === seq) res(m.result);
    };
    ws.send(JSON.stringify({ id: seq, method: 'Runtime.evaluate', params: { expression: 'typeof window.__nebulaRt', returnByValue: true } }));
  });
  console.log('nebulaRt:', JSON.stringify(st && st.result && st.result.value));
} catch (e) {
  console.log('DIAG FAIL', e.message);
} finally {
  console.log('--- logs ---');
  console.log(logs.slice(0, 20).join('\n') || '(none)');
  spawn('taskkill', ['/PID', String(b.pid), '/T', '/F'], { stdio: 'ignore' });
  setTimeout(() => process.exit(0), 600);
}

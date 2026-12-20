// AEMEATH 开屏 · 重启看门狗（node 版，2026-11-21）
//
// 为什么用 node 写：PowerShell 5.1 读无 BOM 的 UTF-8 脚本会把中文当 ANSI，
// 之前那版 ps1 就是这么挂的（计划任务 Last Result 1）。node 读 UTF-8 没这个坑。
//
// 流程：杀掉当前 web 宿主 → 用同一份 bin.js 起新实例（端口交给系统挑）
//      → 从它的输出里抓 token 地址 → 写 last-url.txt → 拉首页验注入 → 落结果文件。
// 任何一步失败：把插件从 profile 摘掉再重启一次，绝不把人关在门外。

import { spawn, execFileSync } from 'node:child_process'
import fs from 'node:fs'

const LOG = 'E:\\Aemeath\\projects\\jarvis-splash\\plugin\\.verify-result.txt'
const URL_FILE = 'E:\\21289\\DSH\\launcher\\last-url.txt'
const PID_FILE = 'E:\\21289\\DSH\\launcher\\web-run.pid'
const OUT = 'E:\\21289\\DSH\\launcher\\web-run.log'
const ERR = 'E:\\21289\\DSH\\launcher\\web-run.err.log'
const NODE = 'C:\\Program Files\\nodejs\\node.exe'
const BIN = 'E:\\21289\\DSH\\runtime-0.2.2-rc.5\\node_modules\\@deepseek-ai\\dsh\\lib\\bin.js'
const DSH_DIR = 'E:\\21289\\DSH'
const PROFILE = 'C:\\Users\\21289\\.dsh\\profiles\\web\\package.json'
const DEFAULT_PORT = 55755

const lines = []
const say = (text) => { lines.push(String(text)) }
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const flush = () => {
  try { fs.writeFileSync(LOG, lines.join('\n') + '\n', 'utf8') } catch (error) { /* noop */ }
}

function portOwner(port) {
  try {
    const out = execFileSync('powershell.exe', ['-NoProfile', '-Command',
      '$c=Get-NetTCPConnection -LocalPort ' + port + ' -State Listen -ErrorAction SilentlyContinue | Select-Object -First 1; if($c){$c.OwningProcess}'
    ], { encoding: 'utf8', timeout: 15000 })
    const pid = parseInt(String(out).trim(), 10)
    return Number.isFinite(pid) ? pid : 0
  } catch (error) {
    return 0
  }
}

function killPid(pid) {
  if (!pid) return
  try { execFileSync('taskkill.exe', ['/PID', String(pid), '/F', '/T'], { timeout: 15000 }) } catch (error) { /* noop */ }
}

function readToken(port) {
  const pattern = new RegExp('http://127\\.0\\.0\\.1:' + port + '/\\?token=\\S+')
  for (const file of [OUT, ERR]) {
    if (!fs.existsSync(file)) continue
    const text = fs.readFileSync(file, 'utf8')
    const hit = text.match(pattern)
    if (hit) return hit[0]
  }
  return ''
}

async function startHost() {
  fs.writeFileSync(OUT, '', 'utf8')
  fs.writeFileSync(ERR, '', 'utf8')
  // stdio 必须接文件句柄：token 是从它的输出里抓的，ignore 就抓不到了
  const outFd = fs.openSync(OUT, 'w')
  const errFd = fs.openSync(ERR, 'w')
  const child = spawn(NODE, ['"' + BIN + '"', 'web', '--no-open', '--port', '0'], {
    cwd: DSH_DIR,
    detached: true,
    stdio: ['ignore', outFd, errFd],
    windowsHide: true
  })
  child.unref()
  try { fs.closeSync(outFd); fs.closeSync(errFd) } catch (error) { /* noop */ }

  let url = ''
  let port = 0
  for (let i = 0; i < 160; i++) {
    await wait(500)
    if (fs.existsSync(OUT)) {
      const text = fs.readFileSync(OUT, 'utf8') + (fs.existsSync(ERR) ? fs.readFileSync(ERR, 'utf8') : '')
      const hit = text.match(/http:\/\/127\.0\.0\.1:(\d+)\/\?token=\S+/)
      if (hit) {
        url = hit[0]
        port = parseInt(hit[1], 10)
        break
      }
    }
  }
  return { url, port, pid: child.pid }
}

async function main() {
  say('=== jarvis watchdog ' + new Date().toISOString() + ' ===')

  // 1) 停旧实例
  const oldPid = portOwner(DEFAULT_PORT) || (fs.existsSync(PID_FILE) ? parseInt(fs.readFileSync(PID_FILE, 'utf8').trim(), 10) : 0)
  say('old pid=' + oldPid)
  killPid(oldPid)
  await wait(4000)

  // 2) 起新实例
  const started = await startHost()
  say('new url=' + (started.url || '(none)'))
  say('new pid=' + started.pid)

  if (!started.url) {
    say('START FAILED -> 摘插件重试')
    try { removePlugin() } catch (error) { say('remove failed: ' + error.message) }
    const second = await startHost()
    say('after rollback url=' + (second.url || '(none)'))
    flush()
    return
  }

  fs.writeFileSync(URL_FILE, started.url + '\n', 'utf8')
  fs.writeFileSync(PID_FILE, String(started.pid), 'utf8')

  // 3) 验注入
  try {
    const response = await fetch(started.url, { redirect: 'manual' })
    const html = await response.text()
    say('status=' + response.status)
    say('index_bytes=' + html.length)
    say('has_djs_stage=' + html.includes('djs-stage'))
    say('has_jarvis_splash=' + html.includes('jarvis-splash'))
    say('has_djs_critical=' + html.includes('djs-critical'))
    say('has_djs_boot=' + html.includes('djs-boot'))
  } catch (error) {
    say('fetch index failed: ' + error.message)
  }

  // 4) 静态路由
  try {
    const staticRes = await fetch('http://127.0.0.1:' + started.port + '/jarvis-splash/index.html')
    say('static_index=' + staticRes.status)
  } catch (error) {
    say('static fetch failed: ' + error.message)
  }

  // 5) 打开浏览器
  try { execFileSync('cmd.exe', ['/c', 'start', '', started.url], { timeout: 10000 }) } catch (error) { /* noop */ }

  flush()
}

function removePlugin() {
  const pkg = JSON.parse(fs.readFileSync(PROFILE, 'utf8'))
  delete pkg.dependencies['dsh-jarvis-splash']
  const bundles = pkg.dsh.profile.bundles
  const at = bundles.indexOf('dsh-jarvis-splash')
  if (at !== -1) bundles.splice(at, 1)
  fs.writeFileSync(PROFILE, JSON.stringify(pkg, null, 2) + '\n', 'utf8')
  lines.push('plugin removed from profile')
}

main().catch((error) => {
  lines.push('FATAL: ' + (error && error.stack ? error.stack : String(error)))
  flush()
})

// AEMEATH 开屏 · 启动器（node 版，2026-11-22 重做）
//
// 为什么用 node 而不是 ps1：PowerShell 5.1 读无 BOM 的 UTF-8 脚本会把中文读成乱码，
// 这个坑今晚已经踩过一次（计划任务 Last Result 1）。node 读 UTF-8 没这个问题。
//
// 它做的事：
//   1) 确认 DSH 网页端活着（读 last-url.txt，只验首跳状态码，不跟随跳转）
//   2) 不活就调官方 start-dsh-web.ps1 -NoBrowser 把它拉起来
//   3) 用默认浏览器打开那个地址 —— DSH 页面里的 dsh-jarvis-splash 插件会演开屏
//
// 为什么不走 8955 那套独立页面：那样会「外部开屏演一遍 → 跳转 → 插件开屏再演一遍」，
// 双重。8965 那套保留但闲置，见 deploy/README.md。
//
//   node open-jarvis.mjs            打开网页端
//   node open-jarvis.mjs --desktop  拉起 DeepSeek Harness 桌面端

import { execFileSync } from 'node:child_process'
import fs from 'node:fs'

const URL_FILE = 'E:\\21289\\DSH\\launcher\\last-url.txt'
const START_WEB = 'E:\\21289\\DSH\\launcher\\start-dsh-web.ps1'
const DESKTOP_EXE = 'C:\\Users\\21289\\AppData\\Local\\Programs\\DeepSeek Harness\\DeepSeek Harness.exe'
const DESKTOP_PROC = 'DeepSeek Harness'

const wantDesktop = process.argv.includes('--desktop')
const noOpen = process.argv.includes('--no-open')
const say = (s) => console.log('[开屏] ' + s)
const wait = (ms) => new Promise((r) => setTimeout(r, ms))

function readUrl() {
  try {
    return fs.readFileSync(URL_FILE, 'utf8').trim()
  } catch (e) {
    return ''
  }
}

async function urlOk(u) {
  if (!u) return false
  try {
    // redirect: 'manual' —— 跟了会拿到假 401（303 之后要带 cookie）
    const res = await fetch(u, { redirect: 'manual' })
    return [200, 302, 303].includes(res.status)
  } catch (e) {
    return false
  }
}

function openUrl(u) {
  execFileSync('cmd.exe', ['/c', 'start', '', u], { timeout: 10000 })
}

function desktopRunning() {
  try {
    const out = execFileSync('powershell.exe', ['-NoProfile', '-Command',
      '$p = Get-Process -Name "' + DESKTOP_PROC + '" -ErrorAction SilentlyContinue | Where-Object { $_.MainWindowHandle -ne 0 } | Select-Object -First 1; if ($p) { "yes" } else { "no" }'
    ], { encoding: 'utf8', timeout: 15000 })
    return String(out).trim() === 'yes'
  } catch (e) {
    return false
  }
}

async function main() {
  if (wantDesktop) {
    if (desktopRunning()) {
      say('桌面端已经在跑，切到前台')
      try {
        execFileSync('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File',
          'E:\\21289\\通用AI插件技能资产包\\packages\\jarvis-splash-generic\\boot\\focus.ps1',
          '-ProcName', DESKTOP_PROC], { timeout: 15000 })
      } catch (e) { /* noop */ }
      return
    }
    say('拉起桌面端（首次启动约 50 秒，期间窗口可能先空白）')
    try {
      const { spawn } = await import('node:child_process')
      const child = spawn(DESKTOP_EXE, [], { detached: true, stdio: 'ignore', env: { ...process.env, ELECTRON_RUN_AS_NODE: undefined } })
      child.unref()
    } catch (e) {
      say('拉起失败：' + e.message)
    }
    return
  }

  let u = readUrl()
  say('检查 DSH 网页端...')
  if (!(await urlOk(u))) {
    say('没跑或地址过期，先拉起来（十几秒）...')
    try {
      execFileSync('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', START_WEB, '-NoBrowser'],
        { timeout: 200000, stdio: 'ignore' })
    } catch (e) { /* noop */ }
    for (let i = 0; i < 40; i++) {
      await wait(1500)
      u = readUrl()
      if (await urlOk(u)) break
    }
  }
  if (!(await urlOk(u))) {
    say('网页端没起来。双击「DSH-急救」再来，或跑 node E:\\21289\\DSH\\tools\\dsh-rescue.mjs')
    return
  }
  say('打开：' + u.replace(/token=[^&]+/, 'token=***'))
  if (noOpen) { say('--no-open：只验证，没真开浏览器'); return }
  openUrl(u)
}

main().catch((e) => {
  console.log('[开屏] 出错：' + (e && e.stack ? e.stack : String(e)))
})

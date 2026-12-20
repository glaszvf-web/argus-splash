/**
 * dsh-jarvis-splash — 宿主半侧（2026-11-21）

 * 把 AEMEATH 三阶段开屏（反应堆点火 → 白光穿越 → 丝带星云 + 八屏点读 → 战甲 HUD）
 * 装进 DSH 页面。原始资产是「通用宿主版」插件包，这一版只换了"怎么进页面"这一步，
 * 动画、音频、粒子、文案一个字没动。
 *
 * ── 为什么是 iframe ────────────────────────────────────────────────
 * 那个页面是 15 万字符的完整文档，样式直接写 `html, body { margin:0; background:#000 }`，
 * 拆开注入会把 DSH 自己的界面一起染黑。iframe 天然隔离，而且资源全是相对路径，
 * 放进 /jarvis-splash/ 前缀下就都解析对了，一行都不用改。
 * 代价是多一层合成，换的是零污染。
 *
 * ── 首帧（能不能"无缝"的分界线）────────────────────────────────────
 * DSH 在任何 client 插件实例化之前就用 shell 画出了自己的启动卡，所以遮罩必须更早：
 * 用纯 CSS（`html.djs-boot::before`），style 行一解析就上玻璃，不需要 DOM、不需要等 JS。
 * iframe 在它下面加载，load 完再淡入 —— 黑对黑，看不到切换的那一帧。
 *
 * ── 交接 ──────────────────────────────────────────────────────────
 * iframe 里跑的是 `?target=inline`：演完不跳转、不拉窗口，只给父窗口发一句
 * `postMessage({type:'jarvis-splash-done'})`。这里收到后淡出、摘 iframe、撤类，
 * 露出下面**早就渲染好**的真界面 —— 页面从头到尾没换过，所以零白屏。
 *
 * 降级：任何一步失败（iframe 20s 没 load、宿主没有 webServer）都退回普通启动，
 * 不会把用户关在一片黑里。
 *
 * @module dsh-jarvis-splash
 */

import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const PACKAGE_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const WEB_ROOT = path.join(PACKAGE_ROOT, 'web')
const ROUTE = '/jarvis-splash'

export const name = 'jarvis-splash'
export const inject = ['webServer']

/** 首帧遮罩与舞台。全部纯 CSS，不依赖 DOM 或 JS。 */
const CRITICAL_CSS = [
  'html.djs-boot{background:#03060b;}',
  // z-index 必须压过其他首屏插件的 2147483000（startup-screen / boot-animation 都写这个数），
  // 否则舞台在下面自己播完，观众只看到后半段 —— 2026-11-21 22:5x 就是这么丢的第一阶段。
  'html.djs-boot::before{content:"";position:fixed;inset:0;background:#03060b;z-index:2147483500;pointer-events:none;}',
  '#djs-stage{position:fixed;inset:0;display:block;width:100%;height:100%;border:0;background:#03060b;',
  'z-index:2147483501;opacity:0;transition:opacity .3s ease;}',
  '#djs-stage.djs-in{opacity:1;}',
  '#djs-stage.djs-out{opacity:0;transition:opacity .8s ease;}',
  // 预热画面（2026-11-21 23:3x 改）：宿主自己那七十个插件跑完要十几秒，台下不能是一片死黑。
  // 用 html 的伪元素画字 + 呼吸，CSS 一解析就上屏 —— 不用等 body 解析出 DOM 节点。
  'html.djs-boot::after{content:"AEMEATH  ·  正在接入";position:fixed;inset:0;display:flex;',
  'align-items:center;justify-content:center;color:rgba(110,231,255,.78);',
  'font:600 12px/1.9 Consolas,"SF Mono",monospace;letter-spacing:.42em;',
  'background:radial-gradient(60% 50% at 50% 46%,rgba(10,21,34,.94) 0%,rgba(3,6,11,.97) 72%);',
  'z-index:2147483500;pointer-events:none;animation:djsBreath 1.6s ease-in-out infinite;}',
  '@keyframes djsBreath{0%,100%{opacity:.5}50%{opacity:1}}',
  // 跳过：极低调的角标，不靠颜色抢画面，鼠标压上去才亮
  '#djs-skip{position:fixed;right:16px;bottom:14px;z-index:2147483502;padding:6px 12px;',
  'border:1px solid rgba(110,231,255,.16);border-radius:999px;background:rgba(3,6,11,.3);',
  'color:rgba(207,239,255,.3);font:11px/1 Consolas,monospace;letter-spacing:.28em;cursor:pointer;',
  'opacity:.38;transition:opacity .25s ease,color .25s ease,border-color .25s ease;}',
  '#djs-skip:hover{opacity:1;color:rgba(207,239,255,.95);border-color:rgba(110,231,255,.7);}'
].join('')

/**
 * 早脚本：首帧前把遮罩挂到 html 上。
 *
 * 两个开关（2026-11-21 加，治"页面里一刷新就重播"）：
 *   · sessionStorage 里有 djs-at 就跳过 —— 同一标签页刷新不再播，关掉标签页再开才重播；
 *   · `?jarvis=1` 强制播、`?jarvis=0` 强制跳过，调试用（DSH 会在加载后清掉 location.search，
 *     所以这里 query 和 hash 一起看，`#jarvis=0` 也认）。
 * 8 秒兜底不变：主 bootstrap 没跑起来也不能让人一直对着黑屏。
 */
const EARLY_JS = '(function(){var h=document.documentElement,q=location.search+location.hash;' +
  'if(/[?&#]jarvis=0/.test(q)){h.setAttribute("data-djs-skip","1");return}' +
  'if(!/[?&#]jarvis=1/.test(q)){try{if(sessionStorage.getItem("djs-at")){h.setAttribute("data-djs-skip","1");return}}catch(e){}}' +
  'h.classList.add("djs-boot");' +
  'setTimeout(function(){if(!window.__djsStarted){h.classList.remove("djs-boot")}},8000)})()'

/**
 * 主 bootstrap。
 *
 * 2026-11-21 23:2x 重写，治两件事：
 *
 *   ① 黑屏十几秒。以前等 iframe 的 `load` 才淡入 —— 那要等全部子资源（1.2MB three.js、
 *      1.8MB 视频、十几条音轨、八块屏的图）。现在页面自己在脚本跑到时间轴之前喊一句
 *      `jarvis-ifr-ready`，这里收到就露脸；6 秒还没喊就兜底露。台下的预热层一直在呼吸，
 *      所以"等待"有东西看，不是死黑。
 *
 *   ② 第二次打开直接跳第二阶段。iframe 一解析就开播，而父窗口要等 load 才显示 ——
 *      这段时间动画白跑，露脸时已经在半路上。现在两头对表：页面喊 ready 才淡入，
 *      淡入的同时发 `jarvis-splash-start`，动画从零开始，和画面同一刻。
 *
 * 跳过分支：EARLY_JS 判定"这个标签页已经播过"时，把 iframe、预热层、SKIP 一起摘掉。
 */
const BOOTSTRAP_JS = [
  '(function(){',
  'var doc=document,h=doc.documentElement,ID="djs-stage",done=false;',
  'if(window.__djsStarted)return;window.__djsStarted=true;',
  'function remember(){try{sessionStorage.setItem("djs-at",String(Date.now()))}catch(e){}}',
  'function tell(msg){var el=doc.getElementById(ID);try{if(el&&el.contentWindow)el.contentWindow.postMessage(msg,"*")}catch(e){}}',
  'function drop(id){var n=doc.getElementById(id);if(n&&n.parentNode)n.parentNode.removeChild(n)}',
  'function teardown(){',
  'drop(ID);drop("djs-warm");drop("djs-skip");',
  'h.classList.remove("djs-boot");',
  'drop("djs-critical");',
  '}',
  'function finish(){',
  'if(done)return;done=true;',
  'remember();',
  'tell({type:"jarvis-splash-skip"});',
  'var el=doc.getElementById(ID);',
  'if(el){el.classList.remove("djs-in");el.classList.add("djs-out")}',
  'setTimeout(teardown,900);',
  '}',
  'function reveal(){',
  'var el=doc.getElementById(ID);if(!el)return;',
  'if(el.classList.contains("djs-in"))return;',
  'el.classList.add("djs-in");',
  'tell({type:"jarvis-splash-start"});',
  'tell({type:"jarvis-splash-unlock"});',
  '}',
  'function mk(tag,id,attrs){var n=doc.createElement(tag);n.id=id;if(attrs){for(var k in attrs){n.setAttribute(k,attrs[k])}}return n}',
  'function start(){',
  'if(h.getAttribute("data-djs-skip")==="1"){teardown();return}',
  'var el=doc.getElementById(ID);',
  // 2026-11-22 00:3x：桌面端不跑 tapIndex（dsh-desktop-host 拿 inject 表自己拼 HTML），
  // 所以 iframe 和 SKIP 都得能在客户端现建。网页端已有静态节点时这里不重复建。
  'if(!el){',
  'el=mk("iframe",ID,{"src":"' + ROUTE + '/index.html?target=inline","title":"AEMEATH 开屏","allow":"autoplay","aria-hidden":"true"});',
  'doc.body.appendChild(el);',
  '}',
  'var sk=doc.getElementById("djs-skip");',
  'if(!sk){sk=mk("button","djs-skip",{"type":"button","title":"跳过开屏（Esc）"});sk.textContent="SKIP";doc.body.appendChild(sk);}',
  'sk.addEventListener("click",function(e){if(e)e.preventDefault();finish()});',
  'var guard=setTimeout(reveal,6000);',
  'window.addEventListener("message",function(ev){',
  'if(!ev||!ev.data)return;',
  'var t=ev.data.type;',
  'if(t==="jarvis-ifr-ready"){clearTimeout(guard);reveal()}',
  'else if(t==="jarvis-splash-done")finish();',
  '});',
  'el.addEventListener("load",function(){clearTimeout(guard);reveal()},{once:true});',
  '}',
  // ESC 随时能跳出开屏
  'window.addEventListener("keydown",function(e){',
  'if(e&&(e.key==="Escape"||e.keyCode===27))finish();',
  '});',
  // 硬兜底：已淡入但始终没发 done（脚本卡住/人走神），4 分钟后无条件放行
  'setTimeout(finish,240000);',
  'if(doc.readyState==="loading"){doc.addEventListener("DOMContentLoaded",start)}else{start()}',
  '})()'
].join('')

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.mp3': 'audio/mpeg',
  '.m4a': 'audio/mp4',
  '.mp4': 'video/mp4',
  '.wav': 'audio/wav',
  '.woff2': 'font/woff2',
  '.hdr': 'application/octet-stream'
}

/** 把 /jarvis-splash/<相对路径> 映射到 web/ 目录，越界一律 403。 */
function serveStatic(request, response) {
  const urlPath = (request.url || '/').split('?')[0]
  let rel = urlPath.slice(ROUTE.length) || '/'
  try {
    rel = decodeURIComponent(rel)
  } catch (error) {
    rel = '/'
  }
  if (rel === '/' || rel === '') rel = '/index.html'
  const file = path.normalize(path.join(WEB_ROOT, rel))
  if (!file.startsWith(WEB_ROOT)) {
    response.writeHead(403, { 'content-type': 'text/plain; charset=utf-8' })
    response.end('forbidden')
    return
  }
  let stat = null
  try {
    stat = fs.statSync(file)
  } catch (error) {
    stat = null
  }
  if (stat === null || !stat.isFile()) {
    response.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' })
    response.end('not found')
    return
  }
  const ext = path.extname(file).toLowerCase()
  // 2026-11-21 23:3x：以前这里一律 no-store，结果每次开屏都要重下 three.js 1.2MB、
  // 反应堆视频 1.8MB、十几条音轨 —— 本地也会被解析和 IO 拖出十几秒。
  // 现在只有 index.html 不缓存（改完刷新立刻能看到），静态资源给一天。
  const isHtml = ext === '.html'
  response.writeHead(200, {
    'content-type': TYPES[ext] || 'application/octet-stream',
    'cache-control': isHtml
      ? 'no-store, no-cache, must-revalidate, max-age=0'
      : 'public, max-age=86400',
    'content-length': stat.size
  })
  fs.createReadStream(file).pipe(response)
}

/**
 * 把舞台注入每一个 index 响应。
 * @param ctx - 插件上下文
 */
export function apply(ctx) {
  const disposers = []

  disposers.push(ctx.webServer.register({
    kind: 'prefix',
    path: ROUTE,
    handler: serveStatic
  }))

  // 2026-11-22 00:3x：桌面端（dsh-desktop-host）根本不跑 tapIndex —— 它把
  // collectIndexInjections() 的表交给 Electron 主进程自己拼 HTML，所以 tapIndex
  // 永远不执行。同一套东西必须也从 index-inject 事件推一份，两端才都在。
  // 两边同时命中时靠 iframe / SKIP 的"没有才建"幂等，重复推不会双开。
  ctx.on('webserver/index-inject', (table) => {
    try {
      table.push({ kind: 'style', text: CRITICAL_CSS })
      table.push({ kind: 'script', placement: 'head', text: EARLY_JS })
      table.push({ kind: 'script', placement: 'head', text: BOOTSTRAP_JS })
    } catch (error) {
      /* 可选通道：推失败也不能把宿主带崩 */
    }
  })

  disposers.push(ctx.webServer.tapIndex((html) => {
    // 幂等：已经注入过就原样返回
    if (!html || html.indexOf('id="djs-stage"') !== -1) return html
    if (!fs.existsSync(path.join(WEB_ROOT, 'index.html'))) {
      // 资产没跟着装上来：宁可不开屏，也不要注入一个 404 的 iframe
      return html
    }
    const head = '<style id="djs-critical">' + CRITICAL_CSS + '</style>' +
      '<script>' + EARLY_JS + '</script>'
    const body = '<iframe id="djs-stage" src="' + ROUTE + '/index.html?target=inline" ' +
      'title="AEMEATH 开屏" allow="autoplay" aria-hidden="true"></iframe>' +
      // 跳过：极低调的角标，不抢画面；按 ESC 也行
      '<button id="djs-skip" type="button" title="跳过开屏（Esc）">SKIP</button>' +
      '<script>' + BOOTSTRAP_JS + '</script>'

    let out = html
    if (out.indexOf('</head>') !== -1) out = out.replace('</head>', head + '</head>')
    else out = head + out
    if (/<body([^>]*)>/i.test(out)) {
      out = out.replace(/<body([^>]*)>/i, '<body$1>' + body)
    } else {
      out = body + out
    }
    return out
  }))

  ctx.effect(() => () => {
    for (const dispose of disposers) {
      try {
        dispose()
      } catch (error) {
        /* noop */
      }
    }
  })
}

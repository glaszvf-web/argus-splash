// 把「八屏自适应重排」补丁打进插件包（2026-11-22）
//
// 为什么不能直接拿 src 覆盖包内 index.html：
// 包里的那份还有打包期加的东西 —— __BOOT_CFG 注入读取、applyBrand、HOST_NAME、
// TARGET 三级回退；ChatGPT 版还多了中央粒子的「掩膜筛点」改造。
// 直接覆盖会把这两类改动一起抹掉。所以只做定点替换，锚点挑的是三段稳定注释。
//
// 幂等：文件里已经出现 fitStage 就跳过，不重复插入。
//
// 用法：node tools/patch-layout-autofit.mjs

import fs from 'node:fs';
import path from 'node:path';

const PKGS = [
  // DSH 插件版：网页端和桌面端的 profile 都 link 到这一份，两端一起吃到
  'E:/Aemeath/projects/jarvis-splash/plugin/web/index.html',
  'E:/21289/通用AI插件技能资产包/packages/jarvis-splash-generic/boot/index.html',
  'E:/21289/通用AI插件技能资产包/packages/jarvis-splash-chatgpt/boot/index.html'
];

const A_OLD = `  ];

  // 八块面板既是装饰也是按钮：点一块，它自己点亮并播这个模块的英文简报`;

const A_NEW = `  ];

  // ---- 八屏锚点表（2026-11-22 修全屏错位）--------------------------------
  // defs 里的 x/y 是「页面打开那一刻」用当时的 innerWidth/innerHeight 算死的绝对值。
  // 播到第二阶段再按 F11 进全屏，窗口变大了，坐标却还停在旧窗口的像素上：
  // 八块屏全挤在中间偏左，右侧空出一大片黑，看着像"卡在弹出时的位置"。
  // 这里给每块屏补一份锚点：左侧只认左边距，右侧认「距右边多少」，纵向认屏高百分比。
  // 初始与 resize 都走同一个 computeXY，两边不会再分叉。
  var ANC = {
    brief_01: { ax: 'l', xo: 34,  fy: 0.075 },
    brief_02: { ax: 'l', xo: 66,  fy: 0.300 },
    brief_03: { ax: 'l', xo: 26,  fy: 0.540 },
    brief_04: { ax: 'l', xo: 58,  fy: 0.815 },
    brief_05: { ax: 'r', xo: 390, fy: 0.070 },
    brief_06: { ax: 'r', xo: 330, fy: 0.355 },
    brief_07: { ax: 'r', xo: 370, fy: 0.585 },
    brief_08: { ax: 'r', xo: 340, fy: 0.798 }
  };
  function computeXY(d, w, h) {
    var a = ANC[d.key] || { ax: 'l', xo: d.x, fy: 0.5 };
    return { x: (a.ax === 'r' ? w - a.xo : a.xo), y: h * a.fy };
  }

  // 八块面板既是装饰也是按钮：点一块，它自己点亮并播这个模块的英文简报`;

const B_OLD = `    stage.appendChild(el);
    panelEls.push(el);
`;
const B_NEW = `    stage.appendChild(el);
    panelEls.push(el);
    d.el = el;                      // 留给 relayout 改 left/top
`;

const C_OLD = `    svg.appendChild(path);
    var dot = document.createElementNS(NS, 'circle');
    dot.setAttribute('cx', sx); dot.setAttribute('cy', sy); dot.setAttribute('r', '2.2');
    dot.setAttribute('fill', 'rgba(140,235,255,0.55)');
    svg.appendChild(dot);
  });

  // ---- 星云 ----`;

const C_NEW = `    svg.appendChild(path);
    d.path = path;
    var dot = document.createElementNS(NS, 'circle');
    dot.setAttribute('cx', sx); dot.setAttribute('cy', sy); dot.setAttribute('r', '2.2');
    dot.setAttribute('fill', 'rgba(140,235,255,0.55)');
    svg.appendChild(dot);
    d.dot = dot;
  });

  // ---- 窗口尺寸变化 → 重排八屏与连线 -------------------------------------
  // 进全屏/退全屏、拖窗口、缩放，都走这里。面板尺寸不变，只重算坐标；
  // 连线是 SVG path，得按新圆心与新锚点重画一遍，不然引线会指向旧位置。
  //
  // 第二层问题（2026-11-22 补）：面板尺寸是死的（270~360px），窗口一缩到
  // 1024×700，两列纵向就互相压住了 —— 光重算坐标治不了这个，得整体缩。
  // 所以先算一个只缩不放的 k：k = min(1, W/900, H/820)。
  // 820 是实测出来的「四块屏 + 间隙不打架」的最小高度，900 是两列不撞的最小宽。
  // 布局跑在虚拟坐标系 (VW,VH) = (W/k, H/k) 上，再把整层 scale(k) 回去；
  // k 恒 ≤1，1920×1080 与 2560×1440 下 k 都是 1，已验收的观感一点不动。
  var VW = W, VH = H;
  function fitStage() {
    var k = Math.min(1, window.innerWidth / 900, window.innerHeight / 820);
    if (!isFinite(k) || k <= 0) k = 1;
    VW = window.innerWidth / k;
    VH = window.innerHeight / k;
    var tf = k === 1 ? '' : 'scale(' + (+k.toFixed(4)) + ')';
    stage.style.transformOrigin = '0 0';
    stage.style.transform = tf;
    stage.style.width = VW + 'px';
    stage.style.height = VH + 'px';
    svg.style.transformOrigin = '0 0';
    svg.style.transform = tf;
    svg.style.width = VW + 'px';
    svg.style.height = VH + 'px';
  }
  function relayout() {
    fitStage();
    W = VW; H = VH;
    cx = W / 2; cy = H / 2;
    defs.forEach(function (d) {
      var p = computeXY(d, W, H);
      d.x = p.x; d.y = p.y;
      if (d.el) { d.el.style.left = p.x + 'px'; d.el.style.top = p.y + 'px'; }
      if (d.path && d.dot) {
        var onLeft = p.x + d.w < W / 2;
        var sy = p.y + d.h / 2;
        var sx = onLeft ? p.x + d.w : p.x;
        var midX = (sx + cx) / 2;
        d.path.setAttribute('d', 'M ' + cx + ' ' + cy + ' L ' + midX + ' ' + cy + ' L ' + midX + ' ' + sy + ' L ' + sx + ' ' + sy);
        d.dot.setAttribute('cx', sx); d.dot.setAttribute('cy', sy);
      }
    });
  }
  window.__relayoutPanels = relayout;
  relayout();   // 首帧也走同一条路径：初始布局与 resize 后布局不会再分叉
  var relayoutTimer = 0;
  function onViewportChange() {
    clearTimeout(relayoutTimer);
    relayoutTimer = setTimeout(relayout, 120);   // 去抖：全屏动画期间会连发多次 resize
  }
  window.addEventListener('resize', onViewportChange);
  window.addEventListener('orientationchange', onViewportChange);
  document.addEventListener('fullscreenchange', onViewportChange);
  document.addEventListener('webkitfullscreenchange', onViewportChange);
  if (window.visualViewport) window.visualViewport.addEventListener('resize', onViewportChange);
  // 兜底：有些宿主（Electron/HiDPI 全屏、CDP 视口模拟）不派 window.resize，只改元素盒子。
  // 观察 #app 而不是 #panels —— #panels 的宽高由我们自己写成固定值，
  // 它自己不会因为窗口变化而变，观察它等于什么都没观察。
  if (window.ResizeObserver) {
    try { new ResizeObserver(onViewportChange).observe(document.getElementById('app') || stage); } catch (e) {}
  }
  // 兜底 2：500ms 比对一次 innerWidth/innerHeight。
  // 全屏切换、拖拽缩放正常都会派 resize，这条只是防「宿主悄悄改视口却不派事件」，
  // 只做两次整数比较，开销可以忽略。
  var lastVW = window.innerWidth, lastVH = window.innerHeight;
  setInterval(function () {
    if (window.innerWidth !== lastVW || window.innerHeight !== lastVH) {
      lastVW = window.innerWidth; lastVH = window.innerHeight;
      onViewportChange();
    }
  }, 500);

  // ---- 星云 ----`;

let failed = 0;
for (const p of PKGS) {
  if (!fs.existsSync(p)) { console.log('SKIP 不存在:', p); failed++; continue; }
  const raw = fs.readFileSync(p, 'utf8');
  const crlf = raw.includes('\r\n');
  let s = raw.replace(/\r\n/g, '\n');   // 包里的 html 是 CRLF，锚点按 LF 写，先归一
  if (s.includes('function fitStage')) { console.log('SKIP 已打过:', path.basename(path.dirname(path.dirname(p)))); continue; }
  const hits = [];
  for (const [name, oldS, newS] of [['ANC', A_OLD, A_NEW], ['el', B_OLD, B_NEW], ['relayout', C_OLD, C_NEW]]) {
    if (!s.includes(oldS)) { hits.push(name + ':MISS'); continue; }
    s = s.replace(oldS, newS);
    hits.push(name + ':OK');
  }
  fs.writeFileSync(p, crlf ? s.replace(/\n/g, '\r\n') : s, 'utf8');
  console.log(path.basename(path.dirname(path.dirname(p)), ) + '  ' + hits.join(' '));
  if (hits.some(h => h.endsWith('MISS'))) failed++;
}

console.log(failed ? 'PATCH FAILED' : 'PATCH OK');
process.exit(failed ? 1 : 0);


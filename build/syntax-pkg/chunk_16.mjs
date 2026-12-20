
(function () {
  var W = window.innerWidth, H = window.innerHeight;
  var stage = document.getElementById('panels');
  var svg = document.getElementById('links');
  var NS = 'http://www.w3.org/2000/svg';
  var cx = W / 2, cy = H / 2;

  // 八块面板本身就是那八个可点读按钮 —— 参考片里它们既是信息屏也是交互件。
  // key 与 brief_01..08 一一对应；顺序照视频字幕走：简报/反应堆/温度/日志/雷达/航向/通信/工作台
  //
  // 尺寸与坐标（2026-11-18 重排）：拆三段原版参考动画后发现，我们的八块宽度几乎
  // 一样（300~330）、横坐标只有 40/56 两档，看着像仪表盘。参考片是大中小混排、
  // 横坐标也不齐。改完宽度 270~360、高度 124~205、x 在四档之间跳，仍保证不重叠：
  //   左列 34→01 底 207 / 66→02 顶 227 | 02 底 359 / 26→03 顶 413 | 03 底 589 / 58→04 顶 618
  //   右列 53→05 底 258 / 269→06 顶 | 06 底 386 / 443→07 顶 | 07 底 601 / 610→08 顶 610
  var defs = [
    { key:'brief_01', zh:'史塔克工业简报', no:'01', title:'AEMEATH BRIEFING', tag:'LAB BRIEF', kind:'line',
      w:360, h:150, x:34, y:H*0.075, opacity:.95, delay:1.55, footL:'STANDBY', footR:'NOMINAL' },
    { key:'brief_02', zh:'反应堆', no:'02', title:'ARC REACTOR', tag:'SECTION A-A', kind:'meter',
      w:280, h:132, x:66, y:H*0.300, opacity:.90, delay:1.95, value:'98.4', unit:'PERCENT', footL:'COIL ARRAY 09/09', footR:'STABLE' },
    { key:'brief_03', zh:'温度遥测', no:'03', title:'THERMAL', tag:'COOLANT', kind:'table',
      w:310, h:186, x:26, y:H*0.540, opacity:.82, delay:2.35, footL:'LOOP A / COOLANT', footR:'NOMINAL',
      // 七行遥测：五行的表读起来像占位，加两行才撑出「这块屏在被实时采」的密度感。
      // 行高自动均分（kind:'table' 里按 rows.length 算 rh），不需要额外调尺寸。
      rows:[
        ['PWR 01','2.47','OK',0.82],
        ['PWR 02','1.92','OK',0.64],
        ['COOL A','76.0','OK',0.71],
        ['COOL B','75.4','WARM',0.93],
        ['CORE','38.6','OK',0.52],
        ['LOOP Δ','3.20','OK',0.31],
        ['LOAD','41.2','OK',0.41]
      ] },
    { key:'brief_04', zh:'启动日志', no:'04', title:'BOOT LOG', tag:'EVENT TRACE', kind:'bars',
      w:270, h:124, x:58, y:H*0.815, opacity:.74, delay:2.75, footL:'AEMEATH EVENT BUFFER', footR:'04 REC' },
    { key:'brief_05', zh:'近距雷达', no:'05', title:'PROXIMITY', tag:'RADAR / TRACKING', kind:'radar',
      w:350, h:205, x:W-390, y:H*0.070, opacity:.93, delay:1.75, footL:'02 ECHOES TRACKED', footR:'SCAN ACTIVE' },
    { key:'brief_06', zh:'航向', no:'06', title:'HEADING', tag:'REFERENCE', kind:'meter',
      w:285, h:128, x:W-330, y:H*0.355, opacity:.86, delay:2.15, value:'042', unit:'DEG', footL:'N / 000', footR:'E / 090' },
    { key:'brief_07', zh:'通信', no:'07', title:'COMMS', tag:'SPECTRUM', kind:'line',
      w:330, h:158, x:W-370, y:H*0.585, opacity:.78, delay:2.55, footL:'CH 01 / OPTICAL', footR:'22%' },
    { key:'brief_08', zh:'工作台连接', no:'08', title:'WORKSPACE LINK', tag:'DIAGNOSTICS', kind:'table',
      w:290, h:144, x:W-340, y:H*0.798, opacity:.68, delay:2.95, footL:'OPTICAL BUS', footR:'SYNC',
      rows:[
        ['BUS 01','4.82','OK',0.66],
        ['BUS 02','4.71','OK',0.60],
        ['OPTIC','12.4','OK',0.78],
        ['SYNC','0.06','OK',0.20],
        ['QUEUE','08','WARM',0.55],
        ['LAT','31ms','OK',0.34]
      ] }
  ];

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

  // 八块面板既是装饰也是按钮：点一块，它自己点亮并播这个模块的英文简报
  var panelEls = [];
  var panelsLive = false;
  function makePanel(kind, def) {
    if (window.Panel3 && window.Panel3.create) return window.Panel3.create(kind, def);
    return window.Holo2.create(kind, def);
  }
  // 星云说完 I'm here 才允许点 —— 反应堆阶段它们只是暗着的背景屏。
  // 2026-11-21 拆成两步：I'm here 一开口，八块屏先淡入占位（视觉），
  // 但这句台词没说完之前 pointerEvents 还是 none —— 否则手一快点下去，
  // 新点的那句会把 I'm here 拦腰掐断，听感就是「抢话」。
  function revealPanels() {
    panelEls.forEach(function (o, i) {
      // 参考片：星云那句说完，左右八块屏是「从上到下分批淡入」，不是一起亮。
      // 每块错开 120ms，幅度很小，只做一层空气感，不做位移演出。
      if (o.dataset.seqIn) return;
      o.dataset.seqIn = '1';
      o.style.opacity = '0';
      o.style.transform = 'translateY(7px)';
      o.style.transition = 'opacity .55s ease, transform .55s ease';
      setTimeout(function () {
        o.style.opacity = '';
        o.style.transform = '';
      }, 120 + i * 120);
    });
  }
  function enablePanels() {
    if (panelsLive) return;
    panelsLive = true;
    panelEls.forEach(function (o) {
      o.style.pointerEvents = 'auto';
      o.style.cursor = 'pointer';
    });
    statusbar.classList.add('on');
    enterBtn.classList.add('on');
    // 纯享版（显式 auto=1）才自动巡览；实机永远只认手动点击
    if (tourMode) startAutoTour();
  }

  // 纯享版靠 ?auto=1 / ?export=1 打开：导出时没人点屏幕，
  // 八块屏得自己按顺序点读，节奏跟着每句语音的实测时长（subtitles-data 里的 dur）走。
  // 这就是纯享版的 03–10 那八段。
  // ★ export=1 只是「录制导出模式」（不弹解锁按钮、可选降星云密度），
  //   它绝不该顺带打开八块屏的自动巡览：实机带 export=1 看现场时，
  //   手动点过第一块之后，8.2 秒到点的自动巡览会从头再点一遍，
  //   听感就是「点了它自己又念一遍第一块，然后一路念下去」。
  //   所以这里只留一个 tourMode：自动巡览只认显式的 auto=1 / tour=1。
  var tourMode = /[?&](auto|tour)=1/.test(location.search);
  window.__tourMode = tourMode;   // 调试出口：无头验证时确认自动巡览没有误开
  function startAutoTour() {
    // 绝对时间表：每块屏从总起点独立排定时器，不在上一屏回调里递归 setTimeout。
    // 旧写法的延迟会逐屏累计，录屏高负载下能漂 8~10 秒，导致 HUD 被挤出成片。
    // 起点必须让过启动序列（反应堆点火→白光→星云唤醒→八屏回亮，到 8200ms 才轮到点读）。
    // 原来写 1400 是错的：自动巡览一点，整段启动序列就被跳过了，成片直接从八屏开始。
    // 起点是「八屏可点」之后的 0.5 秒，不是页面绝对 8200ms：
    // startAutoTour 现在由 enablePanels 在 I'm here 播完之后才调用，
    // 再叠一个 8200 的绝对值就会白等 8 秒、成片里整段空掉。
    var cursor = 500;
    panelEls.forEach(function (el) {
      var key = el.dataset.key;
      var dur = window.subFor ? (window.subFor(key).dur || 4.2) : 4.2;
      (function (target, wait) {
        setTimeout(function () { try { target.click(); } catch (e) {} }, wait);
      })(el, cursor);
      cursor += dur * 1000 + 280;
    });
    // 八屏播完 → ENTER。纯享版的第 11 段从这一下开始。
    setTimeout(function () {
      if (tourMode && enterBtn) { try { enterBtn.click(); } catch (e) {} }
    }, cursor + 240);
  }

  defs.forEach(function (d) {
    var el = makePanel(d.kind, d);
    el.style.pointerEvents = 'none';
    el.dataset.key = d.key;
    el.setAttribute('role', 'button');
    el.setAttribute('aria-label', d.zh);
    el.addEventListener('click', function () {
      if (!panelsLive) return;
      // 这块自己正在念的时候再点一次，只当"按了个空"，不要从头重来：
      // 连点两下会听成同一句重复两遍，这是"重复播放"最容易被触发的路径。
      var cur = VOICE[d.key];
      if (cur && !cur.paused && cur.currentTime > 0.05) {
        if (window.SFX) window.SFX.ping();
        return;
      }
      panelEls.forEach(function (o) { o.classList.remove('active'); });
      el.classList.add('active');
      if (window.SFX) window.SFX.ping();
      // 字幕取真实念出来的那句（subtitles-data.js），不是模块名：
      // 以前显示「近距雷达 / PROXIMITY」，而语音念的是「Proximity scan clear」，
      // 看字幕的人根本对不上听到的内容。
      var sb = window.subFor ? window.subFor(d.key) : { zh: d.zh, en: d.title };
      showSub(sb.zh, sb.en, subHoldForKey(d.key, 500));
      playWait(d.key);
    });
    stage.appendChild(el);
    panelEls.push(el);
    d.el = el;                      // 留给 relayout 改 left/top

    // 引线已移除（用户 2026-11-22）：不再创建 path / dot，SVG 图层整体 display:none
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
      // 引线重画段已随引线一起移除（2026-11-22）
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

  // ---- 星云 ----
  var nebulaCanvas = document.getElementById('nebula-canvas');
  var nebulaReady = false;
  // 星云段落是否已经开场（7200ms 那个时序点之后为 true）。
  // module 版的 Nebula5 是异步加载的，可能晚于这个点才就绪 ——
  // 有了这个标志，谁先到都能把画布的 .on 补上。
  var nebulaStageOn = false;
  // 丝带层（参考片前半段的主体）：垫在粒子层下面，先出、后收拢
  var ribbonCanvas = document.getElementById('ribbon-canvas');
  var ribbonRt = null;
  // ---- 白光退去的径向速度线 ----
  // 独立一层，只在白光退去那一秒多里存在；不在播的时候整层 opacity 0、不画。
  var warpCanvas = document.getElementById('warp-streaks');
  var warp = window.WarpStreaks
    ? window.WarpStreaks(warpCanvas, { count: 200, duration: 2.40 })
    : null;
  // 调试出口：无头验证时能读到它到底有没有在播、播到哪一步
  window.__warpRt = warp;
  // ?warp=0.45 → 冻结模式：把速度线钉在指定进度不动，供调参和截图取证。
  // 非 null 时自动播放要闭嘴，否则 play() 的下一帧会立刻把定格画面清掉。
  var warpPinRaw = new URLSearchParams(location.search).get('warp');
  var warpPin = (warpPinRaw !== null && isFinite(parseFloat(warpPinRaw)))
    ? parseFloat(warpPinRaw) : null;
  fetch('assets/whale-contour.json')
    .then(function (r) { return r.json(); })
    .then(function (contour) {
      // 丝带先建（它要「散开 → 收拢」，初始必须是散开态，不能一上来就贴合）。
      // 单独 try：丝带挂了也要让粒子照常起来，不能因为新模块拖垮整段开屏。
      try {
        // ★ 停用：这层是拿 whale-contour.json 的鲸鱼轮廓当形状源做的纤维，
        //   屏幕上呈现的就是"那条鱼"。星云交给 Nebula4 的多组交错轨迹，
        //   轮廓数据留给进入工作台之前那几秒的 DSH 粒子标识。
        if (false && window.NebulaRibbon3) {
          ribbonRt = window.NebulaRibbon3(ribbonCanvas, contour, {
            layers: 130, seg: 420, offsetX: -0.42, gain: 0.60, outline: 0,
            // 厚度压到 0.10：参考里那团几乎是贴着一层织的（2.5D），
            // 0.31 时纤维在 z 上散开近一个世界单位，前后交叉就拧成毛线球。
            thickness: 0.10
          });
          ribbonRt.setForm(0);
          window.__ribbonRt = ribbonRt;
        }
      } catch (e) {
        console.log('[ribbon] init failed', e);
        // 存下来：无头验证没法看 console，只能靠这个读到真正的报错
        window.__ribbonErr = String((e && e.stack) || e);
      }
      // ?full=1：强制不限粒子数。无头验证跑在软件渲染上，默认会触发降级，
      // 截图取到的就不是真机效果 —— 取证和对比必须走这个开关。
      var forceFull = /[?&]full=1/.test(location.search);
      // 鲸鱼左移：参考片里它偏左下，把右侧整条留给仪表；居中会跟两边面板抢眼。
      // autoSpin 置 0：参考片整团缓慢呼吸变形，不绕中心旋转，自转会被读成"转圈"。
      // gain 0.12：主体回到粒子这一层。参考片那团是一片很暗的云，边缘才有细密质感，
      //   几乎没有可见的亮丝 —— 纤维只留百来条做点缀，加多了就成毛线球。
      // amp 收到 0.012：呼吸位移过大会把点推出剪影，轮廓就散成雾。
      // size 2.85：长边占屏宽不到六成，四周留出仪表的呼吸位；3.1 会顶到边上。
      // count 460k：3.1 改成 2.85 后单位面积粒子数掉了两成，轮廓清楚了但成了线框，
      //   参考那团有实心的暗蓝底，得把密度补回来。
      // 星云主体走 Nebula5：光带（ribbon）缠绕球 + UnrealBloom。
      // Nebula4 那版是粒子撒点，撒再多也只是一片噪点，做不出光带那种丝缎质感。
      // 做法搬自本机核心中枢（E:\<workspace>\core）那团，配色按提示词换成冷青蓝 + 少量冷白。
      // adaptive 必须关：它的实现是「慢帧攒够 45 次就降 pixelRatio」，
      // 而降 pixelRatio 要 renderer.setPixelRatio + composer.setSize，
      // 等于把 bloom 那几层 render target 全部重建一遍 —— 一次 300~500ms 的
      // 硬卡顿。实测 7.0/10.7/15.2/18.8/20.6/25.6 秒各卡一次，间隔 3~5 秒，
      // 正好是「降质→恢复流畅→再降质」的循环。整片看起来的顿感、微顿，
      // 一大半来自这里，而不是任何一段动画的插值。
      var nebulaOpts = { offsetX: -0.19, offsetY: -0.04, adaptive: false };
  // 纯享版导出用 ?nlow=1 降星云密度：42000 颗 + bloom 在逐帧截图下是致命的
  // （实测 0.42 帧/秒）。主流程保持满配，只有导出这条路径降。
  if (/[?&]nlow=1/.test(location.search)) {
    nebulaOpts.dust = 12000;
    nebulaOpts.mist = 700;
    nebulaOpts.bgStars = 400;
  }
      function bootNebula5() {
        if (!window.Nebula5) return false;
        try {
          window.__nebulaRt = window.Nebula5(nebulaCanvas, nebulaOpts);
          nebulaReady = true;
          if (nebulaStageOn) nebulaCanvas.classList.add('on');
          return true;
        } catch (e) {
          window.__nebula5BootErr = String((e && e.stack) || e);
          return false;
        }
      }
      if (!bootNebula5()) {
        // module 还在路上，就绪后再补
        window.addEventListener('nebula5-ready', bootNebula5);
      }
    })
    .catch(function (e) { console.log('contour load failed', e); });

  // ---- 语音 ----
  // 九句台词全预载：早先只装了 sir / imhere / enter，
  // 八块屏点读时 play('brief_0x') 拿不到对象，直接 return —— 点屏没声音。
  var VOICE = {};
  window.__voiceDbg = VOICE;   // 调试出口：无头验证时用来读每句的播放状态
  var VOICE_KEYS = ['sir', 'imhere', 'enter',
    'brief_01', 'brief_02', 'brief_03', 'brief_04',
    'brief_05', 'brief_06', 'brief_07', 'brief_08'];
  VOICE_KEYS.forEach(function (k) {
    var a = new Audio('assets/voice/' + k + '.mp3');
    a.preload = 'auto';
    VOICE[k] = a;
  });
  function voiceDurationMs(k) {
    var a = VOICE[k];
    var d = a && isFinite(a.duration) ? a.duration : 0;
    return d > 0 ? Math.round(d * 1000) : 0;
  }
  // 字幕停留按这句音频的实际长度算，别再用写死的 3.4 秒
  function subHoldForKey(k, extra) {
    var d = voiceDurationMs(k);
    return d ? d + (extra == null ? 500 : extra) : 3200;
  }

  var audioCtx = null, analyser = null, audioData = null, audioSrc = null;

  // 所有台词共用一条处理链：八句简报也走同一个电音
  function wireVoiceChain() {
    if (audioCtx) return;
    try {
      audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      audioSrc = null;

      var lowShelf = audioCtx.createBiquadFilter();
      lowShelf.type = 'lowshelf';
      lowShelf.frequency.value = 240;
      // 6.5dB 的低频抬得太狠，人声底下一层闷响，长句容易糊成一团。
      // 收到 5.0 之后金属腔体还在，字却清楚了。
      lowShelf.gain.value = 5.0;

      var presence = audioCtx.createBiquadFilter();
      presence.type = 'peaking';
      presence.frequency.value = 2600;
      presence.Q.value = 0.9;
      presence.gain.value = 2.5;

      var shaper = audioCtx.createWaveShaper();
      var n = 1024, curve = new Float32Array(n);
      for (var i = 0; i < n; i++) {
        var x = (i * 2) / n - 1;
        curve[i] = Math.tanh(x * 1.9) / Math.tanh(1.9);
      }
      shaper.curve = curve;
      shaper.oversample = '2x';

      var ring = audioCtx.createGain();
      // 0.92 + ±0.08 的颤动叠在电音上已经有点「破」。压到 0.86，
      // LFO 的深度降到 0.06，颤还在，但听起来是设备在工作，而不是失真。
      ring.gain.value = 0.86;
      var lfo = audioCtx.createOscillator();
      var lfoGain = audioCtx.createGain();
      lfo.type = 'sine';
      lfo.frequency.value = 47;
      lfoGain.gain.value = 0.06;
      lfo.connect(lfoGain);
      lfoGain.connect(ring.gain);
      lfo.start();

      var master = audioCtx.createGain();
      // 整体降到 0.88：开场那一句是在几秒静默之后忽然出来的，
      // 原来的 0.95 会显得「抢」，压低一点更像刻意留白之后的开口。
      master.gain.value = 0.88;

      analyser = audioCtx.createAnalyser();
      analyser.fftSize = 512;
      analyser.smoothingTimeConstant = 0.55;
      audioData = new Uint8Array(analyser.frequencyBinCount);

      lowShelf.connect(presence);
      presence.connect(shaper);
      shaper.connect(ring);
      ring.connect(master);
      master.connect(analyser);
      analyser.connect(audioCtx.destination);

      Object.keys(VOICE).forEach(function (k) {
        try {
          var src = audioCtx.createMediaElementSource(VOICE[k]);
          src.connect(lowShelf);
        } catch (err) {}
      });

      if (audioCtx.state === 'suspended') audioCtx.resume();
    } catch (e) { console.log('voice chain failed', e); }
  }

  function readEnergy() {
    if (!analyser) return 0;
    analyser.getByteFrequencyData(audioData);
    var sum = 0, n = audioData.length;
    for (var i = 0; i < n; i++) sum += audioData[i];
    var avg = sum / n / 255;
    var low = 0, lowN = Math.min(40, n);
    for (var j = 0; j < lowN; j++) low += audioData[j];
    low = low / lowN / 255;
    return Math.min(1, avg * 0.55 + low * 1.25);
  }

  function energyLoop() {
    if (window.__nebulaRt && window.__nebulaRt.setEnergy) {
      window.__nebulaRt.setEnergy(readEnergy());
    }
    requestAnimationFrame(energyLoop);
  }
  requestAnimationFrame(energyLoop);

  // 掐掉除 keep 以外的所有台词。
  // ★ 不动 voiceTicket：playWait 靠票号判断"我有没有被顶掉"，
  //   这里要是顺手 ++，正在等的那句会被自己的票号判死，等于没播完就放行。
  function stopOthers(keep) {
    Object.keys(VOICE).forEach(function (kk) {
      if (kk === keep) return;
      var x = VOICE[kk];
      if (x && !x.paused) { try { x.pause(); x.currentTime = 0; } catch (e) {} }
    });
  }

  function play(k) {
    var a = VOICE[k];
    if (!a) return;
    try {
      stopOthers(k);            // ← 新的一句开口前先掐掉上一句，否则两句叠在一起
      // 一开口，星云整团先胀一下再收 —— 参考片里那种「活的」反馈就靠这一下
      try { if (window.__nebulaRt && window.__nebulaRt.pulse) window.__nebulaRt.pulse(1); } catch (e) {}
      wireVoiceChain();
      a.currentTime = 0;
      var p = a.play();
      if (p && p.catch) p.catch(function () { showUnlock(); });
    } catch (e) { showUnlock(); }
  }

  function stopVoice() {
    voiceTicket++; // 让还在等这句的 await 立刻放行
    Object.keys(VOICE).forEach(function (k) {
      var a = VOICE[k];
      if (a && !a.paused) { try { a.pause(); a.currentTime = 0; } catch (e) {} }
    });
  }

  // 播完再往下走：ended 一到就放行；自动播放被拦、或被下一句顶掉时，
  // 用时长兜底和票号检查放行，绝不让时间轴卡死在等一句放不出来的音。
  var voiceTicket = 0;
  function playWait(k) {
    var myTicket = ++voiceTicket;
    return new Promise(function (resolve) {
      var a = VOICE[k];
      if (!a) { resolve(0); return; }
      var settled = false;
      var guard = 0, recheck = 0;
      function finish() {
        if (settled) return;
        settled = true;
        clearTimeout(guard);
        clearInterval(recheck);
        a.removeEventListener('ended', finish);
        resolve(voiceDurationMs(k));
      }
      var dur = voiceDurationMs(k);
      // 兜底窗口从「时长 + 2500」收到「时长 + 450」：
      // 以前音频被自动播放策略拦掉、ended 永远不来时，要白等 4~7.5 秒才放行，
      // 而这一等直接决定八块屏多久可点 —— 少等这几秒，手感才不像卡住。
      guard = setTimeout(finish, dur ? dur + 450 : 4200);
      recheck = setInterval(function () { if (voiceTicket !== myTicket) finish(); }, 120);
      a.addEventListener('ended', finish, { once: true });
      try {
        stopOthers(k);          // 同上：不等上一句说完就先掐掉，避免两句叠在一起
        wireVoiceChain();
        a.currentTime = 0;
        var p = a.play();
        if (p && p.catch) p.catch(function () { showUnlock(); });
      } catch (e) { showUnlock(); }
    });
  }

  var unlockShown = false;
  function showUnlock() {
    if (unlockShown) return;
    // 纯享版导出时页面没有任何用户手势，这个补丁按钮会一直挂在右上角，
    // 直接录进成片里。导出模式下不创建它。
    if (/[?&](export|auto)=1/.test(location.search)) return;
    unlockShown = true;
    var b = document.createElement('button');
    b.id = 'unlock-btn';
    b.textContent = '点击启用声音';
    b.style.cssText = 'position:fixed;right:22px;top:20px;z-index:50;' +
      'padding:7px 16px;border:1px solid rgba(110,231,255,.55);border-radius:999px;' +
      'background:rgba(8,26,40,.7);color:#cfefff;font-size:11px;letter-spacing:.2em;cursor:pointer';
    b.onclick = function () {
      try { VOICE.sir.play().catch(function () {}); } catch (e) {}
      try { if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume(); } catch (e) {}
      b.remove();
    };
    document.body.appendChild(b);
  }

  // 浏览器自动播放策略：页面加载后没有任何用户手势时，play() 是被**静默拒绝**的。
  // 表现出来的就是"点了没声音"，还会把「点击启用声音」那个补丁按钮弹出来。
  // 正确做法是挂一次性的全局手势监听：用户第一次按下（点哪都算）时，
  // 在同一个同步调用栈里把这批 <audio> 全部空放一遍，标记成已授权。
  var mediaUnlocked = false;
  function unlockMediaOnce() {
    if (mediaUnlocked) return;
    mediaUnlocked = true;
    try { if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume(); } catch (e) {}
    try { if (window.SFX && window.SFX.unlock) window.SFX.unlock(); } catch (e) {}
    // 手势一到，那个补丁按钮就撤掉，别一直挂在右上角挡视线
    var b = document.getElementById('unlock-btn');
    if (b) b.remove();
    // 注意：这里**不做**"逐个静音空放"。这批 <audio> 都接进了 MediaElementSource，
    // 而 muted / volume 对 source 节点是绕过去的 —— 空放会变成九句语音同时炸出来。
    // 浏览器记的是"页面有过用户激活"，resume 一次就够后续所有 play() 放行。
  }
  ['pointerdown', 'keydown', 'touchstart'].forEach(function (ev) {
    window.addEventListener(ev, unlockMediaOnce, { once: true, passive: true });
  });

  // 低频低鸣：改由 sfx.js 统一管 AudioContext。
  // 以前这里每次 new 一个 ctx，浏览器上限 6 个，开屏跑长必静音。
  if (window.SFX) {
    window.SFX.unlock();
    window.SFX.hum(6.4);
  }

  // ---- 字幕 ----
  var subEl = document.getElementById('sub');
  var subZh = subEl.querySelector('.zh');
  var subEn = subEl.querySelector('.en');
  var subTimer = null;
  function showSub(zh, en, holdMs) {
    subZh.textContent = zh;
    subEn.textContent = en;
    subEl.classList.add('on');
    // 开口期间星云保持「说话中」：这段时间里一直有轻微的起伏律动，
    // 而不是开头那一下猛地胀开。说话结束（字幕收掉）就回到静默自转。
    try { if (window.__nebulaRt && window.__nebulaRt.speak) window.__nebulaRt.speak(true); } catch (e) {}
    if (subTimer) clearTimeout(subTimer);
    subTimer = setTimeout(function () {
      subEl.classList.remove('on');
      try { if (window.__nebulaRt && window.__nebulaRt.speak) window.__nebulaRt.speak(false); } catch (e) {}
    }, holdMs || 3200);
  }

  // ---- 模块 ----
  var modulesHost = document.getElementById('modules');
  var statusbar = document.getElementById('statusbar');
  var enterBtn = document.getElementById('enter');
  var modApi = window.NebulaModules.build(modulesHost, {
    onPick: function (d, el) {
      window.NebulaModules.activate(el);
      showSub(d.zh, d.title, subHoldForKey(d.key, 500));
      playWait(d.key);
    }
  });

  // ---- HUD ----
  var hudFrame = document.getElementById('hud-layer');
  // HUD 的引线网：原来是 8 条从中心直冲四角的斜线，又直又稀，看着像随手画的。
  // 参考片的引线是「先水平走一段 → 折 90° → 再斜接到面板边缘」，拐点上有小圆点，
  // 而且分支更多。这里按这个语言重新生成。
  function buildHudWeb() {
    var svg = document.getElementById('hud-web');
    if (!svg || svg.dataset.built === '2') return;
    svg.dataset.built = '2';
    var NS = 'http://www.w3.org/2000/svg';
    var cx = 500, cy = 280;
    var targets = [
      [118, 118], [126, 200], [118, 372], [126, 452],
      [882, 118], [874, 200], [882, 372], [874, 452]
    ];
    var g1 = document.createElementNS(NS, 'g');
    g1.setAttribute('fill', 'none');
    g1.setAttribute('stroke', 'rgba(96,208,255,.19)');
    g1.setAttribute('stroke-width', '1');
    var g2 = document.createElementNS(NS, 'g');
    g2.setAttribute('fill', 'none');
    g2.setAttribute('stroke', 'rgba(150,238,255,.16)');
    g2.setAttribute('stroke-width', '1');
    var gd = document.createElementNS(NS, 'g');
    gd.setAttribute('fill', 'rgba(160,242,255,.46)');

    targets.forEach(function (t, i) {
      var tx = t[0], ty = t[1];
      var left = tx < cx;
      // 从中央环边上出发，走一条平滑曲线收到面板 —— 不画折角，折角看着像随手画的电路
      var ex = cx + (left ? -196 : 196);
      var ey = cy + ((i % 2) ? -46 : 46);
      var mx = (ex + tx) * 0.55;
      var d = 'M ' + ex + ' ' + ey +
              ' C ' + mx + ' ' + ey + ', ' + mx + ' ' + ty + ', ' + tx + ' ' + ty;
      // 暗底线：给出走向。原来 0.10 在深底上几乎等于没有，线看着像凭空冒出来的光段
      var p0 = document.createElementNS(NS, 'path');
      p0.setAttribute('d', d);
      p0.setAttribute('stroke', 'rgba(90,190,255,.17)');
      p0.setAttribute('stroke-width', '1');
      g2.appendChild(p0);
      // 沿线流动的亮光段
      var p = document.createElementNS(NS, 'path');
      p.setAttribute('d', d);
      p.setAttribute('class', i % 2 ? 'flow b' : 'flow');
      p.setAttribute('stroke', 'rgba(170,240,255,.88)');
      p.setAttribute('stroke-width', '1.4');
      p.setAttribute('stroke-linecap', 'round');
      g1.appendChild(p);
      // 端点：实心点 + 一圈细环。参考片的引线从来不「断在空中」，
      // 收口处一定有个节点 —— 有没有这个节点，是「线是系统的一部分」和
      // 「随手画的几条线」的分界。
      var c2 = document.createElementNS(NS, 'circle');
      c2.setAttribute('cx', tx); c2.setAttribute('cy', ty);
      c2.setAttribute('r', '2.4');
      gd.appendChild(c2);
      var c3 = document.createElementNS(NS, 'circle');
      c3.setAttribute('cx', tx); c3.setAttribute('cy', ty);
      c3.setAttribute('r', '5.8');
      c3.setAttribute('fill', 'none');
      c3.setAttribute('stroke', 'rgba(150,238,255,.32)');
      c3.setAttribute('stroke-width', '0.8');
      gd.appendChild(c3);
    });
    svg.appendChild(g1); svg.appendChild(g2); svg.appendChild(gd);
  }

  // 中央那颗常驻粒子标：HUD 一露脸就开始转，进工作台时由 runSealAlign 接手。
  // 抽成独立函数 + 定时兜底：之前它挂在 initHud 里，实测有时 window.__coreIdle
  // 一直是 undefined（粒子层根本没被创建），中央就只剩一张静态图 —— 也就是
  // 「特别简陋」的那个东西。现在 HUD 一出现就再兜一次。
  // 中央鲸鱼粒子：直接拿 whale-contour.json 的轮廓撒点，不依赖 core-idle 那套
  // 「从 png 采样」的路径 —— 那条路实测会拿到 0 个点（采样的亮度阈值和原图不匹配），
  // 中央就只剩一张静态图标，也就是漂泊者说的「特别简陋」。
  var coreAlign = { p: 0 };   // 鲸鱼对位进度：bootCoreParticles 绘制，runSealAlign 推进
  // 第三阶段现在要提前上场：以前这团鲸鱼粒子只在 initHud（进工作台）里才启动，
  // 也就是说 52 秒的片子里它根本不存在，「星云收拢 → 鲸鱼」这一步无从发生。
  // 暴露一个启动口，让星云段末尾就能把它点着。
  window.__bootCore = function () { try { bootCoreParticles(); } catch (e) {} };
  function bootCoreParticles() {
    if (window.__coreP) return;
    var cv = document.getElementById('core-p');
    if (!cv || !cv.getContext) return;
    var ctx = cv.getContext('2d');
    window.__coreP = true;

    var cachedW = 0, cachedH = 0, cachedDpr = 0;
    function measure() {
      var r = cv.getBoundingClientRect();
      var dpr = Math.min(2, window.devicePixelRatio || 1);
      var w = Math.max(2, Math.round(r.width * dpr));
      var h = Math.max(2, Math.round(r.height * dpr));
      // 旧版每帧都重设 width/height —— 等于每帧销毁并重做整张画布，
      // 是 HUD 段最明显的隐性卡顿源。只有真实尺寸变化时才重分配。
      if (w !== cachedW || h !== cachedH || dpr !== cachedDpr) {
        cv.width = w; cv.height = h;
        cachedW = w; cachedH = h; cachedDpr = dpr;
      }
      return { w: cv.width, h: cv.height };
    }

    fetch('assets/whale-contour.json').then(function (r) { return r.json(); }).then(function (d) {
      var ring = (d.loops && d.loops[0] && d.loops[0].points) || [];
      if (!ring.length) { console.warn('[core-p] empty contour'); return; }
      var xs = [], ys = [];
      ring.forEach(function (p) { xs.push(p[0]); ys.push(p[1]); });
      var minX = Math.min.apply(null, xs), maxX = Math.max.apply(null, xs);
      var minY = Math.min.apply(null, ys), maxY = Math.max.apply(null, ys);
      var ox = (minX + maxX) / 2, oy = (minY + maxY) / 2;
      var sc = Math.max(maxX - minX, maxY - minY) || 1;
      var norm = ring.map(function (p) { return { x: (p[0] - ox) / sc, y: (p[1] - oy) / sc }; });

      // 先保证鲸鱼剪影能读出来：轮廓点按原始 480 点顺序铺一圈，不能随机抽样。
      // 随机抽样会把重要轮廓打散，久了就成了中央一团看不出形状的雾。
      var edgeN = 2600, innerN = 1800, pts = [];
      for (var ei = 0; ei < edgeN; ei++) {
        var bi = norm[Math.floor(ei / edgeN * norm.length)];
        var ek = Math.random() * .032;
        pts.push({
          x: bi.x * (1 - ek) + (Math.random() - .5) * .018,
          y: bi.y * (1 - ek) + (Math.random() - .5) * .018,
          ph: Math.random() * 6.2832,
          sp: .65 + Math.random() * .75,
          dim: .92 + Math.random() * .20
        });
      }
      for (var ii = 0; ii < innerN; ii++) {
        var ib = norm[(Math.random() * norm.length) | 0];
        var ik = Math.random();
        var inset = .045 + .34 * Math.pow(ik, 1.45);
        pts.push({
          x: ib.x * (1 - inset) + (Math.random() - .5) * .024,
          y: ib.y * (1 - inset) + (Math.random() - .5) * .024,
          ph: Math.random() * 6.2832,
          sp: .45 + Math.random(),
          dim: .46 + Math.random() * .30
        });
      }
      var shellPts = [];        // 中央核心外围的球状粒子壳，承接参考片的系统主体
      for (var si = 0; si < 450; si++) {
        var az = Math.random() * 6.2832;
        var el = Math.asin(Math.random() * 2 - 1);
        var rr = .34 + Math.random() * .15;
        shellPts.push({ a: az, e: el, r: rr, v: .10 + Math.random() * .22,
          ph: Math.random() * 6.2832, dim: .28 + Math.random() * .72 });
      }

      var t0 = performance.now();

      // ---- 把鲸鱼本体一次性烘到离屏位图里 ----
      // 旧版每帧对 5900 个粒子逐个 beginPath + arc + fillStyle 拼字符串 + fill，
      // 单帧 15~28ms。进工作台那 2.6 秒的缩小正好压在这条循环上，所以一缩就卡。
      // 现在主体只画一次，之后每帧一次 drawImage（GPU 走位图缩放），
      // 再叠 180 颗动态高光点保住「活的」感觉 —— 帧成本降到原来的 1/7。
      var WBUF = 1024;
      var wbuf = document.createElement('canvas');
      wbuf.width = WBUF; wbuf.height = WBUF;
      var wctx = wbuf.getContext('2d');
      var B2 = WBUF / 2, BU = WBUF;   // 1 单位（±0.5 的跨度）对应 BU 像素
      (function bake() {
        for (var i = 0; i < pts.length; i++) {
          var p = pts[i];
          var a = (p.dim > .8 ? 0.42 : 0.22) * p.dim;
          wctx.fillStyle = 'rgba(150,235,255,' + Math.min(0.92, a).toFixed(3) + ')';
          wctx.beginPath();
          wctx.arc(B2 + p.x * BU, B2 + p.y * BU, 2.1 + 1.6 * p.dim, 0, 6.2832);
          wctx.fill();
        }
      })();
      // 动态高光点从 pts 里抽 180 个（保持轮廓感，又不会每帧重画全量）
      var twinkles = [];
      for (var ti2 = 0; ti2 < 180; ti2++) {
        twinkles.push(pts[(Math.random() * pts.length) | 0]);
      }

      function draw(now) {
        // 预热阶段（HUD 还没点亮）不该画。不画就只是空转一个 rAF，
        // 画则是每帧一次 getBoundingClientRect + 上千次绘制 —— 而这张画布
        // 此刻被 hud-layer 的 opacity:0 挡着，纯属白烧，还会挤掉星云的帧。
        if (!window.__bootEntered) { requestAnimationFrame(draw); return; }
        var s = measure();
        var W = s.w, H = s.h, CX = W / 2, CY = H / 2;
        // 鲸鱼外接半径约 0.30*边长；主刻度环略在外圈，轮廓不会被环切掉。
        var R = Math.min(W, H) * 0.60;
        var t = (now - t0) / 1000;
        // 内部对位：不再靠 SC 把整团粒子缩到 0.10（那样鲸鱼先变成一颗灰点，
        // 再靠外层 transform 缩一次，等于缩了两遍、中途完全读不出形状）。
        // 现在 SC 只做轻微内收，真正的「飞向侧栏」交给 runSealAlign 对画布做位移+缩放。
        var al = coreAlign.p * coreAlign.p * (3 - 2 * coreAlign.p);
        var AX = 0;
        var AY = 0;
        var SC = 1 - .26 * al;
        // 末尾 0.72 之后粒子自己褪掉，把位置让给 dsh-target 的真实图标，
        // 否则鲸鱼壳与图标会叠成双影。用原始进度 p 而不是缓动后的 al，
        // 这样退化区间是确定的 0.28/2.6s ≈ 0.73 秒，不受缓动曲线影响。
        var OP = coreAlign.p < .72 ? 1 - .22 * (coreAlign.p / .72)
                                  : Math.max(0, 1 - (coreAlign.p - .72) / .28);
        ctx.clearRect(0, 0, W, H);
        // ---- 粒子外圈的刻度环：画在同一张画布上，天然跟鲸鱼同心同尺度，
            // 不会再出现「环浮在粒子外面偏着」的问题 ----
        var RR = Math.min(W, H) * 0.66;
        ctx.globalCompositeOperation = 'source-over';
        ctx.lineWidth = 1.9;
        ctx.strokeStyle = 'rgba(125,222,255,.72)';
        // 注意：鲸鱼粒子的实际半径只有 RR*0.30（因为 p.x ∈ ±0.5），
        // 环必须画在 0.50 以内，否则会被画布裁成四段弧。
        ctx.beginPath(); ctx.arc(CX + AX, CY + AY, RR * 0.520 * SC, 0, 6.2832); ctx.stroke();
        ctx.lineWidth = 1.1;
        ctx.strokeStyle = 'rgba(96,205,255,.34)';
        ctx.beginPath(); ctx.arc(CX + AX, CY + AY, RR * 0.565 * SC, 0, 6.2832); ctx.stroke();
        ctx.lineWidth = 0.9;
        ctx.strokeStyle = 'rgba(96,205,255,.22)';
        ctx.beginPath(); ctx.arc(CX + AX, CY + AY, RR * 0.470 * SC, 0, 6.2832); ctx.stroke();
        // 96 格小刻度，每 8 格一根长齿
        // 缩小的后半程不再画刻度：一是只剩几十像素，齿已经没有可读性，
        // 二是不让它和「缩小」抢同一帧的预算。
        for (var ti = 0; ti < (al > .50 ? 0 : 96); ti++) {
          var ta = ti * 6.2832 / 96 - Math.PI / 2;
          var isLong = (ti % 8 === 0);
          var r1 = RR * (isLong ? 0.522 : 0.538);
          var r2 = RR * 0.562;
          ctx.strokeStyle = isLong ? 'rgba(170,245,255,.80)' : 'rgba(130,220,255,.34)';
          ctx.lineWidth = isLong ? 1.3 : 0.8;
          ctx.beginPath();
          ctx.moveTo(CX + AX + Math.cos(ta) * r1 * SC, CY + AY + Math.sin(ta) * r1 * SC);
          ctx.lineTo(CX + AX + Math.cos(ta) * r2 * SC, CY + AY + Math.sin(ta) * r2 * SC);
          ctx.stroke();
        }
        // 环上缓慢公转的暖色光点
        for (var gi = 0; gi < 18; gi++) {
          var ga = gi * 6.2832 / 18 + t * 0.25;
          var gAl = 0.25 + 0.55 * Math.abs(Math.sin(t * 1.5 + gi * 0.7));
          ctx.fillStyle = 'rgba(255,190,110,' + (gAl * OP).toFixed(3) + ')';
          ctx.beginPath();
          ctx.arc(CX + AX + Math.cos(ga) * RR * .548 * SC, CY + AY + Math.sin(ga) * RR * .548 * SC, 1.5, 0, 6.2832);
          ctx.fill();
        }
        ctx.globalCompositeOperation = 'lighter';
        // 外围粒子壳：绕同一中心缓慢流动的球状场（降到 450 个，够撑体量，也不拖帧）
        var shellR = RR * .50;
        var nShell = al > .34 ? Math.round(shellPts.length * (1 - al) / .66) : shellPts.length;
        for (var sp2 = 0; sp2 < nShell; sp2++) {
          var sp = shellPts[sp2];
          var sa = sp.a + t * sp.v;
          var sway = Math.sin(t * .42 + sp.ph) * .055;
          var sx = CX + AX + Math.cos(sa) * Math.cos(sp.e + sway) * shellR * sp.r * SC;
          var sy = CY + AY + Math.sin(sp.e + sway) * shellR * sp.r * .86 * SC;
          var alpha = (.055 + .17 * Math.abs(Math.sin(t * .9 + sp.ph))) * sp.dim * OP;
          ctx.fillStyle = 'rgba(78,190,255,' + alpha.toFixed(3) + ')';
          ctx.beginPath();
          ctx.arc(sx, sy, .45 + sp.dim * .72, 0, 6.2832);
          ctx.fill();
        }
        // 鲸鱼主体：一次位图缩放，随着 SC 变化整体缩小 —— 这是「不卡」的关键
        var wsize = R * SC;
        var wop = 1.0;
        ctx.globalAlpha = 0.94 * wop;
        ctx.drawImage(wbuf, CX + AX - wsize / 2, CY + AY - wsize / 2, wsize, wsize);
        ctx.globalAlpha = 1;
        // 叠一层动态高光点：让轮廓保持呼吸感，不然缩小时会读成一张贴图在飞
        // 缩小后半程只留 40 颗，保证小图标仍有「活」的闪动，又不拖帧。
        var nTw = al > .55 ? 40 : twinkles.length;
        for (var i2 = 0; i2 < nTw; i2++) {
          var p = twinkles[i2];
          var wob = 0.007 * Math.sin(t * 1.3 * p.sp + p.ph);
          var x = CX + AX + (p.x + wob) * R * SC;
          var y = CY + AY + (p.y + wob * 0.7) * R * SC + Math.sin(t * 0.9 + p.ph) * 2.2 * SC;
          var a2 = (0.40 + 0.55 * Math.abs(Math.sin(t * 2.0 * p.sp + p.ph))) * p.dim * OP;
          ctx.fillStyle = 'rgba(190,246,255,' + a2.toFixed(3) + ')';
          ctx.beginPath();
          ctx.arc(x, y, (1.05 + p.sp * 0.9) * (0.68 + 0.32 * p.dim), 0, 6.2832);
          ctx.fill();
        }
        ctx.globalCompositeOperation = 'source-over';
        requestAnimationFrame(draw);
      }
      requestAnimationFrame(draw);
      console.log('[core-p] whale particles:', pts.length);
    }).catch(function (e) { console.warn('[core-p] contour load failed', e); });
  }

  function initHud() {
    buildHudWeb();
    if (window.HUDPolish) window.HUDPolish.run();
    bootCoreParticles();
    // 只跑一条绘制循环。旧版这里连着 setTimeout 又调了两次 bootCoreParticles，
    // 等于三条 rAF 并行、每帧把鲸鱼和高光点画三遍，这就是「图标缩小的时候卡」的直接原因。

(function () {

  // 左下轨道盘：刻度环 + 扫描 + 目标点
  (function(){
    var cv = document.getElementById('orb-canvas');
    if (!cv) return;
    var ctx = cv.getContext('2d');
    var W = cv.width, H = cv.height;
    var cx = W/2, cy = H/2, R = W*0.40;
    function draw(t) {
      ctx.clearRect(0,0,W,H);
      // 外刻度环：120 根，每 10 根一根长齿
      for (var i=0;i<120;i++){
        var a = i*Math.PI/60;
        var longT = (i%10===0);
        var r0 = R*(longT?0.86:0.92);
        ctx.strokeStyle = longT?'rgba(140,232,255,.62)':'rgba(120,225,255,.20)';
        ctx.lineWidth = longT?1.3:0.8;
        ctx.beginPath();
        ctx.moveTo(cx+Math.cos(a)*r0, cy+Math.sin(a)*r0);
        ctx.lineTo(cx+Math.cos(a)*R, cy+Math.sin(a)*R);
        ctx.stroke();
      }
      ctx.lineWidth = 1;
      ctx.strokeStyle='rgba(120,225,255,.34)';
      ctx.beginPath(); ctx.arc(cx,cy,R*0.845,0,Math.PI*2); ctx.stroke();
      ctx.strokeStyle='rgba(120,225,255,.15)';
      ctx.beginPath(); ctx.arc(cx,cy,R*1.005,0,Math.PI*2); ctx.stroke();
      ctx.strokeStyle='rgba(120,225,255,.10)';
      ctx.beginPath();
      ctx.moveTo(cx-R*0.96,cy); ctx.lineTo(cx+R*0.96,cy);
      ctx.moveTo(cx,cy-R*0.96); ctx.lineTo(cx,cy+R*0.96);
      ctx.stroke();
      // ---- 多层同心环（照参考图那个中央大环结构做的）----
      var rings = [
        { r: 0.96, a: .34, w: 1.0 }, { r: 0.88, a: .22, w: 0.8 },
        { r: 0.70, a: .46, w: 1.4 }, { r: 0.62, a: .18, w: 0.8 },
        { r: 0.44, a: .38, w: 1.0 }, { r: 0.30, a: .24, w: 0.8 }
      ];
      for (var ri = 0; ri < rings.length; ri++) {
        var rg = rings[ri];
        ctx.lineWidth = rg.w;
        ctx.strokeStyle = 'rgba(90,205,255,' + rg.a + ')';
        ctx.beginPath(); ctx.arc(cx, cy, R*rg.r, 0, Math.PI*2); ctx.stroke();
      }
      // 环上的点状刻度（每层错开角度，转起来像齿轮咬合）
      for (var ri2 = 0; ri2 < rings.length; ri2++) {
        var rr2 = rings[ri2];
        if (rr2.a < .25) continue;
        var n2 = 36 + ri2 * 8;
        for (var q = 0; q < n2; q++) {
          var aq = q * Math.PI * 2 / n2 + t * 0.06 * (ri2 % 2 ? -1 : 1);
          var big = (q % 6 === 0);
          ctx.fillStyle = big ? 'rgba(160,240,255,.72)' : 'rgba(120,215,255,.30)';
          var dw = big ? 2.0 : 1.2;
          ctx.fillRect(cx + Math.cos(aq)*R*rr2.r - dw/2, cy + Math.sin(aq)*R*rr2.r - dw/2, dw, dw);
        }
      }
      // 环与环之间的暖色光点，一圈缓慢公转
      for (var g = 0; g < 26; g++) {
        var ag = g * Math.PI * 2 / 26 + t * 0.22;
        var rg2 = R * 0.78;
        var aa = 0.30 + 0.55 * Math.abs(Math.sin(t * 1.4 + g));
        ctx.fillStyle = 'rgba(255,190,110,' + aa.toFixed(3) + ')';
        ctx.beginPath();
        ctx.arc(cx + Math.cos(ag)*rg2, cy + Math.sin(ag)*rg2, 1.5, 0, Math.PI*2);
        ctx.fill();
      }
      // 中央辉光
      var cg = ctx.createRadialGradient(cx, cy, 0, cx, cy, R*0.30);
      cg.addColorStop(0, 'rgba(200,248,255,.55)');
      cg.addColorStop(0.4, 'rgba(90,205,255,.20)');
      cg.addColorStop(1, 'rgba(40,140,230,0)');
      ctx.fillStyle = cg;
      ctx.beginPath(); ctx.arc(cx, cy, R*0.30, 0, Math.PI*2); ctx.fill();
      // 扫描扇
      ctx.save(); ctx.translate(cx,cy); ctx.rotate(t*0.7);
      var g=ctx.createLinearGradient(0,0,R,0);
      g.addColorStop(0,'rgba(120,232,255,.35)');
      g.addColorStop(1,'rgba(120,232,255,0)');
      ctx.fillStyle=g;
      ctx.beginPath(); ctx.moveTo(0,0); ctx.arc(0,0,R,-0.55,0); ctx.closePath(); ctx.fill();
      ctx.strokeStyle='rgba(170,245,255,.8)';
      ctx.beginPath(); ctx.moveTo(0,0); ctx.lineTo(R,0); ctx.stroke();
      ctx.restore();
      // 目标点
      var tg=[[0.7,1.4],[2.1,2.4],[3.4,0.9],[4.8,2.0],[5.6,1.2]];
      for (var j=0;j<tg.length;j++){
        var aa=tg[j][0]+t*0.04, rr=R*(tg[j][1]/3.2);
        var p=0.4+0.6*Math.abs(Math.sin(t*1.5+j));
        ctx.fillStyle='rgba(200,250,255,'+p+')';
        ctx.beginPath(); ctx.arc(cx+Math.cos(aa)*rr, cy+Math.sin(aa)*rr, 2.4,0,Math.PI*2); ctx.fill();
      }
      ctx.fillStyle='rgba(170,245,255,.9)';
      ctx.beginPath(); ctx.arc(cx,cy,2.6,0,Math.PI*2); ctx.fill();
      requestAnimationFrame(function(n){ draw(n/1000); });
    }
    requestAnimationFrame(function(n){ draw(n/1000); });
  })();

  // 顶部刻度尺
  (function(){
    var host = document.getElementById('ruler');
    if (!host) return;
    var cv = document.createElement('canvas');
    var w = host.clientWidth || 700, h = 16;
    cv.width = w * 2; cv.height = h * 2;
    cv.style.width = w + 'px'; cv.style.height = h + 'px';
    host.appendChild(cv);
    var ctx = cv.getContext('2d');
    ctx.scale(2,2);
    var n = 56;
    for (var i=0;i<n;i++){
      var x = (w/(n-1))*i;
      var big = i%7===0;
      ctx.strokeStyle = big ? 'rgba(150,235,255,.65)' : 'rgba(120,200,240,.25)';
      ctx.beginPath();
      ctx.moveTo(x, h);
      ctx.lineTo(x, h - (big?9:4));
      ctx.stroke();
    }
  })();

  // 右栏柱状：22 根柱子共用一个节拍器。旧代码给每根柱子挂一个 setInterval，
  // HUD 亮起的瞬间会同时触发 22 次样式修改，属于纯浪费。
  var hudBars = [];
  function fill(id, n, base) {
    var host = document.getElementById(id);
    if (!host) return;
    for (var i = 0; i < n; i++) {
      var b = document.createElement('i');
      b.style.height = (base + Math.random() * 40) + '%';
      b.style.animation = 'none';
      host.appendChild(b);
      hudBars.push({ el: b, phase: Math.random() * 6.2832, speed: .7 + Math.random() * .9 });
    }
  }
  fill('bars1', 18, 20);
  fill('bars2', 22, 15);
  if (hudBars.length) {
    var barsT0 = performance.now();
    setInterval(function () {
      var t = (performance.now() - barsT0) / 1000;
      for (var bi = 0; bi < hudBars.length; bi++) {
        var hb = hudBars[bi];
        hb.el.style.height = (34 + 46 * Math.abs(Math.sin(t * hb.speed + hb.phase))) + '%';
      }
    }, (/[?&]export=1/.test(location.search) ? 600 : 120));
  }

  // 波形
  var w1 = document.getElementById('w1');
  var c1 = w1.getContext('2d');
  var t0 = performance.now();
  function drawWave(now) {
    var t = (now - t0) / 1000;
    var w = w1.width, h = w1.height;
    c1.clearRect(0, 0, w, h);
    c1.beginPath();
    for (var x = 0; x <= w; x += 2) {
      var y = h / 2 + Math.sin(x * 0.035 - t * 2.4) * h * 0.30 +
              Math.sin(x * 0.09 + t * 1.1) * h * 0.12;
      if (x === 0) c1.moveTo(x, y); else c1.lineTo(x, y);
    }
    c1.strokeStyle = 'rgba(120,232,255,.62)';
    c1.lineWidth = 1.2;
    c1.stroke();
    // 导出时把波形降到 11fps：软件渲染下每帧重绘全宽 canvas 是导出速度的头号瓶颈，
    // 而成片里波形本来就是高频抖动的，降频看不出区别。
    if (/[?&]export=1/.test(location.search)) { setTimeout(function () { drawWave(performance.now()); }, 90); return; }
    requestAnimationFrame(drawWave);
  }
  requestAnimationFrame(drawWave);
})();

  }

  // ---- 中央 DSH 粒子标 · 跟真实图标对位 ----
  // 采样安装目录里的真图标（只取深色的鲸鱼身子），拼成粒子；
  // 先在画面中心以大尺寸浮现，再缩到左上角 ≈ 侧栏图标的位置，最后随 HUD 一起淡出。
  var sealRan = false;
  function runSealAlign() {
    if (sealRan) return Promise.resolve();
    sealRan = true;

    // 中央 DSH 粒子标在 HUD 上停留足够久，再缩向官方窗口左上角的图标落点。
    // 复用同一块 #core-p：不再另开第二张粒子画布，坐标天然一致，也不会闪断。
    return new Promise(function (resolve) {
      var mark = document.getElementById('core-mark');
      if (mark) mark.classList.add('fade');
      var core = document.getElementById('core-p');
      if (!core) { setTimeout(resolve, 900); return; }
      try { core.style.animation = 'none'; } catch (e) {}
      /* 落点这一段试过两个方向，最后选「原地收拢」：
         · 试过 A：让粒子真飞到 dsh-target（42,34）。实机录出来是鲸鱼环
           撞在左上角战甲卡的头顶上，把那张卡当成了靶子，读起来是「飞错地方」。
           左上角是真实工作台图标的槽位，不是这块开屏的视觉落点。
         · 试过 B：原地缩到 0.10 留一个灰点。用户说是「中间那颗自己灭了」。
         现在取中间态：先 0.22 的进度里轻微「提一口气」放大到 1.05（预告要收），
         再用剩下 0.78 的进度收拢到 0.34，停在与 #core 徽记环同一量级的位置。
         收拢的同时粒子自己褪色、中心荡一圈波纹 —— 焦点始终在画面正中，
         不需要靠位移去制造「收进去了」的感觉。 */
      var t1 = performance.now();
      var tgEl = document.getElementById('dsh-target');
      /* 收起的那一刻，把中央那道扫描扇一起收掉：它代表「系统在扫描」，
         鲸鱼都已经收拢、要进工作台了，这道 140% 宽的锥形光还横在画面中间，
         在暗底上就是一团一直在转的雾 —— 用户看到的「结束那几秒脏了一块」就是它。
         给它 0.9 秒淡出，让视线干净地落到中央徽记上。 */
      var swEl = document.getElementById('core-sweep');
      if (swEl) {
        try {
          swEl.style.transition = 'opacity .9s ease';
          swEl.style.opacity = '0';
        } catch (e) {}
      }
      var dur = 2000;
      function step() {
        var p = Math.min(1, (performance.now() - t1) / dur);
        coreAlign.p = p;
        var s;
        if (p < .22) {
          s = 1 + 0.05 * (p / .22);              // 吸气：1.00 → 1.05
        } else {
          var q = (p - .22) / .78;
          q = q * q * (3 - 2 * q);
          s = 1.05 - (1.05 - 0.34) * q;          // 收拢：1.05 → 0.34
        }
        try { core.style.transform = 'scale(' + s.toFixed(3) + ')'; } catch (e) {}
        /* 收拢到后半程时，整张画布被缩到 0.34 —— 粒子图在这个倍率下会被双线性
           缩成一团发亮的雾，边缘全糊，读起来像「画面脏了一块」。
           所以同一段里让它按进度褪色：形还在（轮廓往中心塌），雾不留下。
           到 p=1 时只剩 0.30，紧接着让位给 #core 的真实徽记。 */
        try {
          if (p > .45) {
            core.style.opacity = String((1 - .70 * ((p - .45) / .55)).toFixed(3));
          }
        } catch (e) {}
        var target = tgEl;
        // 真实图标槽位照旧在末段淡入，但它只是「入口在哪里」的提示，
        // 不强求粒子飞过去对位。
        if (target) target.style.opacity = p > .82 ? String(Math.min(1, (p - .82) / .18)) : '0';
        if (p < 1) requestAnimationFrame(step);
        else {
          // 收拢到位那一刻，从画面正中荡开一圈 —— 这是「凝聚完成」的回信。
          // 落点从 dsh-target 挪回视口中心：粒子既然留在中心，波纹也得落在中心，
          // 否则一圈波纹在左上角、粒子在中间，两边对不上。
          try {
            var wv = document.createElement('div');
            wv.className = 'ering sm';
            wv.style.position = 'fixed';
            wv.style.left = '50%';
            wv.style.top = '50%';
            wv.style.zIndex = '36';
            document.body.appendChild(wv);
            setTimeout(function () { if (wv.parentNode) wv.parentNode.removeChild(wv); }, 1200);
          } catch (e) {}
          // 粒子已收拢成徽记大小：立刻让位置给 #core 的真实徽记，避免双影；
          // 同时把缩放写死在最终值上，之后不再逐帧重采样这张画布。
          try { core.style.opacity = '0'; } catch (e) {}
          setTimeout(resolve, 240);
        }
      }
      requestAnimationFrame(step);
    });

  }
  window.__sealAlign = runSealAlign;

  // ---- 交接 ----
  var TARGET = new URLSearchParams(location.search).get('target')
    || (window.__BOOT_CFG && window.__BOOT_CFG.target)
    || 'desktop';
  // 宿主名：通用插件版由 serve.mjs 注入 window.__BOOT_CFG 带进来；
  // 没注入就退回 DeepSeek Harness —— 老行为一个字都不变。
  var HOST_NAME = (window.__BOOT_CFG && window.__BOOT_CFG.host && window.__BOOT_CFG.host.name) || 'DeepSeek Harness';
  // 品牌位同理：插件包换宿主时改 config.json，不动页面代码
  (function applyBrand() {
    var b = (window.__BOOT_CFG && window.__BOOT_CFG.brand) || {};
    var ch = document.getElementById('brand-channel');
    if (ch && b.channel) ch.textContent = b.channel;
    var vd = document.getElementById('brand-vendor');
    if (vd && b.vendor) vd.textContent = b.vendor;
    if (b.title) document.title = b.title;
  })();

  // 并行预热：画面还在放反应堆，DSH 已经在后面起来了，交接时不用干等
  // 只有桌面端需要预拉宿主；web 与 inline（插件 iframe 形态）都没有这个接口
  if (TARGET === 'desktop') {
    try { fetch('/prewarm', { method: 'POST' }).catch(function () {}); } catch (e) {}
  }

  var handoffStatus = document.getElementById('handoff-status');
  var activeHandoffTimer = null;
  function showHandoffStatus(text, retry) {
    if (!handoffStatus) return;
    handoffStatus.textContent = '';
    handoffStatus.appendChild(document.createTextNode(text));
    if (retry) {
      var b = document.createElement('button');
      b.type = 'button';
      b.textContent = '重试连接';
      b.addEventListener('click', retry, { once: true });
      handoffStatus.appendChild(b);
    }
    handoffStatus.classList.add('on');
  }
  function clearHandoffStatus() {
    if (handoffStatus) handoffStatus.classList.remove('on');
  }

  function handoffWeb() {
    if (activeHandoffTimer) clearInterval(activeHandoffTimer);
    clearHandoffStatus();
    var tries = 0;
    activeHandoffTimer = setInterval(function () {
      fetch('/web-url').then(function (r) { return r.json(); }).then(function (s) {
        if (s && s.url) {
          clearInterval(activeHandoffTimer);
          activeHandoffTimer = null;
          clearHandoffStatus();
          setTimeout(function () {
            hudFrame.classList.add('out');
            var app = document.getElementById('app');
            app.style.transition = 'opacity 1s ease';
            app.style.opacity = '0';
            setTimeout(function () { location.href = s.url; }, 1100);
          }, 420);
        } else if (++tries === 10) {
          showHandoffStatus(HOST_NAME + ' 网页工作台仍在启动', null);
        } else if (tries >= 34) {
          clearInterval(activeHandoffTimer);
          activeHandoffTimer = null;
          showHandoffStatus('等待超时。工作台可能没有成功启动。', handoffWeb);
        }
      }).catch(function () {});
    }, 900);
  }

  function handoff() {
    // 调试开关：带 ?nohandoff=1 时只演完 HUD 不真去拉窗口。
    if (/[?&]export=1/.test(location.search)) {
      // 纯享导出不启动真实窗口，但交接段落仍按真实口径落黑：
      // 粒子对位结束 → HUD 与开屏整层淡出。以前停在 HUD 上硬凑时长，
      // 成片尾巴像忘了剪。
      hudFrame.classList.add('out');
      var app = document.getElementById('app');
      app.style.transition = 'opacity 1.4s ease';
      app.style.opacity = '0';
      // 黑场接住之后才让收尾卡浮出来：1.05s 时 app 已经淡到接近全黑，
      // 再花 1.25s 把字推上来，正好是「灯灭了，声音还在」的顺序。
      // 黑场接住之后才让收尾卡浮出来：0.9s 时 app 已经淡到接近全黑，
      // 再花 1.25s 把字推上来，正好是「灯灭了，声音还在」的顺序。
      setTimeout(function () {
        var ec = document.getElementById('endcard');
        if (ec) ec.classList.add('on');
      }, 680);
      console.log('[boot] export handoff faded to black');
      return;
    }
    if (/[?&]nohandoff=1/.test(location.search)) {
      console.log('[boot] handoff skipped by ?nohandoff');
      return;
    }
    if (TARGET === 'web') { handoffWeb(); return; }
    // ---- inline：插件形态（同源 iframe 盖在宿主页面上，2026-11-21 加）----
    // 不跳转、不拉窗口、不关自己：淡出后给父窗口发一句 done，
    // 由宿主半侧（lib/index.js 注入的 bootstrap）撤掉遮罩，露出下面早就渲染好的真界面。
    if (TARGET === 'inline') {
      if (activeHandoffTimer) clearInterval(activeHandoffTimer);
      clearHandoffStatus();
      hudFrame.classList.add('out');
      var appInline = document.getElementById('app');
      if (appInline) {
        appInline.style.transition = 'opacity 1.1s ease';
        appInline.style.opacity = '0';
      }
      // 让淡出先跑 0.9s 再报 done，宿主侧的撤遮罩再花 0.8s —— 交叉溶解，不留硬切
      setTimeout(function () {
        try { parent.postMessage({ type: 'jarvis-splash-done' }, '*'); } catch (e) {}
      }, 900);
      return;
    }
    if (activeHandoffTimer) clearInterval(activeHandoffTimer);
    clearHandoffStatus();
    fetch('/launch', { method: 'POST' }).catch(function () {});
    var tries = 0;
    activeHandoffTimer = setInterval(function () {
      fetch('/status').then(function (r) { return r.json(); }).then(function (s) {
        if (s.ready) {
          clearInterval(activeHandoffTimer);
          activeHandoffTimer = null;
          clearHandoffStatus();
          fetch('/focus', { method: 'POST' }).catch(function () {});
          setTimeout(function () {
            hudFrame.classList.add('out');
            var app = document.getElementById('app');
            app.style.transition = 'opacity 1.1s ease';
            app.style.opacity = '0';
            setTimeout(function () { try { window.close(); } catch (e) {} }, 1400);
          }, 420);
        } else if (++tries === 10) {
          showHandoffStatus(HOST_NAME + ' 正在启动，请稍候', null);
        } else if (tries >= 90) {
          // 2026-11-21 实测：桌面端冷启动主窗口要约 51 秒才出（MainWindowHandle 非零）。
          // 原来 40 次（36 秒）在"跳过开屏直接交接"的路径上会先报超时，放宽到 90 次（81 秒）。
          clearInterval(activeHandoffTimer);
          activeHandoffTimer = null;
          showHandoffStatus('工作台等待超时，可以重试连接。', handoff);
        }
      }).catch(function () {});
    }, 900);
  }

  // ---- 时间轴 ----
  var reactorScene = document.getElementById('reactor-scene');
  var reactorCanvas = document.getElementById('reactor-seq');
  var flash = document.getElementById('flash');
  var whiteout = document.getElementById('whiteout');

  // 反应堆点火：32 帧真渲序列，4300ms 播完，接 4200ms 那句 Sir
  var reactorSeq = null;
  function startReactor() {
    if (!window.ReactorSeq || !reactorCanvas) return;
    reactorCanvas.width = 1920;
    reactorCanvas.height = 1080;
    reactorSeq = window.ReactorSeq(reactorCanvas, {
      duration: 4300,
      onready: function () { if (!skipped) reactorSeq.play(); }
    });
  }
  startReactor();

  // ---- 反应堆视频层（优先）----
  // 视频是 Blender 按 1/60 秒逐帧渲出来的，镜头推进、逐层通电、最后过曝
  // 全在同一段画面里，所以这里只负责「从头播一遍」，别的什么都不做。
  var reactorVid = document.getElementById('reactor-vid');
  var vidMode = false;
  (function initReactorVideo() {
    if (!reactorVid) return;
    function useVideo() {
      if (vidMode) return;
      try {
        reactorVid.currentTime = 0;
        var p = reactorVid.play();
        if (p && p.catch) p.catch(function () {});
        vidMode = true;
        reactorVid.classList.add('on');
        if (reactorCanvas) reactorCanvas.style.display = 'none';
        if (reactorSeq) reactorSeq.pause();
      } catch (e) {}
    }
    reactorVid.addEventListener('loadeddata', useVideo);
    reactorVid.addEventListener('canplay', useVideo);
    // 视频加载失败（文件没生成/被拦）就静静回落到帧序列，不报错
    reactorVid.addEventListener('error', function () {
      console.log('[boot] reactor video unavailable, fallback to frame sequence');
    });
    try { reactorVid.load(); } catch (e) {}
  })();

  function at(ms, fn) { setTimeout(fn, ms); }

  /* 大层预热：Chromium 不会提前光栅化「还没露过面」的层，等到第一次真的上屏那一帧
     才去算整层的阴影、clip-path、canvas —— 八屏那 8 块玻璃顶出 300~400ms，
     HUD 整套侧栏顶出 500ms 级。它们各自正砸在开屏 3 秒、松手后 28 秒，
     读起来就是「卡了一下」。
     这里用 0.4% 不透明度亮两帧再压回去：这个透明度在人眼里等于全黑，
     但足够让合成器把这层栅格化并缓存。恢复走 rAF + 200ms 兜底两道，
     不会出现「清空那步没跑到，层永远停在 1%」那种事故。 */
  function warmRaster(el, tag) {
    if (!el) return;
    var po = el.style.opacity, pt = el.style.transition;
    var done = false;
    function back() {
      if (done) return;
      done = true;
      el.style.opacity = po;
      el.style.transition = pt;
    }
    el.style.transition = 'none';
    el.style.opacity = '0.004';
    /* 保持 420ms 而不是两帧：整层栅格化（侧栏的 inset 阴影、clip-path 卡片、
       引线网 SVG）在 GPU 上是要排队的，两帧太短它只做了个开头，
       真正上屏时还是要把剩下的补齐 —— 那 700ms 的采集空洞就出现在这一刻。 */
    setTimeout(back, 420);
  }

  // 第二→第三阶段的交接只由 ENTER WORKSPACE 这一下驱动。
  // 上一版我在这里挂了 at(33800) 的定时强制切换 —— 少爷还没点 ENTER，
  // 八屏语音都没播完，画面自己就跳到第三阶段了。那等于把「推进」这件事
  // 整个废掉：开屏动画的节奏感就是靠「你按下去，它才往下走」撑着的。
  // 现在这一段整段删除，所有交接仍然只在 handleEnter 里发生。

  // 八屏这一整层先悄悄光栅化一次（上面 warmRaster 的注释）。0.3 秒时画面还是反应堆，
  // 它按 0.4% 亮两帧，肉眼没有区别。
  at(300, function () { warmRaster(modulesHost, 'modules'); });

  // 六扇区逐个通电：与 Blender 里 SEG 关键帧 f28+i*4 对齐（24fps → 每格 167ms）
  for (var si = 0; si < 6; si++) {
    (function (i) {
      at(1167 + i * 167, function () {
        if (window.SFX) window.SFX.spark(0, 1 + i * 0.07);
      });
    })(si);
  }

  // Sir 这句以前一句字幕都没有 —— 漂泊者点名要求「每一句语音都要有字幕」
  // 2026-11-21：这句原来只念了「Sir.」一个词（mp3 本体就是单词），字幕却写了整句，
  // 听感就是「只有先生、后半句没声音」。已重生成完整句（2.38s），并提前到 3700 起播，
  // 让它在 6.4 的白场之前说完；字幕长度改按音频实测走，不再写死 3000。
  at(3400, function () {
    var sb = window.subFor ? window.subFor('sir') : { zh: '先生，正在启动系统。', en: 'Sir, starting up the system.' };
    showSub(sb.zh, sb.en, subHoldForKey('sir', 420));
    play('sir');
  });
  at(5400, function () {
    if (window.SFX) window.SFX.whoosh();
    reactorScene.classList.add('pass');
    document.getElementById('panels').classList.add('dim');
  });
  // 白光在推镜推满（5400 + 850ms）之后才爆 —— 参考片 ig1-07/08 先推成三角特写，
  // ig1-09 才是纯白。原来两件事同时起步，穿越感被削掉一半。
  at(6250, function () { flash.classList.add('go'); });
  at(6400, function () {
    whiteout.classList.add('go');
    /* 星云这张 WebGL 画布第一次「上屏」时，合成器要新建一层、把整张 1600×900
       的纹理登记进去。实测这一下在 7.6 秒那一帧顶出 450ms —— 正好是它该淡入的
       一刻，于是观众看到的是「星云出现时卡一下」。
       所以趁这一帧全屏白场把层先挂进合成树，opacity 用 inline 压到 0（画布是黑的，
       不显示），7 秒后 fadeUp 依然从 0 抬起，观感完全不变。 */
    try {
      if (nebulaReady) {
        nebulaCanvas.classList.add('on');
        nebulaCanvas.style.opacity = '0';
      }
    } catch (e) {}
  });
  at(7200, function () {
    if (window.SFX) { window.SFX.ambient(true); window.SFX.swell(); }
    reactorScene.classList.add('gone');
    // 八块面板不能跟白光同一帧就「全亮」。白光还剩 .3 的亮度时面板猛地恢复，
    // 逐帧差会直接跳一档。挪到 8.6 秒、等白光退到 .05 以下再缓缓回位。
    setTimeout(function () {
      document.getElementById('panels').classList.remove('dim');
    }, 1400);
    // 丝带先出：散开态起伏，这才是参考片前半段那个「像丝带一样不断起伏的东西」
    try {
      if (ribbonRt) {
        ribbonCanvas.classList.add('on');
        ribbonRt.fadeIn();
        ribbonRt.setForm(0);
      }
    } catch (e) {}
    // 星云主体立刻跟上，只等 900ms 让白光的余晖退干净。
    // 原来是 3000ms —— 白光 6400 退、星云 10200 才亮，中间三秒多基本是一片黑，
    // 看着就是「卡住了」。fibre 层先顶着那 900ms。
    // 星云主体提前到白光还剩一层薄雾时就挂上去：交叉溶解，而不是「先黑一下再亮」。
    // 原来是 900ms（白光退到 .05 才开始），中间那一小段空档也是衔接不顺的来源。
    nebulaStageOn = true;
    setTimeout(function () {
      if (!nebulaReady) return;
      nebulaCanvas.classList.add('on');
      // 星云在后台已经跑了好几秒，class 一加上就是「满亮」—— 从黑底直接跳到一团满亮的
      // 星云，这就是 8.7 秒那根尖峰。这里用 rAF 把 inline opacity 从 0 抬到 1，
      // 和装置淡出/白光的余晖做 1.1 秒的交叉溶解，而不是硬切。
      var nf0 = performance.now();
      nebulaCanvas.style.opacity = '0';
      (function fadeUp() {
        var p = Math.min(1, (performance.now() - nf0) / 1100);
        nebulaCanvas.style.opacity = (p * p * (3 - 2 * p)).toFixed(4);
        if (p < 1) requestAnimationFrame(fadeUp);
        else nebulaCanvas.style.opacity = '';   // 交回 CSS 的 1，值相同，无跳变
      })();
    }, 420);
    // 丝带收拢节奏：先自由飘 0.6 秒，再用 0.9 秒收满贴合
    setTimeout(function () { if (ribbonRt) ribbonRt.setForm(0.45); }, 600);
    setTimeout(function () { if (ribbonRt) ribbonRt.setForm(1); }, 1500);
    // HUD 的 DOM 和那几块 canvas 得预热。原来是在点 ENTER 的那一帧才 initHud()，
    // 那一帧要建整套侧栏/面板/多条绘制循环 + 起鲸鱼粒子，一帧掉下去，
    // screencast 上就是 28.2 秒那个 11.6 的突变（画面直接跳过一段动画）。
    // 现在趁星云自己在说话的空档把 HUD 静默建好，ENTER 那一刻只是「点亮」。
    setTimeout(function () {
      if (window.__hudInited) return;
      try { window.__hudInited = true; initHud(); } catch (e) {}
      // 之前这里做过一次「0.01 预热」（把 hudFrame 的 inline opacity 设成 0.01 再清掉），
      // 想提前光栅化整层。结果是个坑：inline opacity 会盖住 .on 的 opacity:1，
      // 一旦清空那步没跑到，HUD 就永远停在 1% —— 画面看着就是「第三阶段根本没出来」。
      // 预热撤掉，防卡顿只靠 will-change 建层。
    }, 2000);
    // 星云先自己舒展一次，再开口说 I'm here
    // 星云先自己舒展一次，再开口说 I'm here。
    // 原来 0.82 → 0.16 是掉一半，那一瞬亮度直接塌一档；现在 0.70 → 0.40，落差收窄。
    try {
      if (window.__nebulaRt && window.__nebulaRt.setEnergy) {
        window.__nebulaRt.setEnergy(0.70);
        setTimeout(function () { window.__nebulaRt.setEnergy(0.40); }, 760);
      }
    } catch (e) {}
    // 场景底跟星云一起浮上来：白光退成薄雾的时候工坊才「显影」，
    // 比星云晚 240ms 起步、1.7 秒推到位，读数上还带着一点镜头安定的推近（1.02 → 1.0）。
    try {
      var labEl0 = document.getElementById('lab-bg');
      if (labEl0) {
        var lb0 = performance.now() + 240;
        (function labUp() {
          var p = Math.max(0, Math.min(1, (performance.now() - lb0) / 1700));
          var e = p * p * (3 - 2 * p);
          labEl0.style.opacity = (0.88 * e).toFixed(3);
          labEl0.style.transform = 'scale(' + (1.02 - 0.02 * e).toFixed(4) + ')';
          if (p < 1) requestAnimationFrame(labUp);
        })();
      }
    } catch (e) {}
  });
  // 星云段有近二十秒，中间必须给两次「结构呼吸」，否则就是一团一直在转的光。
  // 之前压到 0.14 / 0.12，本意是「别抽搐」，结果两下都落在看不见的区间里 ——
  // 用户反馈「没有脉搏感」。现在回到 0.62 / 0.55，并把 shader 侧对 pump 的
  // 响应系数一起抬（亮度 ×0.42、半径 ×0.070、bloom ×0.26、核心光 ×0.085），
  // 衰减也从 0.78 放到 0.55，一次约 1.8 秒 —— 像心跳，不像抽搐。
  at(11200, function () {
    try { if (window.__nebulaRt && window.__nebulaRt.pulse) window.__nebulaRt.pulse(0.62); } catch (e) {}
  });
  at(16600, function () {
    try { if (window.__nebulaRt && window.__nebulaRt.pulse) window.__nebulaRt.pulse(0.55); } catch (e) {}
  });
  /* HUD 的 DOM 与那几张 canvas 以前是在点击 ENTER 那一帧建的：那一刻同时要
     收星云、关八屏、建整套侧栏面板，一帧里挤了三条重活，实测帧时间冲到 550ms，
     就是交接时那一下"顿"。现在提前在星云稳定段（21 秒）静默预建，
     点击时只剩"加 class"，那一帧就干净了。画面此刻是一团在呼吸的星云，
     建 DOM 这一下掉一两帧看不出来。 */
  at(21000, function () {
    if (window.__hudInited) return;
    try { window.__hudInited = true; initHud(); } catch (e) {}
    /* HUD 这套侧栏 + 面板 + 引线网第一次上屏时，光栅化顶出 500ms 级 ——
       而那一刻正是松手之后「第三阶段要露出来」的时候。星云还满屏亮着，
       这层按 0.4% 亮两帧谁都看不出来，但整套栅格化就提前付掉了。 */
    setTimeout(function () { warmRaster(hudFrame, 'hud'); }, 300);
  });
  // 白屏 whiteHold 是 6400 起、16%~30%（6912~7360）到最白，之后才开始退。
  // 速度线压在这个窗口里，正好和「白光退去先露白色亮点」对得上。
  at(7280, function () {
    if (warpPin !== null) { window.__warpDbg = { stage: 'pinned-skip-play', pin: warpPin }; return; }
    if (warp) warp.play();
  });
  // ?warp=0.45 → 把速度线钉在某个进度不动。调参和截图取证用：
  // 真实播放窗口只有 1.45 秒，页面加载又要两秒，靠 wait 猜时机根本对不准。
  at(7500, function () {
    if (warpPin === null || !warp) {
      window.__warpDbg = { stage: 'pin-skip', pin: warpPin, hasWarp: !!warp };
      return;
    }
    try {
      warp.renderAt(warpPin);
      window.__warpDbg = { stage: 'pin-drawn', pin: warpPin };
    } catch (e) {
      window.__warpDbg = { stage: 'pin-error', pin: warpPin, err: String(e) };
    }
  });
  // I'm here 说完才放八块屏：以前写死 11.2 秒，音频一长就被切成半句话
  at(8200, function () {
    var sbh = window.subFor ? window.subFor('imhere') : { zh: '我在这儿。', en: "I'M HERE" };
    showSub(sbh.zh, sbh.en, subHoldForKey('imhere', 600));
    // 视觉先亮：八块屏在这句说的时候就开始分批淡入（参考片就是这个层次）
    if (!skipped && !entered) revealPanels();
    // 可点必须等这句说完。原来 8200 一到就把 pointerEvents 打开，手指一快点下去，
    // 新点的那句立刻把 I'm here 掐断 —— 听感就是"抢话"。
    // playWait 的 guard 已经收紧到「实测时长 + 450ms」，最坏也就等 2.2 秒，
    // 不会退回旧版"站在这儿点什么都没反应"的毛病。
    playWait('imhere').then(function () {
      if (!skipped && !entered) enablePanels();
    });
  });

  // ---- Esc 跳过 ----
  var skipped = false;
  function skipAll() {
    if (skipped) return;
    skipped = true;
    stopVoice();
    if (window.SFX) window.SFX.ambient(false);
    try {
      if (reactorVid) { try { reactorVid.pause(); } catch (e) {} }
      if (reactorSeq) reactorSeq.holdLast();
      reactorScene.classList.add('gone');
      if (warp) warp.stop();          // Esc 跳过时把速度线一起掐掉，别留在屏上
      if (window.__nebulaRt && window.__nebulaRt.setEnergy) window.__nebulaRt.setEnergy(0);
    } catch (e) {}
    hudFrame.classList.add('on');
    if (!window.__hudInited) { window.__hudInited = true; initHud(); }
    window.__bootEntered = true;
    showSub('已跳过启动动画', 'SKIP TO WORKSPACE', 2200);    setTimeout(handoff, 900);
  }
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') skipAll();
  });

  // ---- 进入工作台 ----
  var entered = false;
  enterBtn.addEventListener('click', function () {
    if (entered) return;
    entered = true;
    // 回手一下：按钮按下 + 两圈扩散。人点完必须有东西在动，
    // 否则从「点」到「星云开始缩」之间那半秒读起来像没反应。
    try {
      var rings = document.getElementById('enter-rings');
      if (rings) {
        for (var ri = 0; ri < 2; ri++) {
          (function (delay) {
            setTimeout(function () {
              var el = document.createElement('div');
              el.className = 'ering';
              // 第二圈晚 130ms、稍细一点，两圈错开才有「扩散」而不是「放大」
              if (delay) { el.style.borderColor = 'rgba(150,240,255,.30)'; el.style.animationDelay = '0s'; }
              rings.appendChild(el);
              setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 1300);
            }, delay);
          })(ri * 130);
        }
      }
    } catch (e) {}
    stopVoice(); // 顶掉还在播的简报，免得跟进入播报叠成两层声
    if (window.SFX) { window.SFX.confirm(); window.SFX.ambient(false); }
    var sbe = window.subFor ? window.subFor('enter') : { zh: '正在进入工作台。', en: 'Entering workspace.' };
    showSub(sbe.zh, sbe.en, subHoldForKey('enter', 700));
    var said = playWait('enter');
    enterBtn.style.pointerEvents = 'none';
    // 收拢这一段用同一条曲线把能量也压下去，别再单独提亮一下。
    // 原来先 setEnergy(0.92) 再 disperse()，等于「先亮一档、再炸开」，
    // 那两下就是 28.5~30 秒那一簇尖峰。这里能量从当前档位平滑落到 0.30，撒开也撤掉。
    if (window.__nebulaRt && window.__nebulaRt.setEnergy) {
      window.__nebulaRt.setEnergy(0.30);
    }
    // 按下那一刻给星云一次回弹：整团先被「捏」一下再往里收。
    // 幅度 0.55（不是 1）—— 收拢的 scale 主导，脉冲只负责在开头补一点触感，
    // 不然点下去到开始缩小之间有半拍空白，像按钮没接上电。
    try {
      if (window.__nebulaRt && window.__nebulaRt.pulse) window.__nebulaRt.pulse(0.55);
    } catch (e) {}
    // 收拢这两秒必须完全平顺：这段时间把「大喘气」禁掉。
    // 否则 ENTER 语音一开口就触发一次吸气，整团亮一档再张开 2%，
    // 和「往里收」正好打架 —— 28.3 秒那根 10.5 的尖峰就是它。
    try { if (window.__nebulaRt && window.__nebulaRt.calm) window.__nebulaRt.calm(2.6); } catch (e) {}
    /* 八屏退场：原来是 modulesHost 整层一句 remove('on') 直接掉到 0 —— 八块屏在同一帧
       一起消失，这就是「二阶段转三阶段」最生硬的地方。
       现在改成"关机序列"，但**不再用 8 个 setTimeout 各写一次 style**：
       那 8 次写样式在 0.62 秒里各触发一次重排/重绘，实测这一段的帧时间冲到 262ms。
       改成一次遍历挂 class，延迟交给 CSS 的 transition-delay —— 主线程只跑一趟，
       合成线程自己按 78ms 的节奏把 8 块屏依次关掉。 */
    try {
      /* 注意：`#modules` 那一层（.p3）在真机上从来没 on 过 —— 画面里看到的八块屏
         是 `#panels`（z 6）里 makePanel 建的那一套。以前这套关机序列打在 .p3 上，
         等于打在空气上：点了 ENTER 之后八块屏其实一直亮着，等 HUD 整层盖上来才「消失」，
         那一帧就是逐帧差 14 的硬切。
         现在真正逐块关的是 #panels 里的 8 块：一次性把 transition 与延迟写进 inline
         （同一帧只算一次样式），合成线程按 78ms 的错峰节奏逐块熄灯。 */
      var stageEl = document.getElementById('panels');
      var p3s = Array.prototype.slice.call(
        (stageEl || modulesHost).children || []);
      var closeOrder = [0, 5, 3, 6, 1, 4, 2, 7];
      p3s.forEach(function (p, i) {
        var k = closeOrder.indexOf(i);
        if (k < 0) k = i;
        try {
          /* .p3 的 opacity 由入场动画 `p3In ... both` 占着（高于 inline style），
             所以这里不写 transition + opacity，而是用一条同名的关机动画把控制权接过来：
             from 取各自的 var(--op)，to 收到 0，延迟 82ms 逐块错开。 */
          p.style.animation = 'p3Out .58s cubic-bezier(.4,0,.5,1) ' + (k * 118) + 'ms both';
          p.style.transformOrigin = '50% 50%';
        } catch (e) {}
      });
      /* 动画里已经写了 to{opacity:0}，这里不用再补 inline 目标值。 */
      setTimeout(function () { modulesHost.classList.remove('on'); }, 820);
    } catch (e) { modulesHost.classList.remove('on'); }
    statusbar.classList.remove('on');
    enterBtn.classList.remove('on');
    // 白光球如果还挂在画面上（动画 fill 卡住），进 HUD 前必须摘掉
    flash.classList.remove('go');
    flash.style.opacity = '0';
    // 星云要在这时候退场。disperse() 只是让它散开，画布还立在那儿，
    // 散开的粒子雾会铺满全屏压在 HUD 底下。
    // 交接用逐帧推进（不用 CSS transition）：真实浏览器里两者等价，
    // 但导出是 tick 虚拟时钟，CSS 过渡会按真实时间跑，成片里就变成一帧跳变。
    try {
      if (window.__bootCore) window.__bootCore();
      // HUD 的 DOM 和那几块 canvas 必须提前静默建好。
      // 旧版把它塞在 850ms 后那句 setTimeout 里，跟「露出」同一帧做，
      // 那一帧要建整套侧栏/面板/多条绘制循环，必然掉帧 —— 读起来就是衔接处卡一下。
      if (!window.__hudInited) { window.__hudInited = true; initHud(); }
      // 徽记环比鲸鱼晚 300ms 起 —— 两个东西同时冒出来会叠成一团亮，读成「闪」。
      var coreEl = document.getElementById('core');
      if (coreEl) setTimeout(function () { coreEl.style.opacity = '1'; }, 300);
      var nc2 = nebulaCanvas;
      var cp2 = document.getElementById('core-p');
      if (cp2) { cp2.style.opacity = '0'; cp2.style.transformOrigin = '50% 50%'; cp2.style.animation = 'none'; }
      var bt0 = performance.now();
      // 交接分两拍，不再同时做「缩」和「淡」：
      // 同时做会读成「一团雾原地糊掉」，看不出是收拢进去的。
      // 前 45% 只收拢（opacity 保持 1，轮廓还在，有形体感），
      // 后 65% 才淡出，同一段里让鲸鱼粒子从 0 连续涨到 1 —— 交叉溶解，不留跳变。
      // 交接拉长到 2.6 秒：2.2 秒时前段收拢的斜率太陡，
      // 逐帧差在点击后 0.3 秒那一下顶到 10 —— 眼睛读成「噗地亮一下」。
      // 时间摊开之后，同一段位移被切成更多帧，观感是「慢慢塌进去」。
      /* 交接从 2600 收到 2200：2.6 秒里八屏已经在 0.55 秒内关完，剩下的 2 秒
         画面上只有一团正在缩的星云，等于是空窗。压到 2.2 秒，鲸鱼成形刚好接上
         HUD 绽开，中间不再留一段"什么都没有"的时间。 */
      var dur = 2200;
      // 丝带层（ribbon）和星云层是两张画布，必须用同一条曲线一起退。
      // 原来 ribbonCanvas 是在交接后一句 classList.remove('on') 直接摘掉的，
      // 也就是硬切 —— 那一帧丝带会整层消失，缩小的观感就断在这儿。
      var rc2 = ribbonCanvas;
      // 场景底也要跟着退。它原本是由 rAF 淡进来的，这里必须在开头把「当前值」抓一次，
      // 不能每帧去读 style.opacity —— 那等于每帧触发一次样式解析。
      var labEl = document.getElementById('lab-bg');
      var labOp0 = labEl ? (parseFloat(labEl.style.opacity) || 0) : 0;
      // 轻微向外推一次就锁住：读起来是「穿过工坊」，又不让整张图每帧重采样
      if (labEl) labEl.style.transform = 'scale(1.04)';
      nc2.style.transformOrigin = '50% 50%';
      (function blend() {
        var raw = Math.min(1, (performance.now() - bt0) / dur);
        var sq = raw < 0.45 ? raw / 0.45 : 1.0;
        // 淡出推迟到 42%：先让轮廓完整地缩一段，形体立住之后再化开。
        // 原来 35% 就开始淡，缩和淡完全重叠，读成「一边缩一边被擦掉」。
        var fq = raw < 0.42 ? 0.0 : (raw - 0.42) / 0.58;
        sq = sq * sq * (3 - 2 * sq);
        fq = fq * fq * (3 - 2 * fq);
        // 淡出末段再加速一点：前段保住形体，最后 0.3 秒干脆走干净，不留残雾。
        fq = Math.pow(fq, 1.55);
        /* 先"提一口气"再收：按下头 0.55 秒里整团往外撑 3.5%，然后才往里塌。
           这一下是点击的回信，也给"收拢"一个反向的起始动量 ——
           只有单向地缩小，读起来像被谁抽走了。 */
        var grow = Math.sin(Math.min(1, raw / 0.26) * Math.PI) * 0.035;
        nc2.style.transform = 'scale(' + ((1 - 0.46 * sq) + grow).toFixed(4) + ')';
        nc2.style.opacity = (1 - fq).toFixed(4);
        // 不再逐帧写 filter: brightness。每帧改一次 filter 就要重算一次合成层，
        // 而这一层底下还有 8400 纤维在跑 —— blend 那 2.2 秒的顿感一大半来自这里。
        // 「缩到尽头变暗」改为把 scale 收得更狠一点，靠体积减小表达亮度下落。
        if (rc2) {
          rc2.style.transformOrigin = '50% 50%';
          rc2.style.transform = 'scale(' + ((1 - 0.46 * sq) + grow).toFixed(4) + ')';
          rc2.style.opacity = (1 - fq).toFixed(4);
        }
        if (cp2) cp2.style.opacity = Math.min(1, fq * 1.55).toFixed(4);
        /* 鲸鱼是"凝聚出来的"，不是"换上去的"：从 0.62 长到 1.00 一路跟上星云塌缩，
           尺寸从小往大长，读成"星云里浮出形体"；反过来（1.8 → 1）读成"大雾缩成小图"。
           两段交叉溶解，不留跳变。 */
        if (cp2) cp2.style.transform = 'scale(' + (0.62 + 0.38 * fq).toFixed(4) + ')';
        // 背景在这 2.2 秒里要最先退干净：
        //   ① 它是全屏位图，和 HUD 同时变透明会在那一帧叠出双份重绘；
        //   ② 观感上也要它先走 —— 先离开工坊，再看见工作台。
        // 用 0.46 的独立进度（约 1.01 秒就归零），比星云早一秒。
        // 只写 opacity，transform 在开头设一次就固定 —— 每帧写 scale 等于每帧重采样整张 1661px 的图。
        if (labEl) {
          labEl.style.opacity = (labOp0 * Math.max(0, 1 - raw / 0.46)).toFixed(3);
        }
        if (raw < 1) requestAnimationFrame(blend);
        else {
          // 收尾延迟 220ms：等最后一帧的 opacity 真正画上去，再摘 class 和清 style。
          // 同一帧里做这两件事，会出现「最后一帧还带着 transform、下一帧突然复位」的一跳。
          setTimeout(function () {
            nc2.classList.remove('on');
            nc2.style.transform = '';
            nc2.style.opacity = '';
            if (rc2) {
              rc2.classList.remove('on');
              rc2.style.transform = '';
              rc2.style.opacity = '';
            }
            if (cp2) cp2.style.opacity = '1';
            if (cp2) cp2.style.transform = '';
            // 背景到这里必须是 0 且不再回来：第三阶段是纯深空，底下压着一张工坊会闷。
            if (labEl) { labEl.style.opacity = '0'; labEl.style.transform = 'scale(1.06)'; }
          }, 220);
        }
      })();
    } catch (e) {}
    var sealDone = new Promise(function (resolve) {
      setTimeout(function () {
        /* HUD 不再「啪」一下整层亮出来：先以 1.03 的放大、opacity 0 站在位，
           再过渡回 1.00 / 1.0，用时 1.05 秒。星云尾段还在塌，两段交叉，
           读成「工坊塌下去、工作台从里面绽出来」；原来是 1.7 秒的纯淡入，
           中间有一拍是「黑底上先出现一堆线、再慢慢变实」。 */
        try {
          hudFrame.style.transition = 'opacity 1.05s ease';
          hudFrame.style.transformOrigin = '50% 50%';
        } catch (e) {}
        hudFrame.classList.add('on');
        try {
          requestAnimationFrame(function () {
            setTimeout(function () {
              if (hudFrame.classList.contains('out')) return;
              hudFrame.style.transform = '';
            }, 1150);
          });
        } catch (e) {}
        if (!window.__hudInited) { window.__hudInited = true; initHud(); }        window.__bootEntered = true;
        // 先让中央粒子在 HUD 上呼吸一会儿，再缩到左上角对位。
        // 原来 HUD 一亮就立刻对位，粒子只存在了 0.85 秒，等于没有。
        // 4200 → 2600：鲸鱼在正中停留 1.7 秒够读清轮廓，同时把「飞向落点」
        // 整段从 35.8s 提到 34.2s，落点之后还有 2 秒稳态可以看，
        // 不再被收尾淡出整段吃掉（以前 38s 就整层暗下去，落点等于没演）。
        setTimeout(function () {
          if (window.__sealAlign) window.__sealAlign().then(resolve);
          else resolve();
        }, 2600);
      }, 1800);
    });
    // 播报说完 + 粒子标跟真实图标对位完成，才交接 —— 以前 3.85 秒就切走，长句会被掐断
    Promise.all([said, sealDone]).then(function () {
      // 700 → 2000：粒子刚吸进落点就整层淡出，等于把「吸附」这个动作删了。
      // 留 2 秒，让落点波纹荡完、dsh-target 图标稳稳亮着，再收。
      setTimeout(handoff, 2000);
    });
  });

  window.__boot = { defs: defs, nebulaReady: function () { return nebulaReady; } };
})();

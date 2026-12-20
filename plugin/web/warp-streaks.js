/* AEMEATH-ORIGIN · Aemeath 自产资产（AEMEATH 开屏插件 · 通用宿主版）· 2026-11-21 */
/*!
 * warp-streaks.js —— 白光退去瞬间的径向速度线
 *
 * 需求原文（docs/brief.md §2 白光穿越与星云唤醒）：
 *   「白光退去先露白色亮点；近处粒子向两侧飞掠，远处粒子留中轴」
 *
 * 为什么单独一层 canvas、不塞进 render-nebula3.js：
 *   星云是 Points 点云，靠加法混合发光，那套 uniform 已经压得很紧（energy /
 *   disperse / fade / amp 一起控制呼吸与散场）。速度线要的是「线段 + 拖尾」，
 *   只在 1 秒多里存在，混进去会让本来就不宽裕的状态机更难推理；单独一层还能
 *   在不在播的时候彻底不画，零开销。
 *
 * 为什么不用 CSS：
 *   CSS 造不出「近处快、远处留中轴」的差别 —— 那要求每条线按自己的径向位置
 *   算速度和长度，只有逐帧算才有真的穿越感。纯 CSS 做出来是一圈等速扩散的
 *   光环，看着像特效贴图，不像在穿过什么东西。
 *
 * 用法：
 *   var warp = WarpStreaks(canvas, { count: 210, duration: 1.15 });
 *   warp.play();   // 播一次，自己会收尾并清画布
 *   warp.stop();   // 提前掐掉（Esc 跳过时要调）
 */

(function () {
  'use strict';

  var TAU = Math.PI * 2;

  function WarpStreaks(canvas, opts) {
    opts = opts || {};
    if (!canvas) return null;
    var ctx = canvas.getContext('2d');
    if (!ctx) return null;

    var DPR_CAP = 2;
    var W = 1, H = 1, dpr = 1, cx = 0.5, cy = 0.5, maxR = 1;
    var N = opts.count || 560;
    var DURATION = opts.duration || 1.45;      // 秒
    var streaks = [];
    var tStart = -1;
    var raf = 0;
    // 最近一次 renderAt 的进度。重设 canvas.width 会整块抹掉画布，
    // 所以 resize 之后必须按这个进度重画一次，否则定格画面直接消失。
    var lastP = null;

    // 固定种子：每次开屏的速度线形状一致，取景和取色才可复现。
    var baseSeed = (opts.seed === undefined ? 20261118 : opts.seed) | 0;
    var seed = baseSeed;
    function rnd() {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    }

    function resize() {
      dpr = Math.min(window.devicePixelRatio || 1, DPR_CAP);
      W = canvas.clientWidth || window.innerWidth || 1;
      H = canvas.clientHeight || window.innerHeight || 1;
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      cx = W * 0.5;
      cy = H * 0.5;
      maxR = Math.hypot(W * 0.5, H * 0.5);
    }

    function build() {
      seed = baseSeed;                         // 每次重建都从同一个种子出发
      streaks.length = 0;
      for (var i = 0; i < N; i++) {
        streaks.push({
          ang: rnd() * TAU,
          // 起点都压在中轴附近（0.02~0.14 屏半径）：这就是需求里「远处粒子留中轴」
          // 那半句 —— 起步位置小，观感是光从中心涌出来，不是整屏平均撒出去。
          r0: 0.02 + rnd() * 0.12,
          delay: rnd() * 0.22,                 // 错峰：一起射出去像烟花，不像穿越
          // 速度区间收窄：太快的那批会在生命期后半段飞出画面被裁掉，
          // 结果就是「前半段密密麻麻、后半段空掉」。0.55~1.10 能全程留在屏内。
          speed: 0.55 + rnd() * 0.55,
          len: 0.028 + rnd() * 0.085,
          wid: 0.9 + rnd() * 1.9,
          alpha: 0.10 + rnd() * 0.17,
          cool: rnd()                          // 0 偏白 → 1 偏冷青
        });
      }
    }

    function smooth(a, b, x) {
      if (b <= a) return x >= b ? 1 : 0;
      var u = (x - a) / (b - a);
      if (u <= 0) return 0;
      if (u >= 1) return 1;
      return u * u * (3 - 2 * u);
    }

    function stop() {
      tStart = -1;
      lastP = null;
      if (raf) { cancelAnimationFrame(raf); raf = 0; }
      ctx.clearRect(0, 0, W, H);
      canvas.style.opacity = '0';
    }

    function drawAt(p) {
      ctx.clearRect(0, 0, W, H);
      if (!(p >= 0) || p >= 1) return;

      // 整体包络：前 12% 快速亮起（白光刚好退到能看见东西），60% 之后收。
      // 中段才是「飞掠」最猛的区间，两头都该软。
      var env = smooth(0, 0.22, p) * (1 - smooth(0.58, 1.0, p));

      ctx.globalCompositeOperation = 'lighter';
      ctx.lineCap = 'round';

      for (var i = 0; i < streaks.length; i++) {
        var s = streaks[i];
        var lp = (p - s.delay) / Math.max(0.05, 1 - s.delay);
        if (lp <= 0) continue;
        if (lp > 1) lp = 1;

        // 速度随半径增大：屏幕边缘（近处）飞得快、中轴（远处）慢慢挪 ——
        // 这就是「近处粒子向两侧飞掠，远处粒子留中轴」的透视压缩。
        // 指数 1.35 + 总幅 0.92：既保留越飞越快的加速感，又能让每条线在整个
        // 生命期里都留在屏内，不会后半段集体飞出画面把画面抽空。
        var rNorm = s.r0 + Math.pow(lp, 1.35) * 0.92 * s.speed;
        if (rNorm > 1.15) continue;
        var r = rNorm * maxR;

        // 中轴这片要留空。需求原话是「近处粒子向两侧飞掠，远处粒子留中轴」。
        // 范围别开太大：开到 0.40 时，线在中段（rNorm 还只有 0.25~0.40）全落在
        // 压制区里，整层直接看不见了。0.07~0.22 只压最中心那条通道就够。
        var axisFade = smooth(0.07, 0.22, rNorm);

        var lenPx = s.len * (0.35 + lp * 1.25) * s.speed * maxR;
        var tailFade = 1 - smooth(0.72, 1.0, lp);

        var a = s.alpha * env * axisFade * tailFade;
        if (a <= 0.004) continue;

        var ca = Math.cos(s.ang), sa = Math.sin(s.ang);
        var x0 = cx + ca * r, y0 = cy + sa * r;
        var x1 = cx + ca * (r + lenPx), y1 = cy + sa * (r + lenPx);

        // 白 → 冷青：需求要「细密冷青蓝 + 少量冷白」，所以多数偏青、少数近白
        var cc = s.cool;
        var rr = Math.round(210 + 45 * (1 - cc));
        var gg = Math.round(240 + 15 * (1 - cc));
        ctx.strokeStyle = 'rgba(' + rr + ',' + gg + ',255,' + a.toFixed(3) + ')';
        ctx.lineWidth = s.wid;
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.lineTo(x1, y1);
        ctx.stroke();
      }

      ctx.globalCompositeOperation = 'source-over';
    }

    function frame(now) {
      raf = 0;
      if (tStart < 0) return;
      var p = ((now - tStart) / 1000) / DURATION;
      drawAt(p);
      if (p >= 1) { stop(); return; }
      raf = requestAnimationFrame(frame);
    }

    function play() {
      resize();
      build();
      canvas.style.opacity = '1';
      tStart = performance.now();
      if (!raf) raf = requestAnimationFrame(frame);
    }

    resize();
    window.addEventListener('resize', function () {
      resize();
      // resize() 里重设 canvas.width 会把画布整个抹掉。
      // 播到一半 → 重建一次线段（长度按 maxR 算，不重建会拉伸变形）；
      // 定格状态 → 按记录的进度重画，不然那一帧就白画了。
      if (tStart >= 0) { build(); return; }
      if (lastP !== null) { build(); drawAt(lastP); }
    });

    return {
      play: play,
      stop: stop,
      // 同步画到指定进度（0..1）。给无头验证和调参用：
      // 真实播放窗口只有 1.45 秒，而页面加载本身要两秒左右，截图时机差一点
      // 就整段错过 —— 之前「一次看得见、一次看不见」全是撞运气，不是参数问题。
      renderAt: function (p) {
        resize();
        if (!streaks.length) build();
        lastP = Math.max(0, Math.min(0.999, p));
        canvas.style.opacity = '1';
        drawAt(lastP);
      },
      info: function () {
        return { count: N, duration: DURATION, playing: tStart >= 0 };
      }
    };
  }

  window.WarpStreaks = WarpStreaks;
})();

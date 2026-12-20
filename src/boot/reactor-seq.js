/* ============================================================
   reactor-seq.js — 反应堆点火序列播放器
   ------------------------------------------------------------
   为什么要有它：
   以前的反应堆是拿一张静态 PNG 配 CSS 滤镜假装「渐亮」，分层点亮
   是拿四个 radial-gradient 遮罩硬切的，边缘一看就假。
   2026-11 起改成 Blender 真渲的点火序列（32 帧 / 4 秒 / 1920x1080），
   白色核心先跳、六个扇区逐个通电、最后光栅与外环亮起。

   为什么要「叠化」而不是逐帧硬切：
   32 帧铺 4 秒 = 8fps，直接播会像幻灯片。相邻两帧之间用小比例 alpha
   混合，视觉上接近 30fps 的连续变亮，又不丢关键帧的锐利度。

   接口：
     var seq = ReactorSeq(canvas, { duration: 4000, onready: fn });
     seq.play()      从头播
     seq.holdLast()  立刻停在最后一帧（跳过用）
     seq.pause() / seq.resume()
   ============================================================ */
(function () {
  'use strict';

  // Blender 渲的帧号：1, 4, 7 ... 94，共 32 张
  var FRAME_NUMBERS = [];
  for (var i = 0; i < 32; i++) FRAME_NUMBERS.push(1 + i * 3);

  function pad6(n) {
    var s = String(n);
    while (s.length < 6) s = '0' + s;
    return s;
  }

  // 点火曲线：开头要「一下子跳起来」，后段变慢收敛
  function easeIgnite(p) {
    if (p <= 0) return 0;
    if (p >= 1) return 1;
    return 1 - Math.pow(1 - p, 2.35);
  }

  window.ReactorSeq = function (canvas, opts) {
    opts = opts || {};
    var base = opts.base || 'assets/reactor-seq/';
    var prefix = opts.prefix || 'rx-';
    var ext = opts.ext || '.jpg';
    var duration = opts.duration || 4000;

    var ctx = canvas.getContext('2d', { alpha: true });
    var imgs = new Array(FRAME_NUMBERS.length);
    var finished = 0;
    var ready = false;
    var started = false;
    var running = false;
    var t0 = 0;
    var elapsed = 0;
    var rafId = 0;

    // ---- 预载全部帧。单张失败也计数，免得一张坏图卡死整个动画 ----
    function onOne() {
      finished++;
      if (finished === FRAME_NUMBERS.length) {
        ready = true;
        if (opts.onready) opts.onready();
      }
    }

    FRAME_NUMBERS.forEach(function (fn, idx) {
      var im = new Image();
      im.onload = onOne;
      im.onerror = onOne;
      im.src = base + prefix + pad6(fn) + ext;
      imgs[idx] = im;
    });

    // ---- 画一帧：底帧不透明，上一帧按进度叠上去 ----
    function blit(im, alpha, w, h) {
      if (!im || !im.complete || !im.naturalWidth) return;
      ctx.globalAlpha = alpha;
      ctx.drawImage(im, 0, 0, w, h);
    }

    function paintAt(p) {
      var w = canvas.width, h = canvas.height;
      var e = easeIgnite(p);
      var pos = e * (FRAME_NUMBERS.length - 1);
      var i0 = Math.floor(pos);
      var frac = pos - i0;
      var i1 = i0 + 1;
      if (i1 > FRAME_NUMBERS.length - 1) { i1 = FRAME_NUMBERS.length - 1; }

      ctx.clearRect(0, 0, w, h);
      blit(imgs[i0], 1, w, h);
      // frac 太小时不叠，省一次 drawImage
      if (frac > 0.004 && i1 !== i0) blit(imgs[i1], frac, w, h);
      ctx.globalAlpha = 1;
    }

    function loop(now) {
      if (!running) return;
      if (!t0) t0 = now;
      var t = now - t0;
      elapsed = t;
      var p = t / duration;
      if (p >= 1) {
        paintAt(1);
        running = false;
        if (opts.onend) opts.onend();
        return;
      }
      paintAt(p);
      rafId = requestAnimationFrame(loop);
    }

    function stopRaf() {
      if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
    }

    var api = {
      // 帧准备好了没
      isReady: function () { return ready; },

      // 从头开始播
      play: function () {
        if (!ready) {
          // 还没载完就再等一轮，别让第一帧是空的
          setTimeout(api.play, 60);
          return;
        }
        stopRaf();
        started = true;
        running = true;
        t0 = 0;
        elapsed = 0;
        paintAt(0);
        rafId = requestAnimationFrame(loop);
      },

      // 直接跳到最后一帧（按 Esc 跳过时用）
      holdLast: function () {
        stopRaf();
        running = false;
        started = true;
        paintAt(1);
      },

      pause: function () {
        stopRaf();
        running = false;
      },

      resume: function () {
        if (!started) { api.play(); return; }
        if (running) return;
        running = true;
        // 从断点续：把已经播过的时长补回 t0 基准
        var already = elapsed;
        t0 = 0;
        var shift = already;
        var oldLoop = loop;
        rafId = requestAnimationFrame(function (now) {
          if (!running) return;
          t0 = now - shift;
          loop(now);
        });
      },

      // 当前进度 0..1，外部要跟时间轴对齐时用得上
      progress: function () {
        return elapsed / duration;
      }
    };

    return api;
  };
})();

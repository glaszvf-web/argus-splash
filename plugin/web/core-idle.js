/* AEMEATH-ORIGIN · Aemeath 自产资产（AEMEATH 开屏插件 · 通用宿主版）· 2026-11-21 */
/* ============================================================
   core-idle.js — 战甲 HUD 中央的常驻 DSH 粒子标识
   ------------------------------------------------------------
   为什么要有它：
   战甲 HUD 段原本中央只有一个静态六边形线框，画面正中间空掉一大块，
   整段看起来又平又素。参考片里那个位置是一颗活的粒子标识：细密冷光点
   沿着徽记轮廓聚成形状，外围还有一圈稀疏轨道粒子在慢慢绕。

   和 runSealAlign 的分工：
   - 这一个（CoreIdle）是 HUD 段全程常驻的「呼吸态」。
   - 进工作台时 runSealAlign 接手，把这颗标缩到左上角跟真实图标对位，
     所以那边的第一帧要先把本层停掉，不然两层粒子会叠在一起。

   采样逻辑跟 runSealAlign 一致：读 assets/dsh-icon.png，
   丢掉白底和透明像素，只留徽记本体的暗色块，再映射成粒子。
   ============================================================ */
(function () {
  'use strict';

  window.CoreIdle = function (canvas, opts) {
    opts = opts || {};
    var ctx = canvas.getContext('2d');
    var dpr = Math.min(2, window.devicePixelRatio || 1);

    var pts = [];        // 徽记本体粒子
    var orb = [];        // 外圈轨道粒子
    var running = false;
    var rafId = 0;
    var t0 = 0;
    var energy = 0.2;    // 0..1，跟语音响度联动
    var fade = 1;        // 0..1，退场时整体压暗
    // 对位用的偏移与缩放：进工作台时整团粒子缩到左上角跟真实图标重合。
    // 由自己管，不再交给另一块画布画 —— 两块画布坐标系对不齐，修了三轮没修对。
    var ox = 0, oy = 0, osc = 1;

    var W = 0, H = 0, CX = 0, CY = 0, BASE = 0;

    function layout() {
      var r = canvas.getBoundingClientRect();
      W = Math.max(1, Math.round(r.width || 320));
      H = Math.max(1, Math.round(r.height || 320));
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
      CX = W / 2; CY = H / 2;
      BASE = Math.min(W, H) * 0.42;
    }

    // ---- 采样：只留徽记本体，白底和透明都丢掉 ----
    function sample(src) {
      var S = 288;   // 采样分辨率：176 时点太少，鲸鱼轮廓糊成一条带
      var off = document.createElement('canvas');
      off.width = S; off.height = S;
      var oc = off.getContext('2d');
      oc.drawImage(src, 0, 0, S, S);
      var px = oc.getImageData(0, 0, S, S).data;
      // 2026-11-18 夜改：以前逐像素全收，几千个点在画面上糊成一整块「实心鲸鱼」，
      // 看着还是个图标。隔两个像素取一个，才是「一片粒子」的疏密感。
      for (var y = 1; y < S - 1; y += 2) {
        for (var x = 1; x < S - 1; x += 2) {
          var i = (y * S + x) * 4;
          if (px[i + 3] < 180) continue;
          var lum = (px[i] * .299 + px[i + 1] * .587 + px[i + 2] * .114) / 255;
          if (lum > 0.36) continue;
          var nx = x / S - .5, ny = y / S - .5;
          pts.push({
            x: nx, y: ny,
            d: Math.hypot(nx, ny),          // 到中心的归一化距离，用来做亮度梯度
            ph: Math.random() * Math.PI * 2, // 各自的闪烁相位
            sp: 0.6 + Math.random() * 0.9
          });
        }
      }

      // ---- 居中 + 归一化 ----
      // dsh-icon.png 里的图形并不在画布正中（右下留白更多），
      // 直接按原图坐标撒点，粒子云会整体偏左上。这里先按 bbox 求质心平移，
      // 再按最大跨度缩到 ±0.5，保证不管换什么图标都能填满并居中。
      if (pts.length) {
        var minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9;
        for (var a = 0; a < pts.length; a++) {
          var q = pts[a];
          if (q.x < minX) minX = q.x;
          if (q.x > maxX) maxX = q.x;
          if (q.y < minY) minY = q.y;
          if (q.y > maxY) maxY = q.y;
        }
        var mx = (minX + maxX) / 2, my = (minY + maxY) / 2;
        var span = Math.max(maxX - minX, maxY - minY) / 2;
        if (span < 1e-6) span = 0.5;
        for (var b = 0; b < pts.length; b++) {
          var r2 = pts[b];
          r2.x = (r2.x - mx) / span * 0.5;
          r2.y = (r2.y - my) / span * 0.5;
          r2.d = Math.hypot(r2.x, r2.y) / 0.5;
        }
      }
    }

    // ---- 外圈稀疏轨道：让标识「在转」而不只是原地呼吸 ----
    function buildOrbit() {
      var n = opts.orbit == null ? 46 : opts.orbit;
      for (var i = 0; i < n; i++) {
        orb.push({
          a: Math.random() * Math.PI * 2,
          r: 0.72 + Math.random() * 0.34,
          v: 0.10 + Math.random() * 0.16,
          s: 0.8 + Math.random() * 1.4,
          ph: Math.random() * Math.PI * 2
        });
      }
    }

    function draw(now) {
      if (!running) return;
      var t = (now - t0) / 1000;
      var e = energy;

      // 每帧按画布真实像素重算中心和基准半径。
      // 只在 layout() 里算一次的话，只要调用时机早于 CSS 生效，
      // 之后整段动画都会用错的 CX/CY，看起来就是「粒子偏到左上角」。
      var cssW = canvas.width / dpr, cssH = canvas.height / dpr;
      W = cssW; H = cssH;
      CX = cssW / 2; CY = cssH / 2;
      BASE = Math.min(cssW, cssH) * 0.34;

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);
      ctx.globalAlpha = fade;

      var breath = 1 + Math.sin(t * 0.9) * 0.022 + e * 0.06;
      var spin = t * 0.10 * (0.6 + e * 1.2);

      // 底层柔光：标识背后一团很淡的冷光，让它在黑底上「浮」起来
      var g = ctx.createRadialGradient(CX, CY, 0, CX, CY, BASE * 1.15);
      g.addColorStop(0, 'rgba(70,190,255,' + (0.10 + e * 0.10).toFixed(3) + ')');
      g.addColorStop(0.55, 'rgba(30,110,200,' + (0.045 + e * 0.04).toFixed(3) + ')');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(CX, CY, BASE * 1.15, 0, Math.PI * 2);
      ctx.fill();

      // 徽记本体
      var cos = Math.cos(spin), sin = Math.sin(spin);
      for (var i = 0; i < pts.length; i++) {
        var p = pts[i];
        var rr = BASE * breath * osc;
        var px2 = p.x * cos - p.y * sin;
        var py2 = p.x * sin + p.y * cos;
        var x = CX + ox + px2 * rr;
        var y = CY + oy + py2 * rr;

        // 抖动：越靠外抖得越明显，看起来像粒子在引力里游动
        var wob = (1 + p.d * 1.6) * (0.7 + e * 2.2);
        x += Math.sin(t * 1.7 * p.sp + p.ph) * wob;
        y += Math.cos(t * 1.5 * p.sp + p.ph * 1.3) * wob;

        // 亮度：中心亮、边缘暗，再叠一层各自的闪烁
        var edge = Math.max(0, 1 - p.d * 1.35);
        var flick = 0.72 + Math.sin(t * 2.6 * p.sp + p.ph) * 0.28;
        var a = (0.42 + edge * 0.66) * flick * (0.62 + e * 0.6);
        if (a <= 0.01) continue;
        var sz = 1.5 + edge * 1.7;

        ctx.fillStyle = 'rgba(168,240,255,' + Math.min(0.95, a).toFixed(3) + ')';
        ctx.beginPath();
        ctx.arc(x, y, sz, 0, Math.PI * 2);
        ctx.fill();
      }

      // 外圈轨道粒子
      for (var k = 0; k < orb.length; k++) {
        var o = orb[k];
        var ang = o.a + t * o.v * (1 + e * 1.6);
        var rad = BASE * o.r * breath;
        var ox = CX + Math.cos(ang) * rad;
        var oy = CY + Math.sin(ang) * rad * 0.92; // 压一点，出椭圆透视
        var fl = 0.35 + Math.sin(t * 2.2 + o.ph) * 0.3;
        ctx.fillStyle = 'rgba(120,220,255,' + (fl * (0.5 + e * 0.5)).toFixed(3) + ')';
        ctx.beginPath();
        ctx.arc(ox, oy, o.s * 0.75, 0, Math.PI * 2);
        ctx.fill();
      }

      rafId = requestAnimationFrame(draw);
    }

    function loop(now) {
      if (!t0) t0 = now;
      draw(now);
    }

    var api = {
      start: function () {
        if (running) return;
        if (!pts.length) {
          // 图标还没采到就先起动画，采到之后自然就画出来了
          var img = new Image();
          img.onload = function () {
            sample(img);
            if (!orb.length) buildOrbit();
            layout();
            if (!running && api._want) {
              running = true; t0 = 0;
              rafId = requestAnimationFrame(loop);
            }
          };
          img.onerror = function () { console.warn('[core-idle] icon load failed'); };
          img.src = opts.icon || 'assets/dsh-icon.png';
          api._want = true;
          return;
        }
        layout();
        running = true;
        t0 = 0;
        rafId = requestAnimationFrame(loop);
      },
      stop: function () {
        running = false;
        api._want = false;
        if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
        ctx.globalAlpha = 1;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, W, H);
      },
      /* 退场用这个，不要直接 stop。
         stop 是立刻清屏；进工作台时对位动画要接手同一位置，
         突然清空会闪一下，得让它顺着呼吸淡下去。 */
      fadeOut: function (ms) {
        var from = fade;
        var t1 = performance.now();
        var dur = ms || 900;
        function step() {
          var p = Math.min(1, (performance.now() - t1) / dur);
          fade = from * (1 - p);
          if (p >= 1) { fade = 1; api.stop(); return; }
          requestAnimationFrame(step);
        }
        step();
      },
      /* 整团粒子移到视口某点并缩放，用于进工作台时跟真实图标对位。
         tx/ty 是视口绝对坐标。自带缓动，到位后回调一次。 */
      moveTo: function (tx, ty, targetScale, ms, onDone) {
        var dur = ms || 1500;
        var t1 = performance.now();
        var fromX = ox, fromY = oy, fromS = osc;
        var toX = tx - (canvas.width / dpr) / 2;
        var toY = ty - (canvas.height / dpr) / 2;
        var toS = targetScale == null ? 0.06 : targetScale;
        function step() {
          var p = Math.min(1, (performance.now() - t1) / dur);
          var e = p * p * (3 - 2 * p);
          ox = fromX + (toX - fromX) * e;
          oy = fromY + (toY - fromY) * e;
          osc = fromS + (toS - fromS) * e;
          if (p < 1) { requestAnimationFrame(step); }
          else if (onDone) { onDone(); }
        }
        step();
      },
      setEnergy: function (v) {
        energy = Math.max(0, Math.min(1, v || 0));
      },
      resize: function () { if (running) layout(); },
      particleCount: function () { return pts.length; }
    };

    return api;
  };
})();

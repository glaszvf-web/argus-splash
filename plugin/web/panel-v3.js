/* AEMEATH-ORIGIN · Aemeath 自产资产（AEMEATH 开屏插件 · 通用宿主版）· 2026-11-21 */
/* =====================================================================
   全息面板 v3 · 运行时
   ---------------------------------------------------------------------
   跟 holo-v2.js 的接口完全一致：window.Panel3.create(kind, def) 返回一个
   DOM 元素，主程序把 window.Holo2.create 换成 window.Panel3.create 就能用。
   def 字段照旧：no / title / tag / kind / w / h / x / y / opacity / delay /
   value / unit / footL / footR。

   为什么要换掉 canvas 之外的一切：v2 的 canvas 只画了「线」，
   整个面板的信息层次全靠 CSS。v3 里 canvas 要负责造「数据在动」的错觉，
   DOM 负责标题、读数、状态这些会被眼睛逐字读的东西。
   两边分工清楚，面板才既像仪表又能读。

   五种 kind 各自有真实内容，不是空壳：
     line  —— 双通道折线 + 面积渐变 + 末尾光点 + 右侧瞬时读数
     meter —— 半圆刻度盘 + 发光指针 + 大数值 + 三条工况读数
     table —— 五行遥测表 + 斑马底 + 状态灯 + 行尾占比条
     bars  —— 32 段频谱柱 + 柱顶高光 + 均值参考线
     radar —— 同心圆刻度盘 + 旋扫扇 + 五个回波 + 右侧航迹列表
   ===================================================================== */
(function () {
  'use strict';

  /* 样式自举：如果宿主页只加了一个 <script src="panel-v3.js">，
     这里把 panel-v3.css 一起挂上。
     为什么这么做：接口对齐到「换一个 script 标签」这件事才算真的兑现，
     否则主程序还得记得改一处 link——迟早会漏。
     已经手动引过（比如测试页）就跳过，不重复请求。 */
  (function ensureStyles() {
    try {
      var here = document.currentScript;
      if (!here || !here.src) return;
      if (document.querySelector('link[href*="panel-v3.css"]')) return;
      var link = document.createElement('link');
      link.rel = 'stylesheet';
      link.href = here.src.replace(/panel-v3\.js(\?.*)?$/, 'panel-v3.css');
      document.head.appendChild(link);
    } catch (e) {
      // 取不到 currentScript 就算了，宿主自己引样式一样能用
    }
  })();

  /* 字体只用系统等宽。任务里禁了外部字体加载，
     等宽字体配宽字距就是这套 HUD 的骨架，换成正文字体立刻掉质感。 */
  var MONO = 'ui-monospace, "Consolas", "Courier New", monospace';

  /* 调色板集中在一处。canvas 里的颜色不受 CSS 管，
     所以这边必须跟 panel-v3.css 的令牌手动对齐，改色只改这一个对象。
     （2026-11-21 曾试过把 ok/warn/bad 收成青/琥珀/洋红一条色带，
     整屏确实更统一，但八块屏之间也失去了彼此的辨识度 —— 已回退，
     语义三色保持荧光绿 / 琥珀 / 红，靠它们自己的色相做区分。） */
  var C = {
    hot:    'rgba(220, 250, 255, 1)',
    bright: 'rgba(150, 242, 255, 0.95)',
    line:   'rgba(122, 232, 255, 0.92)',
    mid:    'rgba(96, 196, 248, 0.66)',
    dim:    'rgba(88, 178, 238, 0.42)',
    grid:   'rgba(90, 200, 255, 0.11)',
    grid2:  'rgba(90, 200, 255, 0.055)',
    frame:  'rgba(110, 225, 255, 0.26)',
    ok:     'rgba(122, 255, 202, 0.92)',
    warn:   'rgba(255, 206, 104, 0.92)',
    bad:    'rgba(255, 126, 126, 0.92)',
    slab:   'rgba(72, 164, 236, 0.13)'
  };

  /* 一行文字的统一入口：省得每个绘制点都重复设 font / 对齐 / 颜色。
     canvas 里的字不参与页面排版，所以这里只管位置和亮度。 */
  function txt(ctx, s, x, y, size, color, align, baseline) {
    ctx.font = size + 'px ' + MONO;
    ctx.fillStyle = color;
    ctx.textAlign = align || 'left';
    ctx.textBaseline = baseline || 'middle';
    ctx.fillText(s, x, y);
  }

  /* 虚线：刻度尺和参考线共用。
     设一次 lineDash 后必须复位，否则后面的实线也会变成虚线。 */
  function dash(ctx, on) {
    ctx.setLineDash(on ? [2, 3] : []);
  }

  var kinds = {};

  /* ------------------------------------------------------------------
     line · 双通道折线
     参考片里 COMMUNICATIONS 那块就是这种：两条波形，一条亮一条暗，
     末端有个光点钉住「现在」。我们再加一块面积渐变，
     让图表底下有实体感，不然线浮在蓝底上会显得空。
     ------------------------------------------------------------------ */
  kinds.line = function (ctx, w, h, t, def) {
    var pl = 10, pr = 38, pt = 8, pb = 6;
    var gw = w - pl - pr, gh = h - pt - pb;

    // 网格：先画细的竖线再画横线，横线更亮一点点，
    // 因为观众读折线是先读「高度」再读「时间」，横线是标尺
    ctx.lineWidth = 1;
    ctx.strokeStyle = C.grid2;
    for (var i = 0; i <= 7; i++) {
      var gx = pl + gw * i / 7;
      ctx.beginPath(); ctx.moveTo(gx, pt); ctx.lineTo(gx, pt + gh); ctx.stroke();
    }
    ctx.strokeStyle = C.grid;
    for (var j = 0; j <= 4; j++) {
      var gy = pt + gh * j / 4;
      ctx.beginPath(); ctx.moveTo(pl, gy); ctx.lineTo(pl + gw, gy); ctx.stroke();
    }
    // 外框
    ctx.strokeStyle = C.frame;
    ctx.strokeRect(pl + 0.5, pt + 0.5, gw - 1, gh - 1);

    var N = 48;
    // 主通道的取值：两个不同频率的正弦叠起来，看起来像有噪声的真实信号，
    // 单一正弦会显得像装饰画
    function mainAt(i) {
      return 0.50
        + 0.28 * Math.sin(i * 0.40 + t * 1.15)
        + 0.11 * Math.sin(i * 1.70 + t * 2.60);
    }
    function auxAt(i) {
      return 0.42 + 0.20 * Math.sin(i * 0.33 + t * 0.85 + 1.7);
    }

    // 面积：从主线的下方一直淡到框底。
    // alpha 从 .22 压到 .10 是量出来的：.22 时蓝色铺满下半区，
    // 把折线本体的对比吃掉了，观众先看到色块再看线，顺序反了。
    var grad = ctx.createLinearGradient(0, pt, 0, pt + gh);
    grad.addColorStop(0, 'rgba(110, 228, 255, 0.11)');
    grad.addColorStop(1, 'rgba(110, 228, 255, 0)');
    ctx.beginPath();
    ctx.moveTo(pl, pt + gh);
    for (var a = 0; a <= N; a++) {
      ctx.lineTo(pl + gw * a / N, pt + gh * (1 - mainAt(a)));
    }
    ctx.lineTo(pl + gw, pt + gh);
    ctx.closePath();
    ctx.fillStyle = grad;
    ctx.fill();

    // 辅通道先画：暗色压底，主线才显得亮
    ctx.beginPath();
    for (var b = 0; b <= N; b++) {
      var bx = pl + gw * b / N, by = pt + gh * (1 - auxAt(b));
      if (b === 0) ctx.moveTo(bx, by); else ctx.lineTo(bx, by);
    }
    ctx.strokeStyle = C.dim;
    ctx.lineWidth = 1;
    ctx.stroke();

    // 主线带一点点阴影，模拟荧光屏的扩散
    ctx.save();
    ctx.shadowColor = 'rgba(120, 232, 255, 0.75)';
    ctx.shadowBlur = 6;
    ctx.beginPath();
    for (var c = 0; c <= N; c++) {
      var cx = pl + gw * c / N, cy = pt + gh * (1 - mainAt(c));
      if (c === 0) ctx.moveTo(cx, cy); else ctx.lineTo(cx, cy);
    }
    ctx.strokeStyle = C.line;
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.restore();

    // 末端：一条细竖线加一个亮点，把「当前时刻」钉住
    var ex = pl + gw, ey = pt + gh * (1 - mainAt(N));
    ctx.strokeStyle = 'rgba(180, 248, 255, 0.30)';
    ctx.beginPath(); ctx.moveTo(ex, pt); ctx.lineTo(ex, pt + gh); ctx.stroke();
    ctx.fillStyle = C.hot;
    ctx.beginPath(); ctx.arc(ex, ey, 2.2, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(180, 248, 255, 0.55)';
    ctx.beginPath(); ctx.arc(ex, ey, 4.4, 0, Math.PI * 2); ctx.stroke();

    // 右侧三行读数：面板要有「此刻读数在跳」的感觉。
    // 只放两行——面板高度压到 140/158 之后，三行会跟底部时间刻度打架，
    // Δ 那一路并到 DOM 的读数带里去了。
    var vals = [
      [mainAt(N) * 4.8 + 0.4, 'MAIN'],
      [auxAt(N) * 4.8 + 0.4, 'AUX']
    ];
    for (var k = 0; k < vals.length; k++) {
      var ry = pt + 16 + k * (gh - 34) * 0.6;
      txt(ctx, vals[k][1], w - pr + 6, ry, 7, C.dim, 'left', 'middle');
      txt(ctx, vals[k][0].toFixed(2), w - pr + 6, ry + 8, 8, C.bright, 'left', 'middle');
    }

    // 底部时间刻度
    var ticks = ['-60', '-40', '-20', 'NOW'];
    for (var m = 0; m < ticks.length; m++) {
      txt(ctx, ticks[m], pl + gw * m / (ticks.length - 1), pt + gh - 4, 7, C.mid,
        m === ticks.length - 1 ? 'right' : 'left', 'bottom');
    }
  };

  /* ------------------------------------------------------------------
     meter · 半圆刻度盘 + 指针
     左边一个 -210°→30° 的盘（270° 扫过），右边大数值。
     指针是真会动的：值 = 基准 + 一个很慢的正弦，
     这样面板不会显得是静止截图。
     ------------------------------------------------------------------ */
  kinds.meter = function (ctx, w, h, t, def) {
    var cx = Math.min(w * 0.30, h * 0.70);
    /* cy 取 0.55、R 取 0.42：这两个数是按「盘底不撞画布底」倒推的。
       盘是半圆（135°→45°，扫过上方），最低点在两个端点上，
       y = cy + 0.707 * (R + 13)，那个 13 是刻度数字的外推距离。
       原来的 0.58 / 0.46 会让 0 和 100 两个数字被画布下沿切掉一半。 */
    var cy = h * 0.55;
    var R = Math.min(cx * 0.86, h * 0.42);
    /* 标准仪表的量程：起点在左下 135°，顺时针扫 270° 到右下 45°，
       中间经过正上方。这样 0 在左下、100 在右下，指针走的是上半圈，
       跟真实仪表一致；用任意角度起扫会让指针停在奇怪的方向。 */
    var A0 = Math.PI * 0.75;
    var SWEEP = Math.PI * 1.50;

    // 底盘：一圈很暗的粗弧，当刻度盘的「玻璃底」
    ctx.beginPath();
    ctx.arc(cx, cy, R, A0, A0 + SWEEP);
    ctx.strokeStyle = 'rgba(70, 160, 230, 0.16)';
    ctx.lineWidth = 7;
    ctx.stroke();

    // 主刻度 11 根，次刻度每两根之间插 4 根
    for (var i = 0; i <= 40; i++) {
      var p = i / 40;
      var ang = A0 + SWEEP * p;
      var major = i % 4 === 0;
      var r0 = R - (major ? 8 : 4);
      var r1 = R + (major ? 2 : 1);
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(ang) * r0, cy + Math.sin(ang) * r0);
      ctx.lineTo(cx + Math.cos(ang) * r1, cy + Math.sin(ang) * r1);
      ctx.strokeStyle = major ? 'rgba(150, 240, 255, 0.70)' : 'rgba(110, 205, 250, 0.28)';
      ctx.lineWidth = major ? 1.4 : 1;
      ctx.stroke();
    }

    // 刻度数字：只标五个角标位置，标满了会糊成一团。
    // 往外推到 R+13，压进盘里会跟指针打架
    var marks = ['0', '25', '50', '75', '100'];
    for (var k = 0; k < marks.length; k++) {
      var ap = A0 + SWEEP * (k / 4);
      /* 外推距离从 13 收到 11：面板压到 142 高时画布只有 88px，
         13 会让 0 和 100 两个数字的下沿刚好顶到画布底，
         字体渲染差半像素就变成「被切了一半」。 */
      var tr = R + 11;
      txt(ctx, marks[k], cx + Math.cos(ap) * tr, cy + Math.sin(ap) * tr, 7,
        C.mid, 'center', 'middle');
    }

    // 量程外弧：一条更淡的整弧把刻度串起来，
    // 没有它，散落的刻度看着像掉在底上的碎片
    ctx.beginPath();
    ctx.arc(cx, cy, R + 5, A0, A0 + SWEEP);
    ctx.strokeStyle = 'rgba(120, 232, 255, 0.16)';
    ctx.lineWidth = 1;
    ctx.stroke();

    // 指针：值缓慢呼吸，不跳变。
    // 用 sin(t*0.7) 而不是随机数——随机会让指针抖得像故障
    var base = parseFloat(def.value) || 98.4;
    var val = Math.max(0.5, Math.min(99.9, base - 1.6 + Math.sin(t * 0.70) * 1.6));
    var na = A0 + SWEEP * (val / 100);

    ctx.save();
    ctx.shadowColor = 'rgba(150, 242, 255, 0.85)';
    ctx.shadowBlur = 7;
    ctx.beginPath();
    ctx.moveTo(cx - Math.cos(na) * 10, cy - Math.sin(na) * 10);
    ctx.lineTo(cx + Math.cos(na) * (R - 10), cy + Math.sin(na) * (R - 10));
    ctx.strokeStyle = C.bright;
    ctx.lineWidth = 1.8;
    ctx.stroke();
    ctx.restore();

    // 指针根部：两层圆，外圈暗内圈亮，像轴承
    ctx.beginPath(); ctx.arc(cx, cy, 7, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(12, 46, 84, 0.95)'; ctx.fill();
    ctx.strokeStyle = 'rgba(150, 240, 255, 0.55)'; ctx.lineWidth = 1; ctx.stroke();
    ctx.beginPath(); ctx.arc(cx, cy, 2.4, 0, Math.PI * 2);
    ctx.fillStyle = C.hot; ctx.fill();

    // 弧上的进度段：从起点到指针位置再描一遍，亮一档，
    // 这样一眼能看出「当前值在整条量程的哪一段」
    ctx.beginPath();
    ctx.arc(cx, cy, R, A0, na);
    ctx.strokeStyle = 'rgba(122, 232, 255, 0.55)';
    ctx.lineWidth = 2;
    ctx.stroke();

    // 右侧大数值：这是整块面板的「主角读数」。
    // 字号在 canvas 里可以放大，不受 DOM 字号档位限制
    var nx = Math.max(cx + R + 18, w * 0.58);
    txt(ctx, val.toFixed(1), nx, h * 0.34, 24, C.hot, 'left', 'middle');
    // 单位往数值下方压 14px，不能压到分隔线（那条线在 h*0.60）：
    // 两者只差 1-2px 时字会被线穿过，是这套图最早翻车的地方
    txt(ctx, def.unit || 'PERCENT', nx + 1, h * 0.34 + 14, 7, C.bright, 'left', 'middle');

    // 大数值下面压一条细分隔线 + 三行工况
    ctx.strokeStyle = 'rgba(110, 225, 255, 0.20)';
    ctx.beginPath();
    ctx.moveTo(nx, h * 0.60); ctx.lineTo(w - 10, h * 0.60); ctx.stroke();

    var rows = [
      ['LOAD', '64.2 %', C.bright],
      ['TEMP', '38.6 °C', C.bright],
      ['DRIFT', '0.06', C.ok]
    ];
    for (var r = 0; r < rows.length; r++) {
      var ry = h * 0.71 + r * 9;
      txt(ctx, rows[r][0], nx, ry, 7, C.dim, 'left', 'middle');
      txt(ctx, rows[r][1], w - 10, ry, 8, rows[r][2], 'right', 'middle');
    }
  };

  /* ------------------------------------------------------------------
     table · 五行遥测表
     参考片 THERMAL 和 WORKSPACE LINK 都是这种东西：
     左列标识、中列数值、右列状态灯。
     行尾再加一条占比小条，让每行都有「数据形状」，不只是数字。
     ------------------------------------------------------------------ */
  kinds.table = function (ctx, w, h, t, def) {
    var padL = 8, padR = 8, padT = 4;
    var rows = def.rows || [
      ['PWR 01', '2.47', 'OK', 0.82],
      ['PWR 02', '1.92', 'OK', 0.64],
      ['COOL A', '76.0', 'OK', 0.71],
      ['COOL B', '75.4', 'WARM', 0.93],
      ['LOAD', '41.2', 'OK', 0.41]
    ];
    var rh = (h - padT - 18) / rows.length;

    // 列头：用极小的字号压暗，作用是给下面五行一个「表格」的暗示
    txt(ctx, 'CHANNEL', padL, padT + 5, 7, C.dim, 'left', 'middle');
    txt(ctx, 'VALUE', w * 0.50, padT + 5, 7, C.dim, 'left', 'middle');
    txt(ctx, 'STATE', w - padR - 30, padT + 5, 7, C.dim, 'left', 'middle');
    ctx.strokeStyle = 'rgba(110, 225, 255, 0.22)';
    ctx.beginPath();
    ctx.moveTo(padL, padT + 11); ctx.lineTo(w - padR, padT + 11); ctx.stroke();

    for (var i = 0; i < rows.length; i++) {
      var y = padT + 14 + rh * i;
      // 斑马底：只铺偶数行，颜色压到 .06，
      // 目的是让眼睛有横向参照线，而不至于把表格切成条纹
      if (i % 2 === 0) {
        ctx.fillStyle = 'rgba(72, 164, 236, 0.06)';
        ctx.fillRect(0, y, w, rh);
      }
      var mid = y + rh / 2;
      txt(ctx, rows[i][0], padL, mid, 8, C.mid, 'left', 'middle');
      txt(ctx, rows[i][1], w * 0.50, mid, 8, C.hot, 'left', 'middle');

      // 状态灯：颜色本身就是信息，所以这里不追求统一，
      // 绿 / 黄 / 红各司其职
      var st = rows[i][2];
      var col = st === 'OK' ? C.ok : (st === 'WARM' ? C.warn : C.bad);
      ctx.beginPath();
      ctx.arc(w - padR - 6, mid, 2, 0, Math.PI * 2);
      ctx.fillStyle = col; ctx.fill();
      txt(ctx, st, w - padR - 12, mid, 7, col, 'right', 'middle');

      // 行尾占比条：从数值本身推出来，不是随机数，
      // 这样表格和条图讲的是同一件事
      var barW = 26;
      var bx = w * 0.72;
      var ratio = rows[i][3] == null ? 0.5 : rows[i][3];
      ctx.fillStyle = 'rgba(90, 200, 255, 0.14)';
      ctx.fillRect(bx, mid - 1.5, barW, 3);
      ctx.fillStyle = i === 3 ? C.warn : C.line;
      ctx.fillRect(bx, mid - 1.5, barW * ratio, 3);
    }

    // 表格底部一条很淡的脉冲线，替代静态分隔线：
    // 它让静止的表格还留一丝「在采数」的活气
    ctx.beginPath();
    for (var x = 0; x <= w; x += 4) {
      var yy = h - 3 + Math.sin(x * 0.10 + t * 2.4) * 1.2;
      if (x === 0) ctx.moveTo(x, yy); else ctx.lineTo(x, yy);
    }
    ctx.strokeStyle = 'rgba(90, 200, 255, 0.20)';
    ctx.lineWidth = 1;
    ctx.stroke();
  };

  /* ------------------------------------------------------------------
     bars · 32 段频谱柱
     参考片 PROXIMITY 右下、BOOT LOG 底部都有这种竖条组。
     重点在两根柱之间的 1px 缝——没有缝就变色块了。
     柱顶那道 1px 高光是「发光」和「填色」的分界线。
     ------------------------------------------------------------------ */
  kinds.bars = function (ctx, w, h, t, def) {
    var n = def.count || 32;
    // 顶留 12：上面要压「PEAK 92 / 32 BANDS」这行 7px 小字，
    // padT 只给 10 时字的上沿会贴到画布边，看着像被裁了
    var padL = 8, padR = 8, padT = 12, padB = 8;
    var gw = w - padL - padR;
    var gh = h - padT - padB;
    var bw = gw / n;

    // 地面刻度：每 4 根一条小竖线，给频谱一个横向坐标感
    ctx.strokeStyle = 'rgba(90, 200, 255, 0.18)';
    for (var g = 0; g <= n; g += 4) {
      var gx = padL + bw * g;
      ctx.beginPath();
      ctx.moveTo(gx, padT + gh); ctx.lineTo(gx, padT + gh + 3);
      ctx.stroke();
    }

    for (var i = 0; i < n; i++) {
      // 两个不同节奏的正弦相乘：单条正弦的柱子会整排一起动，像动画；
      // 相乘之后能量分布才有「频谱」的样子
      var v = 0.18 + 0.82 * Math.abs(
        Math.sin(t * 1.30 + i * 0.55) * Math.sin(t * 0.70 + i * 0.21)
      );
      var bh = gh * v;
      var x = padL + i * bw;
      var y = padT + gh - bh;

      var grad = ctx.createLinearGradient(0, y, 0, padT + gh);
      grad.addColorStop(0, 'rgba(150, 244, 255, 0.92)');
      grad.addColorStop(0.45, 'rgba(70, 190, 250, 0.55)');
      grad.addColorStop(1, 'rgba(30, 96, 170, 0.10)');
      ctx.fillStyle = grad;
      // 留 1px 缝：bw 通常 8-9px，柱宽取 bw-1 刚好
      ctx.fillRect(x + 0.5, y, Math.max(1, bw - 1.2), bh);

      // 柱顶高光：只画 1px，但有它整排才像在发光
      ctx.fillStyle = 'rgba(220, 252, 255, 0.95)';
      ctx.fillRect(x + 0.5, y, Math.max(1, bw - 1.2), 1);
    }

    // 均值参考线：虚线的存在是为了给「高低」一个判断基准，
    // 没有它观众只能看到一堆柱子，看不出在波动
    var avg = padT + gh * 0.55;
    dash(ctx, true);
    ctx.strokeStyle = 'rgba(180, 248, 255, 0.34)';
    ctx.beginPath();
    ctx.moveTo(padL, avg); ctx.lineTo(w - padR, avg);
    ctx.stroke();
    dash(ctx, false);
    txt(ctx, 'AVG', w - padR, avg - 5, 7, C.dim, 'right', 'middle');

    // 顶部刻度数字，跟左边对齐
    txt(ctx, 'PEAK 92', padL, padT - 6, 7, C.dim, 'left', 'middle');
    txt(ctx, '32 BANDS', w - padR, padT - 6, 7, C.dim, 'right', 'middle');
  };

  /* ------------------------------------------------------------------
     radar · 旋转扫描 + 回波
     参考片 PROXIMITY RADAR 是整片面板里信息最密的一块：
     左边雷达盘、右边 TRACK 列表、右下角还有一排信号强度条。
     我按这个结构复刻，雷达不居中——右边要留位置给列表。
     ------------------------------------------------------------------ */
  kinds.radar = function (ctx, w, h, t, def) {
    /* 盘心定在 0.50、半径取 h 的 0.44：面板从 240 压到 196 之后，
       原来那组比例会让盘面停在上半块，右下空出一大块。
       盘稍微放大一点，重心就落回中间了。 */
    var cx = w * 0.32;
    var cy = h * 0.50;
    var R = Math.min(w * 0.27, h * 0.44);

    // 同心圆：四圈，最外圈最亮
    for (var r = 1; r <= 4; r++) {
      ctx.beginPath();
      ctx.arc(cx, cy, R * r / 4, 0, Math.PI * 2);
      ctx.strokeStyle = r === 4 ? 'rgba(120, 232, 255, 0.45)' : 'rgba(90, 200, 255, 0.16)';
      ctx.lineWidth = 1;
      ctx.stroke();
    }

    // 12 根辐条，只画内圈，让外圈保持干净
    for (var s = 0; s < 12; s++) {
      var sa = s * Math.PI / 6;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(sa) * R * 0.22, cy + Math.sin(sa) * R * 0.22);
      ctx.lineTo(cx + Math.cos(sa) * R, cy + Math.sin(sa) * R);
      ctx.strokeStyle = 'rgba(90, 200, 255, 0.10)';
      ctx.stroke();
    }

    // 外圈 60 根刻度，每 5 根加长：这是让雷达「有量程」的细节
    for (var k = 0; k < 60; k++) {
      var ka = k * Math.PI / 30;
      var r0 = R * (k % 5 === 0 ? 0.90 : 0.955);
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(ka) * r0, cy + Math.sin(ka) * r0);
      ctx.lineTo(cx + Math.cos(ka) * R, cy + Math.sin(ka) * R);
      ctx.strokeStyle = k % 5 === 0 ? 'rgba(150, 240, 255, 0.42)' : 'rgba(90, 200, 255, 0.18)';
      ctx.stroke();
    }

    // 扫描扇：用角度渐变做「尾迹」，从 0 宽度拖到 55°。
    // alpha 压到 .24：.34 时扇面像一块实心三角塑料，
    // 盖住了底下的刻度，雷达盘最重要的是能看见环
    var sweep = t * 1.15;
    var grad = ctx.createLinearGradient(
      cx, cy,
      cx + Math.cos(sweep) * R, cy + Math.sin(sweep) * R
    );
    grad.addColorStop(0, 'rgba(130, 236, 255, 0.24)');
    grad.addColorStop(1, 'rgba(130, 236, 255, 0)');
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, R, sweep - 0.95, sweep);
    ctx.closePath();
    ctx.fillStyle = grad;
    ctx.fill();

    // 扫描线本身
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(sweep) * R, cy + Math.sin(sweep) * R);
    ctx.strokeStyle = 'rgba(190, 250, 255, 0.75)';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // 回波：每个目标的亮度和大小跟着扫过的相位走，
    // 被扫到的一瞬间最亮，之后变淡——这是雷达最抓人的那一下。
    // 基础亮度从 .18 提到 .32：太暗的话盘上只有一两个点能被看见，
    // 「05 ECHOES」的读数就成了谎话
    var blips = [[0.65, 0.95], [1.95, 1.55], [2.85, 2.15], [4.40, 1.10], [5.20, 2.55]];
    for (var b = 0; b < blips.length; b++) {
      var ba = blips[b][0];
      var br = R * (blips[b][1] / 3.0);
      var bx = cx + Math.cos(ba) * br;
      var by = cy + Math.sin(ba) * br;
      var diff = ((sweep - ba) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2);
      var glow = 0.32 + 0.68 * Math.max(0, 1 - diff / 2.4);
      ctx.fillStyle = 'rgba(210, 252, 255, ' + glow.toFixed(3) + ')';
      ctx.beginPath(); ctx.arc(bx, by, 1.8 + glow * 1.4, 0, Math.PI * 2); ctx.fill();
      // 回波外圈：只在刚扫过时出现，像余辉
      if (glow > 0.55) {
        ctx.strokeStyle = 'rgba(170, 248, 255, ' + (glow * 0.45).toFixed(3) + ')';
        ctx.beginPath(); ctx.arc(bx, by, 5, 0, Math.PI * 2); ctx.stroke();
      }
    }

    // 圆心
    ctx.beginPath(); ctx.arc(cx, cy, 2.2, 0, Math.PI * 2);
    ctx.fillStyle = C.hot; ctx.fill();

    // 十字准星：只在盘外加四段短线，压进盘里会挡住回波
    ctx.strokeStyle = 'rgba(110, 225, 255, 0.28)';
    ctx.beginPath();
    ctx.moveTo(cx - R - 6, cy); ctx.lineTo(cx - R - 2, cy);
    ctx.moveTo(cx + R + 2, cy); ctx.lineTo(cx + R + 6, cy);
    ctx.moveTo(cx, cy - R - 6); ctx.lineTo(cx, cy - R - 2);
    ctx.moveTo(cx, cy + R + 2); ctx.lineTo(cx, cy + R + 6);
    ctx.stroke();

    /* 右侧 TRACK 列表：三行间距从 13 拉到 28，整体往下压。
       原来的间距让三行全挤在顶部，右下角从 70 到 140 是一片空白，
       整块面板看起来重心偏在左上。现在按高度比例排，h 变了也不会散。 */
    var lx = w * 0.60;
    txt(ctx, 'TRACK DB', lx, 10, 7, C.dim, 'left', 'middle');
    ctx.strokeStyle = 'rgba(110, 225, 255, 0.22)';
    ctx.beginPath();
    ctx.moveTo(lx, 15); ctx.lineTo(w - 8, 15); ctx.stroke();

    var tracks = [
      ['TXK 001', '128.4', C.ok],
      ['TXK 002', '204.7', C.bright],
      ['TXK 003', '061.2', C.warn]
    ];
    for (var m = 0; m < tracks.length; m++) {
      var ty = h * 0.20 + m * 28;
      txt(ctx, tracks[m][0], lx, ty, 7, C.mid, 'left', 'middle');
      txt(ctx, tracks[m][1], w - 10, ty, 7, tracks[m][2], 'right', 'middle');
      // 每行底下一条极淡的分隔线，让三行看起来是一张表而不是三根浮着的字
      ctx.strokeStyle = 'rgba(90, 200, 255, 0.12)';
      ctx.beginPath();
      ctx.moveTo(lx, ty + 9); ctx.lineTo(w - 10, ty + 9); ctx.stroke();
    }

    // 锁定状态一行：填在列表和信号条之间，顺带说明「雷达在干活」
    var lockY = h * 0.78;
    ctx.strokeStyle = 'rgba(110, 225, 255, 0.20)';
    ctx.beginPath();
    ctx.moveTo(lx, lockY - 9); ctx.lineTo(w - 10, lockY - 9); ctx.stroke();
    // 小准星：四段短线围出来的十字，比画一个圆更像瞄准
    var gunX = lx + 4;
    ctx.strokeStyle = 'rgba(150, 240, 255, 0.62)';
    ctx.beginPath();
    ctx.moveTo(gunX, lockY - 4); ctx.lineTo(gunX, lockY - 1);
    ctx.moveTo(gunX, lockY + 1); ctx.lineTo(gunX, lockY + 4);
    ctx.moveTo(gunX - 4, lockY); ctx.lineTo(gunX - 1, lockY);
    ctx.moveTo(gunX + 1, lockY); ctx.lineTo(gunX + 4, lockY);
    ctx.stroke();
    txt(ctx, 'LOCK', lx + 12, lockY, 7, C.dim, 'left', 'middle');
    txt(ctx, '03 TGT', w - 10, lockY, 7, C.bright, 'right', 'middle');

    /* 右下角信号强度条：参考片 PROXIMITY 右下那排短竖条的复刻。
       从 9 格加到 11 格、条宽 3→4、间距 5→6：
       它现在是这块面板右下的配重，太小就压不住那片空白。 */
    var barsY = h - 9;
    for (var q = 0; q < 11; q++) {
      var qh = 5 + ((q * 7 + 3) % 12);
      ctx.fillStyle = q % 3 === 0 ? 'rgba(210, 252, 255, 0.88)' : 'rgba(90, 200, 255, 0.40)';
      ctx.fillRect(lx + q * 6, barsY - qh, 4, qh);
    }
  };

  /* 空 kind 兜底：主程序传错名字不该炸整个开屏 */
  kinds.blank = function () {};

  /* ------------------------------------------------------------------
     构造
     ------------------------------------------------------------------ */
  /* 八块屏共用一个动画调度器。之前每块屏自己起一条 requestAnimationFrame，
     同一帧被唤醒八次、清屏八次、分配八次渐变，星云段被明显抢走时间。
     这里保留各屏 19fps 的仪表节奏，但每帧只遍历一次任务表。 */
  var panelJobs = [];
  var panelLoopOn = false;
  function startPanelLoop() {
    if (panelLoopOn) return;
    panelLoopOn = true;
    function tick(now) {
      requestAnimationFrame(tick);
      for (var i = 0; i < panelJobs.length; i++) {
        var job = panelJobs[i];
        if (!job.root || !job.root.isConnected) {
          panelJobs.splice(i, 1); i--; continue;
        }
        /* 52ms（19fps）→ 62ms（16fps）：八块屏一起重画时每帧要清 8 张画布、
           建 8 组渐变，和星云抢的是同一块 GPU 时间。16fps 的仪表照样读得出"在动"，
           但省下来的这一档直接还给星云。
           现在再退到 78ms（13fps）—— 关键不在频率，而在相位：八块屏如果同帧到期，
           那一帧要连清 8 张画布 + 8 次纹理上传，就是用户感觉到的「一顿」。
           下面 push 时把每块的 last 按序号错开，它们就摊到 8 个不同的帧上。 */
        if (now - job.last < 78) continue;
        job.last = now;
        var t = (now - job.t0) / 1000;
        job.ctx.clearRect(0, 0, job.w, job.h);
        try { job.draw(job.ctx, job.w, job.h, t, job.def); } catch (e) {}
      }
    }
    requestAnimationFrame(tick);
  }

  window.Panel3 = {
    kinds: kinds,

    create: function (kind, def) {
      def = def || {};
      var w = def.w || 300;
      var h = def.h || 160;

      var root = document.createElement('div');
      root.className = 'p3';
      // 八块屏各走一套底色。以前全是同一块蓝玻璃，八块并排就是复制粘贴，
      // 整面墙没有主次。编号决定色系，见 panel-v3.css 里的 .p3-c1 ~ .p3-c8。
      root.classList.add('p3-c' + ((def.no || '1').replace(/^0/, '') || '1'));
      root.setAttribute('data-kind', kind || 'blank');
      root.style.width = w + 'px';
      root.style.height = h + 'px';
      if (def.x != null) root.style.left = def.x + 'px';
      if (def.y != null) root.style.top = def.y + 'px';
      // 透明度走 CSS 变量：入场动画的 to 帧要用它，
      // 直接写 style.opacity 会被 animation 的 fill 覆盖掉
      root.style.setProperty('--op', def.opacity == null ? 1 : def.opacity);
      // 只设 delay，不重写 animation 简写——
      // 简写会把 CSS 里的动画名和时长一起重置，v2 就在这里踩过一次
      root.style.animationDelay = (def.delay || 0) + 's';

      var shell = document.createElement('div');
      shell.className = 'p3-shell';

      /* 标题条用 createElement + textContent 拼，不用 innerHTML：
         def 里的 title / tag 将来可能由用户数据喂进来，拼字符串容易出问题。 */
      var head = document.createElement('div');
      head.className = 'p3-head';

      var no = document.createElement('span');
      no.className = 'p3-no';
      no.textContent = def.no || '00';

      var title = document.createElement('span');
      title.className = 'p3-title';
      title.textContent = def.title || '';

      var spacer = document.createElement('span');
      spacer.className = 'p3-spacer';

      var tag = document.createElement('span');
      tag.className = 'p3-tag';
      tag.textContent = def.tag || '';

      head.appendChild(no);
      head.appendChild(title);
      head.appendChild(spacer);
      head.appendChild(tag);

      var body = document.createElement('div');
      body.className = 'p3-body';

      /* 顶部反光层：纯色底会像色卡，这层把它变成「玻璃」。
         它压在图表上面、标题和读数下面，所以 z-index 卡在 2。 */
      var tint = document.createElement('div');
      tint.className = 'p3-tint';

      var cv = document.createElement('canvas');
      cv.className = 'p3-canvas';

      // 角标刻度放在标题条右端：内容区右上角要留给表格列头和数据读数。
      // 变量名不能叫 tick——下面 rAF 的回调函数也叫 tick，
      // var 会把函数声明覆盖成这个 DOM 元素，rAF 直接报「参数不是函数」。
      var tickMark = document.createElement('div');
      tickMark.className = 'p3-tick';
      head.appendChild(tickMark);

      // 底部读数行：每一行都是这块屏「正在测什么」的短标签。
      // 它同时承担排版密度的作用——面板不能只有标题和图表两个层次。
      var labels = document.createElement('div');
      labels.className = 'p3-labels';

      var foot = document.createElement('div');
      foot.className = 'p3-foot';
      var fl = document.createElement('span');
      fl.textContent = def.footL || '';
      var fr = document.createElement('b');
      fr.textContent = def.footR || '';
      foot.appendChild(fl);
      foot.appendChild(fr);

      var bar = document.createElement('div');
      bar.className = 'p3-bar';

      /* 切角斜线层：补 clip-path 裁掉的那四段边线。
         它必须压在扫描线下面、文字上面，所以 z-index 6。 */
      var edge = document.createElement('div');
      edge.className = 'p3-edge';

      body.appendChild(cv);
      body.appendChild(labels);

      shell.appendChild(tint);
      shell.appendChild(body);
      shell.appendChild(head);
      shell.appendChild(foot);
      shell.appendChild(bar);
      root.appendChild(shell);
      /* 切角斜线挂在 root 上而不是 shell 里：
         shell 有 border，子元素从 padding box（内缩 1px）起算，
         四段斜线会各往里缩 1px，跟边框的断口接不上，看起来像双线。
         放到 root 上就是相对整个 border box 定位，两端正好落在断口上。 */
      root.appendChild(edge);

      /* 每块面板的读数行不一样。这些不是随机字符串：
         它们对应各自 kind 真正画出来的东西，所以看起来是「同一套仪表」。 */
      var labelSet = {
        line:  [['SRC', 'CH 01'], ['MAIN', def.value || '2.47'], ['AUX', '1.13'], ['Δt', '0.02s']],
        meter: [['RPM', '9 420'], ['LOAD', '64 %'], ['LIM', '110'], ['DRIFT', '0.06']],
        table: [['ROWS', '05'], ['LAT', '12ms'], ['ERR', '00'], ['BUS', 'OPT']],
        bars:  [['BANDS', '32'], ['PEAK', '92%'], ['FLOOR', '14%'], ['AVG', '55%']],
        radar: [['SWEEP', '2.1s'], ['ECHO', '05'], ['GAIN', '0.82'], ['RANGE', '3.2km']]
      }[kind] || [];
      for (var i = 0; i < labelSet.length; i++) {
        var sp = document.createElement('span');
        var em = document.createElement('i');
        em.textContent = labelSet[i][0];
        var b = document.createElement('b');
        b.textContent = labelSet[i][1];
        sp.appendChild(em);
        sp.appendChild(document.createTextNode(' '));
        sp.appendChild(b);
        labels.appendChild(sp);
      }

      /* canvas 尺寸按 def 直接算，不读 clientWidth：
         create() 返回时元素还没进 DOM，clientWidth 会是 0。
         减去 head 22 + foot 16 + labels 14 + 两条 border，剩下的才是绘图区。 */
      var dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      var cw = w - 2;
      var ch = h - 22 - 16 - 14 - 2;
      cv.width = Math.max(1, Math.floor(cw * dpr));
      cv.height = Math.max(1, Math.floor(ch * dpr));
      cv.style.width = cw + 'px';
      cv.style.height = ch + 'px';

      var ctx = cv.getContext('2d');
      ctx.scale(dpr, dpr);

      var draw = kinds[kind] || kinds.blank;
      var t0 = (typeof performance !== 'undefined' ? performance.now() : Date.now());
      panelJobs.push({ root: root, ctx: ctx, draw: draw, def: def, t0: t0, w: cw, h: ch,
        last: t0 - 78 + panelJobs.length * 11 });
      startPanelLoop();

      return root;
    }
  };
})();

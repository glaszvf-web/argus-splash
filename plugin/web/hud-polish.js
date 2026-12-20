/* AEMEATH-ORIGIN · Aemeath 自产资产（AEMEATH 开屏插件 · 通用宿主版）· 2026-11-21 */
/* HUD 仪器细节层：给右侧五块面板补真实仪器级的刻度、数值、
   频谱、李萨如曲线和等高线底纹。画布在每块面板背后，内容仍由
   现有 DOM 提供，这一层负责“它不是一张网页卡片”。 */
(function () {
  'use strict';

  var started = false;
  var jobs = [];
  var statusTimer = 0;

  function ensure(layer, width, height) {
    if (layer.width !== Math.round(width) || layer.height !== Math.round(height)) {
      layer.width = Math.round(width);
      layer.height = Math.round(height);
    }
    var x = layer.getContext('2d');
    x.clearRect(0, 0, layer.width, layer.height);
    return x;
  }

  function line(ctx, a, b, c, d, color, w) {
    ctx.strokeStyle = color;
    ctx.lineWidth = w || 1;
    ctx.beginPath();
    ctx.moveTo(a, b);
    ctx.lineTo(c, d);
    ctx.stroke();
  }

  function dot(ctx, x, y, r, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, 6.2832);
    ctx.fill();
  }

  function arcGauges(ctx, w, h, t) {
    // 画布还没量到尺寸时（HUD 层还是 opacity:0 的那几帧）w/h 会是 0，
    // R 就成了 0，底下 r = R - k*5 直接变负数，ctx.arc 每次 tick 抛 IndexSizeError。
    // 一秒钟 60 条异常，既脏控制台又白烧 CPU，先兜住。
    if (!(w > 40 && h > 40)) return;
    var cx = w * .84, cy = h * .58, R = Math.min(w, h) * .20;
    for (var k = 0; k < 3; k++) {
      var r = R - k * 5;
      if (r < 1) continue;
      ctx.beginPath();
      ctx.arc(cx, cy, r, -Math.PI * .78, Math.PI * .38);
      ctx.strokeStyle = 'rgba(100,210,255,' + (.34 - k * .07) + ')';
      ctx.lineWidth = 4 - k;
      ctx.stroke();
      for (var i = 0; i < 24; i++) {
        var a = -Math.PI * .78 + i * Math.PI * 1.16 / 23;
        line(ctx, cx + Math.cos(a) * (r - 4), cy + Math.sin(a) * (r - 4),
             cx + Math.cos(a) * (r + 2), cy + Math.sin(a) * (r + 2),
             'rgba(165,238,255,.28)', .8);
      }
    }
    var va = Math.PI * .38 + Math.sin(t * .6) * .18;
    line(ctx, cx, cy, cx + Math.cos(va) * R * .76, cy + Math.sin(va) * R * .76,
         'rgba(222,251,255,.82)', 1.5);
    for (var b = 0; b < 18; b++) {
      var x = w * .07 + b * w * .032;
      var v = .35 + .5 * Math.abs(Math.sin(t * .9 + b * .52));
      ctx.fillStyle = b === 8 ? 'rgba(255,204,124,.55)' : 'rgba(90,198,255,.28)';
      ctx.fillRect(x, h - 12, Math.max(1, w * .018), -v * h * .16);
    }
    for (var s = 0; s < 5; s++) {
      var y = h * .28 + s * h * .105;
      line(ctx, w * .07, y, w * .64, y, 'rgba(120,220,255,.13)', 1);
      for (var q = 0; q < 5; q++) dot(ctx, w * (.12 + q * .11), y, 1.1, 'rgba(180,242,255,.38)');
    }
  }

  function spectrum(ctx, w, h, t) {
    ctx.strokeStyle = 'rgba(105,210,255,.13)';
    for (var g = 1; g < 5; g++) line(ctx, w * .06, h * g / 5, w * .94, h * g / 5, ctx.strokeStyle, 1);
    var n = 46;
    for (var i = 0; i < n; i++) {
      var x = w * .06 + i * w * .88 / n;
      var v = .16 + .74 * Math.abs(Math.sin(t * 1.35 + i * .34) * Math.sin(t * .72 + i * .11));
      var bh = v * h * .36;
      var grad = ctx.createLinearGradient(0, h * .84 - bh, 0, h * .84);
      grad.addColorStop(0, 'rgba(190,246,255,.54)');
      grad.addColorStop(.48, 'rgba(75,181,246,.28)');
      grad.addColorStop(1, 'rgba(35,120,205,.05)');
      ctx.fillStyle = grad;
      ctx.fillRect(x, h * .84 - bh, Math.max(1, w * .88 / n - 2), bh);
    }
    ctx.setLineDash([2, 4]);
    line(ctx, w * .06, h * .48, w * .94, h * .48, 'rgba(205,247,255,.32)', 1);
    ctx.setLineDash([]);
    for (var f = 0; f < 7; f++) {
      var fx = w * .08 + f * w * .14;
      ctx.fillStyle = 'rgba(175,235,255,.30)';
      ctx.font = '7px Consolas, monospace';
      ctx.fillText(String(2 + f * 2) + 'K', fx, h - 5);
    }
  }

  function echo(ctx, w, h, t) {
    for (var r = 0; r < 5; r++) {
      var y = h * .23 + r * h * .14;
      line(ctx, w * .08, y, w * .92, y, 'rgba(110,215,255,.12)', 1);
      for (var c = 0; c < 12; c++) {
        var x = w * .10 + c * w * .055;
        var v = Math.abs(Math.sin(t * (0.55 + c * .04) + r * 1.7));
        ctx.fillStyle = v > .82 ? 'rgba(255,205,128,.58)' : 'rgba(105,215,255,.28)';
        ctx.fillRect(x, y - 2, w * .034, 4 * v + 1);
      }
      dot(ctx, w * .075, y, 1.8, r === 1 ? 'rgba(255,205,128,.82)' : 'rgba(170,240,255,.72)');
    }
    for (var s = 0; s < 4; s++) {
      var bx = w * (.14 + s * .19);
      var bw = w * (.11 + .05 * Math.abs(Math.sin(t * .7 + s)));
      ctx.fillStyle = 'rgba(80,190,255,.13)';
      ctx.fillRect(bx, h * .88, bw, 2);
    }
  }

  function phase(ctx, w, h, t) {
    var cx = w * .76, cy = h * .48, R = Math.min(w, h) * .28;
    ctx.strokeStyle = 'rgba(115,220,255,.20)';
    ctx.beginPath(); ctx.arc(cx, cy, R, 0, 6.2832); ctx.stroke();
    for (var i = 0; i < 32; i++) {
      var a = i * 6.2832 / 32 + t * .08;
      line(ctx, cx + Math.cos(a) * (R - 4), cy + Math.sin(a) * (R - 4),
           cx + Math.cos(a) * (R + 2), cy + Math.sin(a) * (R + 2),
           i % 4 === 0 ? 'rgba(180,242,255,.48)' : 'rgba(110,210,255,.20)', .8);
    }
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(t * .34);
    line(ctx, 0, 0, R * .72, 0, 'rgba(220,250,255,.72)', 1.2);
    ctx.restore();
    ctx.beginPath();
    for (var x = w * .08; x < w * .62; x += 2) {
      var u = (x - w * .08) / (w * .54);
      var y = h * .48 + Math.sin(u * 9.4 + t * 1.8) * h * .18 +
              Math.sin(u * 17.2 - t * .9) * h * .045;
      x === w * .08 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
    }
    ctx.strokeStyle = 'rgba(155,230,255,.58)';
    ctx.lineWidth = 1.1;
    ctx.stroke();
    ctx.setLineDash([3, 5]);
    line(ctx, w * .08, h * .48, w * .62, h * .48, 'rgba(130,220,255,.20)', 1);
    ctx.setLineDash([]);
  }

  function terrain(ctx, w, h, t) {
    for (var k = 0; k < 14; k++) {
      ctx.beginPath();
      var phase = k * .47 + t * .10;
      for (var x = w * .06; x < w * .94; x += 3) {
        var u = (x - w * .06) / (w * .88);
        var y = h * (.15 + k * .045) + Math.sin(u * 8 + phase) * h * .045 +
                Math.sin(u * 17 - phase * .7) * h * .018;
        x === w * .06 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
      }
      ctx.strokeStyle = k % 4 === 0 ? 'rgba(205,248,255,.28)' : 'rgba(105,210,255,.17)';
      ctx.lineWidth = 1;
      ctx.stroke();
    }
    for (var g = 0; g < 6; g++) line(ctx, w * (.10 + g * .15), h * .10, w * (.10 + g * .15), h * .92, 'rgba(105,210,255,.08)', 1);
    for (var r = 0; r < 5; r++) line(ctx, w * .06, h * (.16 + r * .17), w * .94, h * (.16 + r * .17), 'rgba(105,210,255,.08)', 1);
  }

  var DRAW = {
    'ARC POWER / DISTRIBUTION': arcGauges,
    'COMMS / SPECTRUM': spectrum,
    'ECHO REGISTER': echo,
    'PHASE / I-Q': phase,
    'TERRAIN / OPTICAL FEED': terrain
  };

  function decorate(stack, title) {
    if (stack.dataset.hp === '1') return;
    stack.dataset.hp = '1';
    var cv = document.createElement('canvas');
    cv.className = 'hp-layer';
    stack.insertBefore(cv, stack.firstChild);

    var chip = document.createElement('span');
    chip.className = 'hp-chip';
    chip.textContent = 'CH ' + String(jobs.length + 1).padStart(2, '0');
    stack.appendChild(chip);

    var tag = document.createElement('span');
    tag.className = 'hp-tag';
    tag.textContent = title.indexOf('TERRAIN') >= 0 ? 'LOCK' : title.indexOf('PHASE') >= 0 ? 'SYNC' : 'NOMINAL';
    stack.appendChild(tag);
    jobs.push({ stack: stack, cv: cv, title: title, phase: Math.random() * 10, tag: tag });
  }

  function run() {
    if (started) return;
    started = true;
    document.querySelectorAll('#right .stack').forEach(function (stack) {
      var h4 = stack.querySelector('h4');
      var title = h4 ? h4.textContent.trim() : '';
      if (DRAW[title]) decorate(stack, title);
    });

    var last = 0;
    function tick(now) {
      requestAnimationFrame(tick);
      if (document.hidden) return;
      if (now - last < 68) return;
      last = now;
      var t = now / 1000;
      for (var i = 0; i < jobs.length; i++) {
        var j = jobs[i];
        if (!j.stack.isConnected) continue;
        var r = j.cv.getBoundingClientRect();
        if (r.width < 10 || r.height < 10) continue;
        var x = ensure(j.cv, r.width, r.height);
        DRAW[j.title](x, j.cv.width, j.cv.height, t + j.phase);
      }
      if (now - statusTimer > 1300) {
        statusTimer = now;
        for (var k = 0; k < jobs.length; k++) {
          var tag = jobs[k].tag;
          if (tag && Math.random() < .18) {
            tag.textContent = tag.textContent === 'SYNC' ? 'TRACK' : (tag.textContent === 'TRACK' ? 'SYNC' : (tag.textContent === 'LOCK' ? 'HOLD' : 'LOCK'));
          }
        }
      }
    }
    requestAnimationFrame(tick);
  }

  window.HUDPolish = { run: run };
})();

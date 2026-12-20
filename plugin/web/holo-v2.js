/* AEMEATH-ORIGIN · Aemeath 自产资产（AEMEATH 开屏插件 · 通用宿主版）· 2026-11-21 */
// 全息屏 v2：精细仪表盘。每块 = 双层切角框 + 标题栏 + Canvas 图表 + 底部状态行。
window.Holo2 = {
  kinds: {},

  create(kind, opts) {
    opts = opts || {};
    const root = document.createElement('div');
    root.className = 'h2';
    root.style.width = (opts.w || 300) + 'px';
    root.style.height = (opts.h || 160) + 'px';
    root.style.left = (opts.x || 0) + 'px';
    root.style.top = (opts.y || 0) + 'px';
    root.style.setProperty('--op', opts.opacity == null ? 1 : opts.opacity);
    // 注意顺序：animation 简写会把 animation-delay 一起重置，所以必须后设 delay
    root.style.animation = 'h2In .8s cubic-bezier(.2,.7,.3,1) both';
    root.style.animationDelay = (opts.delay || 0) + 's';

    const head = document.createElement('div');
    head.className = 'h2-head';
    head.innerHTML =
      '<span class="h2-no">' + (opts.no || '00') + '</span>' +
      '<span class="h2-title">' + (opts.title || '') + '</span>' +
      '<span class="h2-spacer"></span>' +
      '<span class="h2-tag">' + (opts.tag || '') + '</span>';

    const cv = document.createElement('canvas');
    cv.className = 'h2-canvas';

    const foot = document.createElement('div');
    foot.className = 'h2-foot';
    foot.innerHTML = '<span>' + (opts.footL || '') + '</span><b>' + (opts.footR || '') + '</b>';

    const p1 = document.createElement('div');
    p1.className = 'h2-port p1';
    const p2 = document.createElement('div');
    p2.className = 'h2-port p2';

    root.appendChild(head);
    root.appendChild(cv);
    root.appendChild(foot);
    root.appendChild(p1);
    root.appendChild(p2);

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const cw = (opts.w || 300) - 2;
    const ch = (opts.h || 160) - 20 - 15 - 4;
    cv.width = Math.floor(cw * dpr);
    cv.height = Math.floor(ch * dpr);
    cv.style.width = cw + 'px';
    cv.style.height = ch + 'px';
    const ctx = cv.getContext('2d');
    ctx.scale(dpr, dpr);

    const draw = this.kinds[kind] || this.kinds.blank;
    const t0 = performance.now();
    function tick(now) {
      const t = (now - t0) / 1000;
      ctx.clearRect(0, 0, cw, ch);
      try { draw(ctx, cw, ch, t, opts); } catch (e) {}
      requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
    return root;
  },
};

window.Holo2.kinds.blank = function () {};

/* ---------- 折线图：网格 + 刻度 + 数据点 ---------- */
window.Holo2.kinds.line = function (ctx, w, h, t, opts) {
  const pad = 14, top = 10, bottom = 18;
  const gw = w - pad * 2, gh = h - top - bottom;
  ctx.strokeStyle = 'rgba(79,212,255,.10)';
  ctx.lineWidth = 1;
  for (let i = 0; i <= 4; i++) {
    const y = top + gh * i / 4;
    ctx.beginPath(); ctx.moveTo(pad, y); ctx.lineTo(pad + gw, y); ctx.stroke();
  }
  for (let i = 0; i <= 6; i++) {
    const x = pad + gw * i / 6;
    ctx.beginPath(); ctx.moveTo(x, top); ctx.lineTo(x, top + gh); ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(79,212,255,.30)';
  ctx.strokeRect(pad, top, gw, gh);

  const n = 40;
  const series = opts.series || 2;
  for (let s = 0; s < series; s++) {
    ctx.beginPath();
    for (let i = 0; i <= n; i++) {
      const x = pad + gw * i / n;
      const v = 0.5 + 0.32 * Math.sin(i * 0.42 + t * (1.2 + s * 0.5) + s) +
                0.10 * Math.sin(i * 1.9 + t * 2.6 + s * 2);
      const y = top + gh * (1 - v);
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = s === 0 ? 'rgba(120,232,255,.88)' : 'rgba(70,150,230,.5)';
    ctx.lineWidth = s === 0 ? 1.4 : 1;
    ctx.stroke();
  }
  // 末尾亮点
  const lx = pad + gw;
  const ly = top + gh * (1 - (0.5 + 0.32 * Math.sin(n * 0.42 + t * 1.2)));
  ctx.fillStyle = 'rgba(200,250,255,.95)';
  ctx.beginPath(); ctx.arc(lx, ly, 2.2, 0, Math.PI * 2); ctx.fill();

  ctx.fillStyle = 'rgba(120,200,240,.45)';
  ctx.font = '8px Consolas,monospace';
  ctx.textBaseline = 'top';
  const labels = opts.labels || ['-60s', '-40s', '-20s', 'NOW'];
  labels.forEach(function (lb, i) {
    ctx.fillText(lb, pad + gw * i / (labels.length - 1) - 8, top + gh + 4);
  });
};

/* ---------- 雷达盘：刻度环 + 扫描 + 光点 ---------- */
window.Holo2.kinds.radar = function (ctx, w, h, t) {
  const cx = w / 2, cy = h / 2 + 2, R = Math.min(w, h) * 0.40;

  ctx.strokeStyle = 'rgba(79,212,255,.14)';
  ctx.lineWidth = 1;
  for (let i = 1; i <= 4; i++) {
    ctx.beginPath();
    ctx.arc(cx, cy, R * i / 4, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(79,212,255,.09)';
  for (let i = 0; i < 12; i++) {
    const a = i * Math.PI / 6;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(a) * R, cy + Math.sin(a) * R);
    ctx.stroke();
  }
  // 外圈刻度
  ctx.strokeStyle = 'rgba(79,212,255,.35)';
  for (let i = 0; i < 60; i++) {
    const a = i * Math.PI / 30;
    const r0 = R * (i % 5 === 0 ? 0.93 : 0.965);
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
    ctx.lineTo(cx + Math.cos(a) * R, cy + Math.sin(a) * R);
    ctx.stroke();
  }

  const ang = t * 1.5;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(ang);
  const g = ctx.createLinearGradient(0, 0, R, 0);
  g.addColorStop(0, 'rgba(120,232,255,.42)');
  g.addColorStop(1, 'rgba(120,232,255,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.arc(0, 0, R, -0.5, 0);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(160,245,255,.75)';
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(R, 0); ctx.stroke();
  ctx.restore();

  const blips = [[0.6, 0.9], [1.9, 1.6], [2.8, 2.2], [4.4, 1.1], [5.2, 2.6]];
  for (let i = 0; i < blips.length; i++) {
    const a = blips[i][0] + t * 0.05;
    const r = R * (blips[i][1] / 3.2);
    const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r;
    const p = 0.35 + 0.65 * Math.abs(Math.sin(t * 1.6 + i));
    ctx.fillStyle = 'rgba(200,250,255,' + p + ')';
    ctx.beginPath(); ctx.arc(x, y, 1.9, 0, Math.PI * 2); ctx.fill();
  }
  ctx.fillStyle = 'rgba(150,240,255,.85)';
  ctx.beginPath(); ctx.arc(cx, cy, 2.2, 0, Math.PI * 2); ctx.fill();
};

/* ---------- 表格：多行数据 + 状态点 ---------- */
window.Holo2.kinds.table = function (ctx, w, h, t, opts) {
  const rows = opts.rows || [
    ['PWR 01', '2.4', 'OK'],
    ['PWR 02', '1.9', 'OK'],
    ['COOL A', '76.0', 'OK'],
    ['COOL B', '75.4', 'OK'],
    ['LOAD', '41.2', 'OK'],
  ];
  const pad = 10;
  const rh = (h - pad * 2) / rows.length;
  ctx.font = '9px Consolas,monospace';
  ctx.textBaseline = 'middle';

  for (let i = 0; i < rows.length; i++) {
    const y = pad + rh * i + rh / 2;
    if (i % 2 === 0) {
      ctx.fillStyle = 'rgba(40,110,170,.10)';
      ctx.fillRect(0, pad + rh * i, w, rh);
    }
    ctx.fillStyle = 'rgba(120,200,240,.55)';
    ctx.fillText(rows[i][0], pad, y);
    ctx.fillStyle = 'rgba(200,245,255,.82)';
    ctx.fillText(rows[i][1], w * 0.52, y);
    const ok = rows[i][2] === 'OK';
    ctx.fillStyle = ok ? 'rgba(120,255,200,.8)' : 'rgba(255,200,90,.8)';
    ctx.beginPath(); ctx.arc(w - pad - 3, y, 2, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = ok ? 'rgba(120,255,200,.6)' : 'rgba(255,200,90,.6)';
    ctx.fillText(rows[i][2], w - pad - 22, y);
  }
  // 底部脉冲线
  ctx.strokeStyle = 'rgba(79,212,255,.22)';
  ctx.beginPath();
  for (let x = 0; x <= w; x += 3) {
    const y = h - 3 + Math.sin(x * 0.12 + t * 3) * 1.6;
    if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.stroke();
};

/* ---------- 柱状：频谱条 ---------- */
window.Holo2.kinds.bars = function (ctx, w, h, t, opts) {
  const n = opts.count || 28;
  const pad = 8;
  const bw = (w - pad * 2) / n;
  for (let i = 0; i < n; i++) {
    const v = 0.25 + 0.75 * Math.abs(Math.sin(t * 1.4 + i * 0.55) * Math.sin(t * 0.7 + i * 0.21));
    const bh = (h - pad * 2) * v;
    const x = pad + i * bw;
    const grad = ctx.createLinearGradient(0, h - pad - bh, 0, h - pad);
    grad.addColorStop(0, 'rgba(150,240,255,.85)');
    grad.addColorStop(1, 'rgba(40,120,200,.15)');
    ctx.fillStyle = grad;
    ctx.fillRect(x + bw * 0.2, h - pad - bh, bw * 0.6, bh);
  }
  ctx.strokeStyle = 'rgba(79,212,255,.16)';
  ctx.beginPath(); ctx.moveTo(pad, h - pad); ctx.lineTo(w - pad, h - pad); ctx.stroke();
};

/* ---------- 大数字 + 波形 ---------- */
window.Holo2.kinds.meter = function (ctx, w, h, t, opts) {
  const v = opts.value || '38.6';
  ctx.font = '26px Consolas,monospace';
  ctx.fillStyle = 'rgba(210,250,255,.92)';
  ctx.textBaseline = 'top';
  ctx.fillText(v, 10, 8);
  ctx.font = '9px Consolas,monospace';
  ctx.fillStyle = 'rgba(120,200,240,.5)';
  ctx.fillText(opts.unit || 'DEG C', 10 + ctx.measureText(v).width + 34, 14);

  ctx.strokeStyle = 'rgba(120,232,255,.55)';
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  for (let x = 10; x <= w - 10; x += 2) {
    const y = h - 22 + Math.sin(x * 0.055 + t * 2.1) * 5 + Math.sin(x * 0.11 + t) * 2;
    if (x === 10) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.stroke();

  ctx.strokeStyle = 'rgba(79,212,255,.15)';
  ctx.beginPath(); ctx.moveTo(10, h - 10); ctx.lineTo(w - 10, h - 10); ctx.stroke();
};

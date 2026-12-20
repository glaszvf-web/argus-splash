// 全息屏组件：一块屏 = 边框 + 标题条 + Canvas2D 内容。
// 内容按类型分，之后星云两侧那八块可点读模块复用同一套。
window.HoloPanel = {
  kinds: {},
  create(kind, opts) {
    opts = opts || {};
    const root = document.createElement('div');
    root.className = 'holo';
    root.style.width = (opts.w || 260) + 'px';
    root.style.height = (opts.h || 150) + 'px';
    root.style.left = (opts.x || 0) + 'px';
    root.style.top = (opts.y || 0) + 'px';
    root.style.setProperty('--op', opts.opacity == null ? 1 : opts.opacity);
    root.style.animationDelay = (opts.delay || 0) + 's';

    const head = document.createElement('div');
    head.className = 'holo-head';
    head.textContent = opts.title || '';

    const cv = document.createElement('canvas');
    cv.className = 'holo-canvas';
    root.appendChild(head);
    root.appendChild(cv);

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const cw = (opts.w || 260) - 2;
    const ch = (opts.h || 150) - 23;
    cv.width = Math.floor(cw * dpr);
    cv.height = Math.floor(ch * dpr);
    cv.style.width = cw + 'px';
    cv.style.height = ch + 'px';
    const ctx = cv.getContext('2d');
    ctx.scale(dpr, dpr);

    const draw = this.kinds[kind] || this.kinds.blank;
    let t0 = performance.now();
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

const CY = 'rgba(120,232,255,';

window.HoloPanel.kinds.radar = function (ctx, w, h, t) {
  const cx = w / 2, cy = h / 2, R = Math.min(w, h) * 0.40;
  ctx.strokeStyle = CY + '0.30)';
  ctx.lineWidth = 1;
  for (let i = 1; i <= 3; i++) {
    ctx.beginPath();
    ctx.arc(cx, cy, R * i / 3, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(cx - R, cy); ctx.lineTo(cx + R, cy);
  ctx.moveTo(cx, cy - R); ctx.lineTo(cx, cy + R);
  ctx.strokeStyle = CY + '0.16)';
  ctx.stroke();

  const a = t * 1.6;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(a);
  const g = ctx.createLinearGradient(0, 0, R, 0);
  g.addColorStop(0, 'rgba(120,232,255,0.42)');
  g.addColorStop(1, 'rgba(120,232,255,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.arc(0, 0, R, -0.42, 0);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = CY + '0.55)';
  ctx.beginPath();
  ctx.moveTo(0, 0); ctx.lineTo(R, 0);
  ctx.stroke();
  ctx.restore();

  for (let i = 0; i < 5; i++) {
    const ang = i * 1.7 + 0.4;
    const rr = R * (0.35 + 0.5 * ((i * 37) % 100) / 100);
    const x = cx + Math.cos(ang) * rr;
    const y = cy + Math.sin(ang) * rr;
    const p = 0.5 + 0.5 * Math.sin(t * 2 + i);
    ctx.fillStyle = 'rgba(200,245,255,' + (0.35 + p * 0.6) + ')';
    ctx.beginPath();
    ctx.arc(x, y, 2.0, 0, Math.PI * 2);
    ctx.fill();
  }
};

window.HoloPanel.kinds.wave = function (ctx, w, h, t, opts) {
  ctx.strokeStyle = CY + '0.20)';
  ctx.lineWidth = 1;
  for (let i = 1; i < 4; i++) {
    const y = (h / 4) * i;
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
  }
  const amp = opts.amp || 0.30;
  ctx.beginPath();
  for (let x = 0; x <= w; x += 2) {
    const ph = x * 0.035 - t * 2.2;
    const y = h / 2 + Math.sin(ph) * h * amp + Math.sin(ph * 2.7 + 1.3) * h * amp * 0.32;
    if (x === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.strokeStyle = CY + '0.9)';
  ctx.lineWidth = 1.4;
  ctx.stroke();

  ctx.beginPath();
  for (let x = 0; x <= w; x += 3) {
    const ph = x * 0.021 - t * 1.1;
    const y = h * 0.72 + Math.sin(ph) * h * 0.12;
    if (x === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.strokeStyle = 'rgba(90,160,255,0.55)';
  ctx.lineWidth = 1;
  ctx.stroke();
};

window.HoloPanel.kinds.stats = function (ctx, w, h, t, opts) {
  const rows = opts.rows || ['POWER 98.4%', 'THERMAL 38.6 C', 'FLOW 1.42 L/S', 'SYNC ONLINE'];
  ctx.font = '10px Consolas, monospace';
  ctx.textBaseline = 'middle';
  for (let i = 0; i < rows.length; i++) {
    const y = 12 + i * ((h - 18) / rows.length);
    const p = 0.35 + 0.65 * Math.abs(Math.sin(t * 0.6 + i * 1.1));
    ctx.fillStyle = 'rgba(120,232,255,' + (0.30 + p * 0.5) + ')';
    ctx.fillRect(6, y - 1, 3, 3);
    ctx.fillStyle = 'rgba(180,235,255,0.72)';
    ctx.fillText(rows[i], 16, y);
    const bw = (w - 26) * p;
    ctx.fillStyle = 'rgba(70,170,240,0.18)';
    ctx.fillRect(16, y + 8, w - 26, 2);
    ctx.fillStyle = 'rgba(120,232,255,0.55)';
    ctx.fillRect(16, y + 8, bw, 2);
  }
};

window.HoloPanel.kinds.log = function (ctx, w, h, t, opts) {
  const lines = opts.lines || [
    'BOOT SEQUENCE 0x1A',
    'CORE HANDSHAKE ... OK',
    'THERMAL LOOP ... STABLE',
    'NAV ARRAY ... ONLINE',
    'WORKSPACE LINK ... READY',
  ];
  ctx.font = '9.5px Consolas, monospace';
  ctx.textBaseline = 'middle';
  for (let i = 0; i < lines.length; i++) {
    const appear = t * 0.5 - i * 0.35;
    const p = Math.max(0, Math.min(1, appear));
    if (p <= 0) continue;
    const y = 11 + i * ((h - 16) / lines.length);
    ctx.fillStyle = 'rgba(140,235,255,' + (0.55 * p) + ')';
    ctx.fillText(lines[i], 8, y);
  }
  const cursorY = 11 + Math.min(lines.length - 1, Math.floor(t * 0.5)) * ((h - 16) / lines.length);
  if (Math.floor(t * 2) % 2 === 0) {
    ctx.fillStyle = 'rgba(160,245,255,0.8)';
    ctx.fillRect(8, cursorY + 7, 5, 1.5);
  }
};

window.HoloPanel.kinds.blank = function () {};
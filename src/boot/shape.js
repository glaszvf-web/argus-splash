// 形状层：从一张图里采样轮廓点云。渲染层不关心这张图长什么样。
// 自动识别两种图：透明底图走 alpha；带底色的图标走亮度阈值。
window.NebulaShape = {
  sample(img, opts) {
    opts = opts || {};
    const W = img.naturalWidth || img.width;
    const H = img.naturalHeight || img.height;
    const cv = document.createElement('canvas');
    cv.width = W; cv.height = H;
    const ctx = cv.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(img, 0, 0, W, H);
    const d = ctx.getImageData(0, 0, W, H).data;

    const alpha = new Float32Array(W * H);
    const luma = new Float32Array(W * H);
    let opaque = 0;
    for (let i = 0; i < W * H; i++) {
      const r = d[i * 4], g = d[i * 4 + 1], b = d[i * 4 + 2];
      const a = d[i * 4 + 3] / 255;
      alpha[i] = a;
      luma[i] = (r * 0.299 + g * 0.587 + b * 0.114) / 255;
      if (a > 0.5) opaque++;
    }
    const cover = opaque / (W * H);
    const mode = opts.mode || (cover > 0.9 ? 'luma' : 'alpha');
    const thr = opts.lumaThreshold == null ? 0.22 : opts.lumaThreshold;
    const c = mode === 'luma' ? luma : alpha;

    function valid(i) {
      if (alpha[i] < 0.3) return false;
      if (mode === 'luma') return luma[i] > thr;
      return true;
    }

    // 自动裁到形状外接框，去掉图标四周的留白
    let minX = W, minY = H, maxX = 0, maxY = 0, found = false;
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        if (!valid(y * W + x)) continue;
        found = true;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
    if (!found) { minX = 0; minY = 0; maxX = W - 1; maxY = H - 1; }

    function edgeAt(x, y) {
      if (x < 1 || y < 1 || x >= W - 1 || y >= H - 1) return 0;
      const i = y * W + x;
      const dx = Math.abs(c[i + 1] - c[i - 1]);
      const dy = Math.abs(c[i + W] - c[i - W]);
      return Math.min(1, (dx + dy) * (mode === 'luma' ? 3.0 : 0.9));
    }

    const count = opts.count || 22000;
    const edgeBias = opts.edgeBias == null ? 0.88 : opts.edgeBias;
    const pts = [];
    let guard = 0;
    const maxGuard = count * 60;
    while (pts.length < count && guard < maxGuard) {
      guard++;
      const x = (Math.random() * W) | 0;
      const y = (Math.random() * H) | 0;
      if (!valid(y * W + x)) continue;
      const e = edgeAt(x, y);
      const p = edgeBias * e + (1 - edgeBias) * 0.26;
      if (Math.random() > p) continue;
      pts.push({ x: x, y: y, w: e });
    }
    return { pts: pts, W: W, H: H, mode: mode, bbox: { minX: minX, minY: minY, maxX: maxX, maxY: maxY } };
  },
};
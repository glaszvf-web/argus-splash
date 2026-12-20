// 渲染层：只认点集，不认图片来源。
window.NebulaRender = function (canvas, shape, opts) {
  opts = opts || {};
  const THREE = window.THREE;
  const renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setClearColor(0x020408, 1);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 120);
  camera.position.set(0, 0, 4.3);

  const group = new THREE.Group();
  scene.add(group);

  const pts = shape.pts;
  const n = pts.length;
  const pos = new Float32Array(n * 3);
  const col = new Float32Array(n * 3);
  const basePos = new Float32Array(n * 3);
  const seed = new Float32Array(n);
  const spin = new Float32Array(n);

  const bb = shape.bbox || { minX: 0, minY: 0, maxX: shape.W - 1, maxY: shape.H - 1 };
  const bw = Math.max(1, bb.maxX - bb.minX);
  const bh = Math.max(1, bb.maxY - bb.minY);
  const cx = bb.minX + bw / 2;
  const cy = bb.minY + bh / 2;
  const k = 1.95 / Math.max(bw, bh);

  for (let i = 0; i < n; i++) {
    const p = pts[i];
    const x = (p.x - cx) * k;
    const y = -(p.y - cy) * k;
    const r = Math.min(1, Math.hypot(x, y) / 1.05);
    const thick = 0.34 * (1 - r * 0.30) * (0.35 + 0.65 * (p.w == null ? 0.5 : p.w));
    const z = (Math.random() * 2 - 1) * thick;
    basePos[i * 3] = x; basePos[i * 3 + 1] = y; basePos[i * 3 + 2] = z;
    pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z;

    const hot = Math.random() < 0.055;
    if (hot) {
      col[i * 3] = 0.92; col[i * 3 + 1] = 0.98; col[i * 3 + 2] = 1.0;
    } else {
      const dim = Math.random();
      col[i * 3] = 0.08 + dim * 0.26;
      col[i * 3 + 1] = 0.38 + dim * 0.44;
      col[i * 3 + 2] = 0.68 + dim * 0.32;
    }
    seed[i] = Math.random() * Math.PI * 2;
    spin[i] = 0.6 + Math.random() * 1.4;
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geom.setAttribute('color', new THREE.BufferAttribute(col, 3));

  const mat = new THREE.PointsMaterial({
    size: 0.0145,
    vertexColors: true,
    transparent: true,
    opacity: 0.92,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    sizeAttenuation: true,
  });
  const cloud = new THREE.Points(geom, mat);
  group.add(cloud);

  // 背景深空粒子：稀疏、远离、低亮度
  const bn = 900;
  const bpos = new Float32Array(bn * 3);
  const bcol = new Float32Array(bn * 3);
  for (let i = 0; i < bn; i++) {
    const rr = 8 + Math.random() * 10;
    const th = Math.random() * Math.PI * 2;
    const ph = Math.acos(2 * Math.random() - 1);
    bpos[i * 3] = rr * Math.sin(ph) * Math.cos(th);
    bpos[i * 3 + 1] = rr * Math.sin(ph) * Math.sin(th);
    bpos[i * 3 + 2] = rr * Math.cos(ph);
    const b = 0.25 + Math.random() * 0.35;
    bcol[i * 3] = b * 0.6; bcol[i * 3 + 1] = b * 0.85; bcol[i * 3 + 2] = b;
  }
  const bg = new THREE.BufferGeometry();
  bg.setAttribute('position', new THREE.BufferAttribute(bpos, 3));
  bg.setAttribute('color', new THREE.BufferAttribute(bcol, 3));
  scene.add(new THREE.Points(bg, new THREE.PointsMaterial({
    size: 0.045, vertexColors: true, transparent: true,
    opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true,
  })));

  // 交互：拖拽旋转 + 惯性 + 滚轮缩放
  let dragging = false, px = 0, py = 0;
  let vx = 0, vy = 0;
  const qs = new URLSearchParams(location.search);
  const rot = { x: parseFloat(qs.get('rotx') || '0') || 0, y: parseFloat(qs.get('roty') || '0') || 0 };
  canvas.style.touchAction = 'none';
  canvas.addEventListener('pointerdown', function (e) {
    dragging = true; px = e.clientX; py = e.clientY;
    vx = 0; vy = 0;
    try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
  });
  window.addEventListener('pointermove', function (e) {
    if (!dragging) return;
    const dx = e.clientX - px, dy = e.clientY - py;
    px = e.clientX; py = e.clientY;
    // 直接跟手：位移进角度；速度只取最近一帧，作为松手后的惯性起点
    rot.y += dx * 0.0045;
    rot.x += dy * 0.0045;
    vy = dx * 0.0045;
    vx = dy * 0.0045;
  });
  window.addEventListener('pointerup', function () { dragging = false; });
  canvas.addEventListener('wheel', function (e) {
    e.preventDefault();
    camera.position.z = Math.max(2.3, Math.min(7.2, camera.position.z + e.deltaY * 0.0013));
  }, { passive: false });

  function resize() {
    const w = canvas.clientWidth || window.innerWidth;
    const h = canvas.clientHeight || window.innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  window.addEventListener('resize', resize);

  let t0 = performance.now();
  let energy = 0;   // 0..1，由外部（语音响度）写入
  function tick(now) {
    const t = (now - t0) / 1000;

    if (!dragging) {
      rot.x += vx; rot.y += vy;
      vx *= 0.93; vy *= 0.93;
    }
    rot.x = Math.max(-1.2, Math.min(1.2, rot.x));
    group.rotation.x = rot.x;
    group.rotation.y = rot.y;

    // 沿轮廓流动 + 呼吸
    for (let i = 0; i < n; i++) {
      const s = seed[i];
      const sp = spin[i];
      const bx = basePos[i * 3];
      const by = basePos[i * 3 + 1];
      const bz = basePos[i * 3 + 2];
      pos[i * 3] = bx + Math.sin(t * 0.55 * sp + s) * 0.011;
      pos[i * 3 + 1] = by + Math.cos(t * 0.48 * sp + s * 1.3) * 0.011;
      pos[i * 3 + 2] = bz + Math.sin(t * 0.62 * sp + s * 0.7) * 0.016;
    }
    geom.attributes.position.needsUpdate = true;

    const breath = 1 + Math.sin(t * 0.9) * 0.012 + energy * 0.085;
    group.scale.setScalar(breath);
    mat.opacity = 0.86 + energy * 0.14;
    mat.size = 0.0145 + energy * 0.0042;

    renderer.render(scene, camera);
    requestAnimationFrame(tick);
  }

  resize();
  requestAnimationFrame(tick);
  return {
    group: group,
    camera: camera,
    setEnergy: function (v) { energy = Math.max(0, Math.min(1, v || 0)); },
    getEnergy: function () { return energy; }
  };
};
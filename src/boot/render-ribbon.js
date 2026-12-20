// 丝带星云：粒子沿图标轮廓流动，多条丝带交错，带厚度与前后层次。
window.NebulaRibbon = function (canvas, contour, opts) {
  opts = opts || {};
  const THREE = window.THREE;
  const renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setClearColor(0x010306, 1);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 120);
  camera.position.set(0, 0, 4.6);

  const group = new THREE.Group();
  scene.add(group);

  const W = contour.w, H = contour.h;
  const cx = W / 2, cy = H / 2;
  const k = 2.55 / Math.max(W, H);
  const loop = contour.loops[0].points;
  const N = loop.length;

  const pts = [];
  for (let i = 0; i < N; i++) {
    pts.push([(loop[i][0] - cx) * k, -(loop[i][1] - cy) * k]);
  }

  function sample(u) {
    u = u - Math.floor(u);
    const f = u * N;
    const i = Math.floor(f) % N;
    const j = (i + 1) % N;
    const t = f - Math.floor(f);
    const x = pts[i][0] + (pts[j][0] - pts[i][0]) * t;
    const y = pts[i][1] + (pts[j][1] - pts[i][1]) * t;
    let dx = pts[j][0] - pts[i][0];
    let dy = pts[j][1] - pts[i][1];
    const len = Math.hypot(dx, dy) || 1e-6;
    return { x: x, y: y, nx: -dy / len, ny: dx / len };
  }

  const RIBBONS = 7;
  const PER = 3200;
  const total = RIBBONS * PER;

  const pos = new Float32Array(total * 3);
  const col = new Float32Array(total * 3);
  const u0 = new Float32Array(total);
  const wOff = new Float32Array(total);
  const spd = new Float32Array(total);
  const zOff = new Float32Array(total);
  const rw = new Float32Array(total);
  const ph = new Float32Array(total);
  const turns = new Float32Array(total);
  const amp = new Float32Array(total);
  const rzPhase = new Float32Array(total);
  const radAmp = new Float32Array(total);
  const radTurns = new Float32Array(total);

  for (let r = 0; r < RIBBONS; r++) {
    // 每条丝带：宽度、绕行圈数、振幅、相位都不同，叠起来才有体积
    const rwv = 0.040 + 0.165 * Math.random();
    const rz = (Math.random() * 2 - 1) * 0.10;
    const rph = Math.random() * Math.PI * 2;
    const rturns = 2 + Math.floor(Math.random() * 3);
    const ramp = 0.22 + Math.random() * 0.34;
    for (let i = 0; i < PER; i++) {
      const idx = r * PER + i;
      u0[idx] = Math.random();
      wOff[idx] = (i / PER - 0.5);   // 沿带子均匀铺开，粒子才成「带」不成「雾」
      spd[idx] = 0.006 + Math.random() * 0.018;
      zOff[idx] = rz;
      rw[idx] = rwv;
      turns[idx] = rturns;
      amp[idx] = ramp;
      rzPhase[idx] = rph + Math.random() * 0.8;
      radAmp[idx] = 0.12 + Math.random() * 0.22;
      radTurns[idx] = 1 + Math.floor(Math.random() * 2);
      ph[idx] = rph + Math.random() * 0.6;

      const hot = Math.random() < 0.09;
      if (hot) {
        col[idx * 3] = 0.86; col[idx * 3 + 1] = 0.97; col[idx * 3 + 2] = 1.0;
      } else {
        col[idx * 3] = 0.08 + Math.random() * 0.20;
        col[idx * 3 + 1] = 0.52 + Math.random() * 0.36;
        col[idx * 3 + 2] = 0.84 + Math.random() * 0.16;
      }
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geom.setAttribute('color', new THREE.BufferAttribute(col, 3));

  const mat = new THREE.PointsMaterial({
    size: 0.0115,
    vertexColors: true,
    transparent: true,
    opacity: 0.9,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    sizeAttenuation: true,
  });
  group.add(new THREE.Points(geom, mat));

  // 背景深空粒子
  const bn = 800;
  const bpos = new Float32Array(bn * 3);
  const bcol = new Float32Array(bn * 3);
  for (let i = 0; i < bn; i++) {
    const rr = 7 + Math.random() * 9;
    const th = Math.random() * Math.PI * 2;
    const pp = Math.acos(2 * Math.random() - 1);
    bpos[i * 3] = rr * Math.sin(pp) * Math.cos(th);
    bpos[i * 3 + 1] = rr * Math.sin(pp) * Math.sin(th);
    bpos[i * 3 + 2] = rr * Math.cos(pp);
    const b = 0.18 + Math.random() * 0.26;
    bcol[i * 3] = b * 0.55; bcol[i * 3 + 1] = b * 0.8; bcol[i * 3 + 2] = b;
  }
  const bg = new THREE.BufferGeometry();
  bg.setAttribute('position', new THREE.BufferAttribute(bpos, 3));
  bg.setAttribute('color', new THREE.BufferAttribute(bcol, 3));
  scene.add(new THREE.Points(bg, new THREE.PointsMaterial({
    size: 0.04, vertexColors: true, transparent: true,
    opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true,
  })));

  // 交互
  let dragging = false, px = 0, py = 0, vx = 0, vy = 0;
  const qs = new URLSearchParams(location.search);
  const rot = { x: parseFloat(qs.get('rotx') || '0') || 0, y: parseFloat(qs.get('roty') || '0') || 0 };
  canvas.style.touchAction = 'none';
  canvas.addEventListener('pointerdown', function (e) {
    dragging = true; px = e.clientX; py = e.clientY; vx = 0; vy = 0;
    try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
  });
  window.addEventListener('pointermove', function (e) {
    if (!dragging) return;
    const dx = e.clientX - px, dy = e.clientY - py;
    px = e.clientX; py = e.clientY;
    rot.y += dx * 0.0045;
    rot.x += dy * 0.0045;
    vy = dx * 0.0045;
    vx = dy * 0.0045;
  });
  window.addEventListener('pointerup', function () { dragging = false; });
  canvas.addEventListener('wheel', function (e) {
    e.preventDefault();
    camera.position.z = Math.max(2.6, Math.min(7.4, camera.position.z + e.deltaY * 0.0013));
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
  let energy = 0;

  function tick(now) {
    const t = (now - t0) / 1000;

    if (!dragging) {
      rot.x += vx; rot.y += vy;
      vx *= 0.93; vy *= 0.93;
    }
    rot.x = Math.max(-1.2, Math.min(1.2, rot.x));
    group.rotation.x = rot.x;
    group.rotation.y = rot.y;

    const flow = 1 + energy * 0.7;
    for (let i = 0; i < total; i++) {
      const u = (u0[i] + t * spd[i] * flow) % 1;
      const s = sample(u);
      const wob = Math.sin(t * 1.4 + ph[i]) * 0.012;
      const off = wOff[i] * rw[i];
      const ring = u * Math.PI * 2 * turns[i] + rzPhase[i];
      // 径向呼吸：让丝带脱开轮廓所在的平面，在空间里绕着走
      const rr = 1 + Math.sin(u * Math.PI * 2 * radTurns[i] + rzPhase[i] * 1.7 + t * 0.35) * radAmp[i];
      pos[i * 3] = s.x * rr + s.nx * (off + wob);
      pos[i * 3 + 1] = s.y * rr + s.ny * (off + wob);
      pos[i * 3 + 2] = zOff[i] + Math.sin(ring + t * 0.6) * amp[i]
                      + Math.sin(t * 0.9 + ph[i] * 1.7) * 0.035;
    }
    geom.attributes.position.needsUpdate = true;

    const breath = 1 + Math.sin(t * 0.8) * 0.010 + energy * 0.06;
    group.scale.setScalar(breath);
    mat.opacity = 0.88 + energy * 0.12;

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
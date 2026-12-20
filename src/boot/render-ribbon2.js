// 丝带星云 v2 —— 移植自 GDDXX-Aemeath 的 ribbonGeo / ribbonBall
// 原实现是「丝带绕成球」，这里把路径换成鲸鱼轮廓，保留带宽变化、顶点正弦变形与边缘发光。
window.NebulaRibbon2 = function (canvas, contour, opts) {
  opts = opts || {};
  const THREE = window.THREE;
  const TAU = Math.PI * 2;

  const renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setClearColor(0x010306, 1);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 120);
  camera.position.set(0, 0, 3.6);

  const group = new THREE.Group();
  scene.add(group);

  // ---- 轮廓 ----
  const loop = contour.loops[0].points;
  const N = loop.length;
  const W = contour.w, H = contour.h;
  const k = 2.35 / Math.max(W, H);
  const P2 = loop.map(function (p) {
    return [(p[0] - W / 2) * k, -(p[1] - H / 2) * k];
  });

  function sample(u) {
    u = u - Math.floor(u);
    const f = u * N;
    const i = Math.floor(f) % N;
    const j = (i + 1) % N;
    const t = f - Math.floor(f);
    return [
      P2[i][0] + (P2[j][0] - P2[i][0]) * t,
      P2[i][1] + (P2[j][1] - P2[i][1]) * t
    ];
  }

  let seed = 20261117;
  function rng() { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; }

  // ---- 丝带几何：沿轮廓 + z 起伏 + 随机空间旋转 ----
  function ribbonGeo(w0, seg, zAmp, turns, phase, tiltX, tiltY) {
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(tiltX, tiltY, (rng() - 0.5) * 0.5));
    const P = [];
    for (let i = 0; i <= seg; i++) {
      const u = i / seg;
      const s = sample(u);
      const z = Math.sin(u * TAU * turns + phase) * zAmp;
      const v = new THREE.Vector3(s[0], s[1], z).applyQuaternion(q);
      P.push(v);
    }
    const pos = new Float32Array((seg + 1) * 6);
    const uv = new Float32Array((seg + 1) * 4);
    const nrm = new Float32Array((seg + 1) * 6);
    const idx = [];
    const T = new THREE.Vector3(), Nv = new THREE.Vector3(), B = new THREE.Vector3();
    for (let i = 0; i <= seg; i++) {
      const a = P[(i + seg - 1) % seg];
      const b = P[(i + 1) % seg];
      const p = P[i];
      T.subVectors(b, a).normalize();
      Nv.copy(p).normalize();
      B.crossVectors(T, Nv).normalize();
      const u = i / seg;
      const w = w0 * (0.28 + 0.72 * Math.pow(0.5 + 0.5 * Math.sin(u * TAU * 2 + phase), 1.4));
      for (let s = 0; s < 2; s++) {
        const sg = s ? 0.5 : -0.5;
        const o = i * 2 + s;
        pos[o * 3] = p.x + B.x * w * sg;
        pos[o * 3 + 1] = p.y + B.y * w * sg;
        pos[o * 3 + 2] = p.z + B.z * w * sg;
        uv[o * 2] = u;
        uv[o * 2 + 1] = s;
        nrm[o * 3] = Nv.x; nrm[o * 3 + 1] = Nv.y; nrm[o * 3 + 2] = Nv.z;
      }
      if (i < seg) {
        const o = i * 2;
        idx.push(o, o + 1, o + 2, o + 1, o + 3, o + 2);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aUV', new THREE.BufferAttribute(uv, 2));
    g.setAttribute('aNrm', new THREE.BufferAttribute(nrm, 3));
    g.setIndex(idx);
    return g;
  }

  const FU = {
    uTime: { value: 0 },
    uFlow: { value: 0 },
    uAmpK: { value: 1 },
    uVib: { value: 0 },
    uFade: { value: 1 },
  };

  const RB_V = `
    attribute vec2 aUV; attribute vec3 aNrm;
    uniform float uFlow, uPh, uAmp, uAmpK, uVib;
    varying vec2 vUV;
    void main(){
      vec3 p = position + aNrm * sin(aUV.x * 18.85 + uFlow * 1.5 + uPh) * uAmp * uAmpK
             * (1.0 + uVib * 0.8 * sin(aUV.x * 40.0 + uFlow * 9.0));
      vUV = aUV;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
    }`;

  const RB_F = `
    uniform vec3 uC1, uC2;
    uniform float uFlow, uPh, uA, uFade;
    varying vec2 vUV;
    void main(){
      float e = abs(vUV.y * 2.0 - 1.0);
      float edge = pow(e, 5.0) * 1.1 + 0.14;
      float str = 0.5 + 0.5 * sin(vUV.y * 70.0 + vUV.x * 30.0);
      float along = 0.25 + 0.75 * pow(0.5 + 0.5 * sin(vUV.x * 12.566 + uFlow * 0.6 + uPh), 2.0);
      vec3 col = mix(uC1, uC2, 0.5 + 0.5 * sin(vUV.x * 12.566 + uPh));
      gl_FragColor = vec4(col * edge * (0.55 + 0.45 * str) * along * uA * uFade * 2.4, 1.0);
    }`;

  const PAL = [
    ['#bff0ff', '#3fa8ff'],
    ['#e8fbff', '#6fd0ff'],
    ['#8fe2ff', '#2f86ff'],
    ['#d5f6ff', '#4fb6ff'],
    ['#a8ecff', '#5fc4ff'],
  ];

  const RIBBONS = opts.ribbons || 20;
  const SEG = opts.seg || 360;
  const ball = new THREE.Group();
  group.add(ball);

  for (let i = 0; i < RIBBONS; i++) {
    const pal = PAL[i % PAL.length];
    const g = ribbonGeo(
      (opts.w0 || 0.062) * (0.6 + rng() * 0.9),
      SEG,
      (opts.zAmp || 0.15) * (0.4 + rng() * 0.9),
      1 + Math.floor(rng() * 3),
      rng() * TAU,
      (rng() - 0.5) * 1.5,
      (rng() - 0.5) * 1.5
    );
    const m = new THREE.ShaderMaterial({
      vertexShader: RB_V,
      fragmentShader: RB_F,
      uniforms: Object.assign({}, FU, {
        uPh: { value: rng() * TAU },
        uAmp: { value: (opts.amp || 0.055) * (0.5 + rng() * 0.8) },
        uC1: { value: new THREE.Color(pal[0]) },
        uC2: { value: new THREE.Color(pal[1]) },
        uA: { value: (opts.alpha || 0.92) * (0.6 + rng() * 0.5) },
      }),
      transparent: true,
      depthWrite: false,
      depthTest: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    });
    const mesh = new THREE.Mesh(g, m);
    mesh.frustumCulled = false;
    mesh.renderOrder = 901;
    mesh.userData.ax = new THREE.Vector3(rng() - 0.5, rng() - 0.5, rng() - 0.5).normalize();
    mesh.userData.sp = (0.04 + rng() * 0.10) * (rng() < 0.5 ? -1 : 1);
    ball.add(mesh);
  }

  // 背景深空
  const bn = 700;
  const bpos = new Float32Array(bn * 3);
  const bcol = new Float32Array(bn * 3);
  for (let i = 0; i < bn; i++) {
    const rr = 7 + rng() * 9;
    const th = rng() * TAU;
    const pp = Math.acos(2 * rng() - 1);
    bpos[i * 3] = rr * Math.sin(pp) * Math.cos(th);
    bpos[i * 3 + 1] = rr * Math.sin(pp) * Math.sin(th);
    bpos[i * 3 + 2] = rr * Math.cos(pp);
    const b = 0.14 + rng() * 0.22;
    bcol[i * 3] = b * 0.55; bcol[i * 3 + 1] = b * 0.8; bcol[i * 3 + 2] = b;
  }
  const bgGeo = new THREE.BufferGeometry();
  bgGeo.setAttribute('position', new THREE.BufferAttribute(bpos, 3));
  bgGeo.setAttribute('color', new THREE.BufferAttribute(bcol, 3));
  scene.add(new THREE.Points(bgGeo, new THREE.PointsMaterial({
    size: 0.04, vertexColors: true, transparent: true, opacity: 0.45,
    depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true,
  })));

  // ---- 漂浮细粒：丝带之外还有一层缓缓漂的微粒，暗部才不会死 ----
  const DN = 1400;
  const dpos = new Float32Array(DN * 3);
  const dcol = new Float32Array(DN * 3);
  const dseed = new Float32Array(DN * 3);
  for (let i = 0; i < DN; i++) {
    const a = rng() * TAU;
    const r = 0.9 + rng() * 2.1;
    const y = (rng() - 0.5) * 2.0;
    dpos[i * 3] = Math.cos(a) * r;
    dpos[i * 3 + 1] = y;
    dpos[i * 3 + 2] = Math.sin(a) * r * 0.8;
    dseed[i * 3] = rng() * TAU;
    dseed[i * 3 + 1] = rng() * TAU;
    dseed[i * 3 + 2] = 0.2 + rng() * 0.8;
    const hot = rng() < 0.12;
    dcol[i * 3] = hot ? 0.85 : 0.12 + rng() * 0.25;
    dcol[i * 3 + 1] = hot ? 0.96 : 0.55 + rng() * 0.32;
    dcol[i * 3 + 2] = hot ? 1.0 : 0.85 + rng() * 0.15;
  }
  const dGeo = new THREE.BufferGeometry();
  dGeo.setAttribute('position', new THREE.BufferAttribute(dpos, 3));
  dGeo.setAttribute('color', new THREE.BufferAttribute(dcol, 3));
  const dust = new THREE.Points(dGeo, new THREE.PointsMaterial({
    size: 0.012, vertexColors: true, transparent: true, opacity: 0.55,
    depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true,
  }));
  dust.frustumCulled = false;
  group.add(dust);

  // ---- 交互 ----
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
    camera.position.z = Math.max(2.2, Math.min(7.6, camera.position.z + e.deltaY * 0.0013));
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
  let disperseT = -1;   // >=0 表示正在散开

  function tick(now) {
    const t = (now - t0) / 1000;

    if (!dragging) {
      rot.x += vx; rot.y += vy;
      vx *= 0.93; vy *= 0.93;
    }
    rot.x = Math.max(-1.35, Math.min(1.35, rot.x));
    group.rotation.x = rot.x;
    group.rotation.y = rot.y;

    FU.uFlow.value = t * 0.55;
    FU.uAmpK.value = 1 + energy * 0.55;
    FU.uVib.value = energy;

    ball.children.forEach(function (m) {
      const ax = m.userData.ax;
      if (!ax) return;
      m.rotateOnAxis(ax, m.userData.sp * 0.004);
    });

    // 细粒缓慢漂移
    const dp = dGeo.attributes.position.array;
    for (let i = 0; i < DN; i++) {
      const s0 = dseed[i * 3], s1 = dseed[i * 3 + 1], sp = dseed[i * 3 + 2];
      dp[i * 3] += Math.sin(t * 0.25 * sp + s0) * 0.0009;
      dp[i * 3 + 1] += Math.cos(t * 0.21 * sp + s1) * 0.0008;
      dp[i * 3 + 2] += Math.sin(t * 0.19 * sp + s0 * 1.3) * 0.0008;
    }
    dGeo.attributes.position.needsUpdate = true;
    dust.material.opacity = 0.42 + energy * 0.35;

    // 散开：整体放大 + 淡出，为 HUD 让位
    let ds = 0;
    if (disperseT >= 0) {
      const e = Math.min(1, (t - disperseT) / 1.6);
      ds = e;
      group.scale.setScalar(1 + e * 0.85);
      const fade = 1 - e * 0.92;
      ball.children.forEach(function (m) { if (m.material && m.material.uniforms) m.material.uniforms.uFade.value = fade; });
      dust.material.opacity = (0.42 + energy * 0.35) * fade;
      if (e >= 1) { group.visible = false; }
    } else {
      const breath = 1 + Math.sin(t * 0.8) * 0.012 + energy * 0.07;
      group.scale.setScalar(breath);
    }

    renderer.render(scene, camera);
    requestAnimationFrame(tick);
  }

  resize();
  requestAnimationFrame(tick);

  return {
    group: group,
    camera: camera,
    setEnergy: function (v) { energy = Math.max(0, Math.min(1, v || 0)); },
    disperse: function () { disperseT = (performance.now() - t0) / 1000; },
    resetDisperse: function () {
      disperseT = -1;
      group.visible = true;
      ball.children.forEach(function (m) {
        if (m.material && m.material.uniforms) m.material.uniforms.uFade.value = 1;
      });
      dust.material.opacity = 0.55;
    },
    getEnergy: function () { return energy; }
  };
};
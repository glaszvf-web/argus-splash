// 反应堆原型 v2：实体几何 + 光照，做出机械厚度。
window.ReactorScene = function (canvas) {
  const THREE = window.THREE;
  const renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setClearColor(0x03050a, 1);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 50);
  camera.position.set(0, 0, 3.6);

  scene.add(new THREE.AmbientLight(0x2a4a66, 1.4));
  const key = new THREE.PointLight(0x9fe8ff, 12, 12, 2);
  key.position.set(0.6, 0.8, 2.4);
  scene.add(key);
  const rim = new THREE.PointLight(0x2f6fd0, 5, 12, 2);
  rim.position.set(-1.2, -0.7, -1.6);
  scene.add(rim);

  const root = new THREE.Group();
  scene.add(root);

  const CY = 0x66e0ff, BL = 0x2f8fff, WH = 0xf2fdff;

  function metal(color, rough) {
    return new THREE.MeshStandardMaterial({
      color: color == null ? 0x27445e : color,
      metalness: 0.92,
      roughness: rough == null ? 0.38 : rough,
    });
  }

  function glowMat(color, intensity) {
    const c = new THREE.Color(color);
    c.multiplyScalar(intensity == null ? 1 : intensity);
    return new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 1 });
  }

  // 环管：有截面厚度
  function torus(r, tube, color, segs) {
    const g = new THREE.TorusGeometry(r, tube, 10, segs || 160);
    return new THREE.Mesh(g, metal(color));
  }

  // 分段亮块：有 z 厚度
  function blocks(count, r, w, h, d, color, z) {
    const geo = new THREE.BoxGeometry(w, h, d);
    const mat = glowMat(color);
    const inst = new THREE.InstancedMesh(geo, mat, count);
    const o = new THREE.Object3D();
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2;
      o.position.set(Math.cos(a) * r, Math.sin(a) * r, z || 0);
      o.rotation.z = a - Math.PI / 2;
      o.updateMatrix();
      inst.setMatrixAt(i, o.matrix);
    }
    return inst;
  }

  // 机械肋：从内到外的实体条
  function ribs(count, r0, r1, w, h, color) {
    const len = r1 - r0;
    const geo = new THREE.BoxGeometry(w, len, h);
    const mat = metal(color);
    const inst = new THREE.InstancedMesh(geo, mat, count);
    const o = new THREE.Object3D();
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2;
      const rm = (r0 + r1) / 2;
      o.position.set(Math.cos(a) * rm, Math.sin(a) * rm, 0);
      o.rotation.z = a - Math.PI / 2;
      o.updateMatrix();
      inst.setMatrixAt(i, o.matrix);
    }
    return inst;
  }

  function triPrism(size, depth, color, z) {
    const s = new THREE.Shape();
    s.moveTo(0, size);
    s.lineTo(size * 0.866, -size * 0.5);
    s.lineTo(-size * 0.866, -size * 0.5);
    s.closePath();
    const g = new THREE.ExtrudeGeometry(s, { depth: depth, bevelEnabled: false });
    const m = new THREE.Mesh(g, glowMat(color, 0.9));
    m.position.z = z == null ? -depth / 2 : z;
    return m;
  }

  const layers = {};

  // 外环：厚金属盘 + 外圈亮块 + 肋
  layers.outer = new THREE.Group();
  layers.outer.add(torus(0.985, 0.020, 0x1d3448));
  layers.outer.add(ribs(36, 0.90, 0.985, 0.026, 0.030, 0x22405a));
  layers.outer.add(blocks(36, 0.945, 0.030, 0.086, 0.026, CY, 0.012));
  layers.outer.add(blocks(18, 0.90, 0.020, 0.030, 0.020, BL, -0.020));
  root.add(layers.outer);

  // 中环
  layers.mid = new THREE.Group();
  layers.mid.add(torus(0.735, 0.016, 0x1d3448));
  layers.mid.add(ribs(6, 0.60, 0.735, 0.020, 0.024, 0x22405a));
  layers.mid.add(blocks(24, 0.695, 0.028, 0.062, 0.022, WH, 0.010));
  root.add(layers.mid);

  // 内环
  layers.inner = new THREE.Group();
  layers.inner.add(torus(0.475, 0.014, 0x1d3448));
  layers.inner.add(blocks(16, 0.44, 0.022, 0.050, 0.018, CY, 0.008));
  layers.inner.add(ribs(3, 0.26, 0.475, 0.014, 0.016, 0x2a4f6e));
  root.add(layers.inner);

  // 核心：三层三角，逐层更亮更靠前
  layers.core = new THREE.Group();
  layers.core.add(triPrism(0.30, 0.030, BL, -0.015));
  layers.core.add(triPrism(0.205, 0.024, CY, 0.012));
  layers.core.add(triPrism(0.108, 0.020, WH, 0.040));

  root.add(layers.core);

  const order = [
    { key: 'core', t0: 0.0 },
    { key: 'inner', t0: 0.9 },
    { key: 'mid', t0: 1.8 },
    { key: 'outer', t0: 2.7 },
  ];
  const start = performance.now();

  function ease(x) {
    x = Math.max(0, Math.min(1, x));
    return x * x * (3 - 2 * x);
  }

  function resize() {
    const w = canvas.clientWidth || window.innerWidth;
    const h = canvas.clientHeight || window.innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  window.addEventListener('resize', resize);

  function tick(now) {
    const t = (now - start) / 1000;

    for (let i = 0; i < order.length; i++) {
      const o = order[i];
      const g = layers[o.key];
      if (!g.userData.based) {
        g.traverse(function (n) {
          if (n.material && n.userData.base == null) {
            n.userData.base = {
              op: n.material.opacity,
              emi: n.material.emissiveIntensity == null ? 0 : n.material.emissiveIntensity,
            };
          }
        });
        g.userData.based = true;
      }
      const k = ease((t - o.t0) / 0.85);
      g.traverse(function (n) {
        if (!n.material || !n.userData.base) return;
        n.material.opacity = n.userData.base.op * k;
        n.material.transparent = true;
        if (n.material.emissiveIntensity != null) {
          n.material.emissiveIntensity = n.userData.base.emi * k;
        }
      });
    }

    const b = 1 + Math.sin(t * 1.7) * 0.005;
    root.scale.setScalar(b);
    layers.outer.rotation.z = t * 0.018;
    layers.mid.rotation.z = -t * 0.028;
    layers.inner.rotation.z = t * 0.045;

    renderer.render(scene, camera);
    requestAnimationFrame(tick);
  }

  resize();
  requestAnimationFrame(tick);
  return { root: root, layers: layers };
};
/* AEMEATH-ORIGIN · Aemeath 自产资产（AEMEATH 开屏插件 · 通用宿主版）· 2026-11-21 */
/* ============================================================================
 * render-nebula4.js — 贾维斯星云（真·多组交错轨迹）
 * ----------------------------------------------------------------------------
 * 为什么要有这个文件
 *   前三版都拿 assets/whale-contour.json 当形状源。那是**最后**才该出场的东西：
 *   提示词第 3 节末尾写的是「中央 DSH 粒子标识与实际工作台图标慢慢对位」，
 *   也就是说鲸鱼是进入工作台前那几秒的粒子标识，不是星云。
 *   提示词第 2 节对星云的原话是：
 *     细密冷青蓝 + 少量冷白粒子，多组交错轨迹持续运动，保留暗部空隙与前后层次
 *   所以星云 = 一组一组互相穿插的弯曲流束，跟任何具体轮廓无关。
 *   用轮廓去铺，屏幕上永远读成「那条鱼」。
 *
 * 结构
 *   - 流束束（strands）：N 组三维曲线，每组是一条被低频正弦扰动的环状轨迹，
 *     随机朝向 → 多组之间自然穿插，形成「交错」而不是同心环。
 *   - 每束沿曲线撒点，点的亮度沿弧长做锥形衰减（两端淡出）。
 *   - 暗部靠两件事留出来：束与束之间不填满 + 每条曲线自身疏密不均。
 *   - 前后层次靠 z 向真实厚度 + 透视，近处粒子更大更亮。
 *   - 缓慢「舒展」：整束沿参数 u 缓慢平移相位，看起来在流动而不是在转。
 *     ★ 不旋转。参考片里那团是呼吸式舒展，整团自转会被读成「转圈」。
 *
 * 对外接口
 *   Nebula4(canvas, opts) → {
 *     group, camera, scene, renderer,
 *     setEnergy(v),        // 0..1，语音响度驱动舒展幅度与亮度
 *     fadeIn(ms), disperse(), resetDisperse(),
 *     renderAt(p),         // 0..1 定格渲染，给无头取证用
 *     info(), dispose()
 *   }
 * ========================================================================== */
(function (global) {
  'use strict';

  var TAU = Math.PI * 2;

  // ---- 可调参数（都被 opts 覆盖）----
  var DEFAULTS = {
    strands: 64,        // 流束组数：少了不成交错，多了糊成一片
    perStrand: 7600,    // 每组撒多少点：细密感全靠这个
    radius: 1.40,       // 团的整体尺度：越大越散
    tube: 0.075,        // 束的粗细半径：太粗就把丝糊成噪点墙
    thickness: 0.62,    // z 向厚度：前后层次全靠它
    wobble: 0.46,       // 低频扰动幅度：让轨迹不是标准圆
    flow: 0.055,        // 沿 u 的流动速度（很小，是「舒展」不是「转」）
    camZ: 5.50,         // 拉远到团占屏约六成，跟参考片一致
    gain: 0.40,
    amp: 0.020,         // 语音驱动的额外舒展幅度
    size: 0.0072,
    fadeIn: 0.9,
    seed: 20261118
  };

  // ---- 确定性随机：同一 seed 每次构建结果一致，截图取证才有可比性 ----
  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // 低频扰动：三个不同频率的正弦叠加，造出不重复的蜿蜒。
  // 不用噪声库 —— 三次正弦已经够，而且可解析、没有依赖。
  function wob(p, ph) {
    return Math.sin(p * 2.7 + ph * 1.31) * 0.55
         + Math.sin(p * 5.3 - ph * 0.77) * 0.31
         + Math.sin(p * 11.1 + ph * 2.03) * 0.14;
  }

  function Nebula4(canvas, opts) {
    opts = opts || {};
    var o = {}, k;
    for (k in DEFAULTS) if (DEFAULTS.hasOwnProperty(k)) o[k] = DEFAULTS[k];
    for (k in opts) if (opts.hasOwnProperty(k) && opts[k] !== undefined) o[k] = opts[k];

    if (!global.THREE) throw new Error('Nebula4 需要 three.js');

    var rnd = mulberry32(o.seed | 0);
    var t0 = (global.performance && performance.now) ? performance.now() : Date.now();

    // ---------------------------------------------------------------- 渲染器
    var renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: false, alpha: true });
    renderer.setPixelRatio(Math.min(global.devicePixelRatio || 1, 2));
    renderer.setClearColor(0x000000, 0);

    var scene = new THREE.Scene();
    var camera = new THREE.PerspectiveCamera(45, 1, 0.1, 100);
    camera.position.set(0, 0, o.camZ);

    // 容器：拖动旋转只作用在它身上，相机本身不动（后续要推进镜头时更好控）
    var group = new THREE.Group();
    // 整体偏移：参考片里星云偏左下，右侧整条留给仪表
    if (o.offsetX) group.position.x = o.offsetX;
    if (o.offsetY) group.position.y = o.offsetY;
    scene.add(group);

    // ------------------------------------------------------------ 流束几何
    var NS = o.strands | 0;
    var NP = o.perStrand | 0;
    var total = NS * NP;

    var pos = new Float32Array(total * 3);
    var aSize = new Float32Array(total);
    var aBright = new Float32Array(total);
    var aSeed = new Float32Array(total);
    var aU = new Float32Array(total);       // 沿束参数，shader 里做流动
    var aDir = new Float32Array(total * 3); // 径向方向：呼吸时沿它推

    // 每束一个随机朝向（欧拉角），这是「交错」的来源。
    // 全部同向 = 同心环；全部随机 = 乱麻。折中：主轴仍大体朝屏幕，
    // 但各自有 0~40° 的偏转，穿插感出来、又不至于散到看不见中心。
    var q = new THREE.Quaternion();
    var eul = new THREE.Euler();
    var v3 = new THREE.Vector3();

    var p = 0;   // 写入游标（按标量走，pos 用 p*3）
    for (var s = 0; s < NS; s++) {
      // ---- 束的主轴：球面均匀分布的一条直线，粒子沿它来回布 ----
      // 这里用穿心直线而不是圆环。圆环的中心天然是空的，参数怎么调都填不上，
      // 屏幕上就是一圈发光的圈 + 中间一个黑洞；参考片里最密的地方恰恰在中间。
      var th = Math.acos(2 * rnd() - 1), ph2 = rnd() * TAU;
      var dx = Math.sin(th) * Math.cos(ph2);
      var dy = Math.sin(th) * Math.sin(ph2);
      var dz = Math.cos(th);

      // 垂直于主轴的两个正交方向：一个用来蜿蜒，一个用来横向偏移
      var u1x, u1y, u1z;
      if (Math.abs(dz) < 0.9) { u1x = -dy; u1y = dx; u1z = 0; }
      else { u1x = 0; u1y = -dz; u1z = dy; }
      var l1 = Math.hypot(u1x, u1y, u1z) || 1;
      u1x /= l1; u1y /= l1; u1z /= l1;
      var u2x = dy * u1z - dz * u1y;
      var u2y = dz * u1x - dx * u1z;
      var u2z = dx * u1y - dy * u1x;

      // 束长长短不一，前后层次才错落
      var len = o.radius * (0.45 + rnd() * 0.95);

      // 横向偏移：多数束贴着中心走（保证中间密），少数甩到外圈撑开体积。
      // 指数 2.3 让偏移量强烈偏向 0。
      // 下限 0.10：不加下限时每条束都精确穿过原点，加法混合下中心直接过曝成白团。
      var offA = o.radius * (0.10 + Math.pow(rnd(), 1.7) * 0.95);
      var offB = o.radius * Math.pow(rnd(), 2.6) * 0.55;

      // 该束自身的扰动相位
      var wPh = rnd() * TAU;

      // 该束的冷色倾向：大多数偏青蓝，少数几束偏冷白
      var whitish = rnd() < 0.14;
      var gainS = o.gain * (whitish ? 1.35 : (0.55 + rnd() * 0.75));

      for (var i = 0; i < NP; i++) {
        var u = i / NP;
        var axis = (u - 0.5) * 2;          // -1..1，沿主轴的参数

        // ---- 蜿蜒：两路低频正弦合成，走出来是不重复的三维曲线 ----
        var w1 = o.wobble * len * 0.34;
        var wa = wob(u * TAU, wPh) * w1;
        var wb = wob(u * TAU + 2.39, wPh + 1.77) * w1;

        var x = dx * axis * len + u1x * (wa + offA) + u2x * (wb + offB);
        var y = dy * axis * len + u1y * (wa + offA) + u2y * (wb + offB);
        var z = dz * axis * len + u1z * (wa + offA) + u2z * (wb + offB);

        // ---- 沿束法平面抖动，给束以「粗细」----
        // 半径按 sqrt 分布，点才不会挤在束轴心那一根线上
        var jr = o.tube * Math.sqrt(rnd());
        var ja = rnd() * TAU;
        // 抖动方向取与径向垂直的平面近似（直接用随机正交方向即可，看不出差别）
        var jx = Math.cos(ja) * jr;
        var jy = Math.sin(ja) * jr;
        var jz = (rnd() - 0.5) * jr * 1.6;

        x += jx; y += jy; z += jz;

        var idx = p;
        pos[idx * 3] = x;
        pos[idx * 3 + 1] = y;
        pos[idx * 3 + 2] = z;

        // ---- 亮度：锥形衰减收两端 + 疏密不均留暗部 ----
        // 两端淡出，否则曲线首尾接缝处会出现一条硬边
        var taper = Math.pow(Math.sin(Math.PI * u), 0.55);
        // 束内低频明暗：这是「保留暗部空隙」的主要手段之一
        var clump = 0.34 + 0.66 * Math.pow(
          0.5 + 0.5 * Math.sin(u * TAU * 3.1 + wPh * 1.7), 1.8);
        // 少量高亮点做层次
        var hot = rnd() < 0.045 ? (1.7 + rnd() * 1.2) : 1;

        aBright[idx] = gainS * taper * clump * hot * (0.55 + rnd() * 0.75);
        aSize[idx] = o.size * (0.55 + rnd() * 1.15) * (hot > 1 ? 1.5 : 1);
        aSeed[idx] = rnd();
        aU[idx] = u;

        // 径向方向（归一化），shader 呼吸时沿它推
        var rl = Math.hypot(x, y, z) || 1;
        aDir[idx * 3] = x / rl;
        aDir[idx * 3 + 1] = y / rl;
        aDir[idx * 3 + 2] = z / rl;

        p++;
      }
    }

    var geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aSize', new THREE.BufferAttribute(aSize, 1));
    geo.setAttribute('aBright', new THREE.BufferAttribute(aBright, 1));
    geo.setAttribute('aSeed', new THREE.BufferAttribute(aSeed, 1));
    geo.setAttribute('aU', new THREE.BufferAttribute(aU, 1));
    geo.setAttribute('aDir', new THREE.BufferAttribute(aDir, 3));
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), o.radius * 2.2);

    // ------------------------------------------------------------------ 着色
    var VERT = [
      'uniform float uTime, uEnergy, uDisperse, uProj, uAmp, uFade, uFlow;',
      'attribute float aSize, aBright, aSeed, aU;',
      'attribute vec3 aDir;',
      'varying float vA;',
      'varying float vSeed;',
      'void main() {',
      '  vec3 p = position;',
      // 沿 u 缓慢推移相位：整束像被轻轻拉扯，不是绕轴转
      '  float ph = aU * 6.2831853 + uTime * uFlow;',
      '  float breathe = sin(ph * 2.0 + aSeed * 6.28) * 0.5',
      '               + sin(ph * 5.0 - aSeed * 3.10) * 0.3;',
      // 舒展幅度：常驻一点 + 语音能量推上去，呼吸看得见但不炸
      '  float amp = uAmp * (1.0 + uEnergy * 2.2);',
      // 沿径向推：粒子向外鼓出去，形状跟着松一下
      '  p += aDir * breathe * amp;',
      // 散开（进入工作台时用）
      '  p += aDir * uDisperse * (2.6 + aSeed * 2.4);',
      '  vec4 mv = modelViewMatrix * vec4(p, 1.0);',
      '  gl_Position = projectionMatrix * mv;',
      // 透视尺寸 + 近大远小
      '  float dist = -mv.z;',
      '  gl_PointSize = aSize * uProj / max(0.15, dist);',
      '  gl_PointSize = clamp(gl_PointSize, 1.0, 8.0);',
      // 亮度：距离衰减 + 淡入 + 少量闪烁
      '  float tw = 0.86 + 0.14 * sin(uTime * 1.7 + aSeed * 12.0);',
      '  vA = aBright * tw * uFade * (1.0 - uDisperse * 0.75);',
      '  vA *= 3.2 / (1.0 + dist * dist * 0.055);',
      '  vSeed = aSeed;',
      '}'
    ].join('\n');

    var FRAG = [
      'precision mediump float;',
      'varying float vA;',
      'varying float vSeed;',
      'void main() {',
      '  vec2 d = gl_PointCoord - vec2(0.5);',
      '  float r = length(d) * 2.0;',
      '  if (r > 1.0) discard;',
      // 软圆点：中心实、边缘化开，不用贴图
      '  float a = smoothstep(1.0, 0.15, r);',
      '  a *= a;',
      // 冷青蓝 → 少量冷白：靠 seed 分流，同一个 shader 出两种色
      '  vec3 cool = vec3(0.16, 0.60, 1.00);',
      '  vec3 white = vec3(0.78, 0.93, 1.00);',
      '  vec3 col = mix(cool, white, step(0.86, vSeed));',
      '  gl_FragColor = vec4(col, vA * a);',
      '}'
    ].join('\n');

    var uniforms = {
      uTime: { value: 0 },
      uEnergy: { value: 0 },
      uDisperse: { value: 0 },
      uProj: { value: 800 },
      uAmp: { value: o.amp },
      uFade: { value: 0 },
      uFlow: { value: o.flow }
    };

    var mat = new THREE.ShaderMaterial({
      uniforms: uniforms,
      vertexShader: VERT,
      fragmentShader: FRAG,
      transparent: true,
      depthWrite: false,
      depthTest: false,
      blending: THREE.AdditiveBlending
    });

    var points = new THREE.Points(geo, mat);
    points.frustumCulled = false;
    group.add(points);

    // ---- 背景稀疏深空粒子（提示词要求「背景稀疏深空粒子」）----
    var bgCount = o.background | 0 || 1200;
    var bgPos = new Float32Array(bgCount * 3);
    var bgSize = new Float32Array(bgCount);
    var bgBright = new Float32Array(bgCount);
    for (var b = 0; b < bgCount; b++) {
      // 球壳内随机散布，比粒子主体远得多
      var br = 6 + rnd() * 12;
      var bt = Math.acos(2 * rnd() - 1);
      var bp = rnd() * TAU;
      bgPos[b * 3] = br * Math.sin(bt) * Math.cos(bp);
      bgPos[b * 3 + 1] = br * Math.sin(bt) * Math.sin(bp);
      bgPos[b * 3 + 2] = br * Math.cos(bt) * 0.9 - 4;
      bgSize[b] = 0.7 + rnd() * 1.5;
      bgBright[b] = 0.10 + rnd() * 0.22;
    }
    var bgGeo = new THREE.BufferGeometry();
    bgGeo.setAttribute('position', new THREE.BufferAttribute(bgPos, 3));
    bgGeo.setAttribute('aSize', new THREE.BufferAttribute(bgSize, 1));
    bgGeo.setAttribute('aBright', new THREE.BufferAttribute(bgBright, 1));
    var bgMat = new THREE.PointsMaterial({
      color: 0x9fd8ff, size: 0.055, sizeAttenuation: true,
      transparent: true, opacity: 0.55, depthWrite: false,
      blending: THREE.AdditiveBlending
    });
    var bgStars = new THREE.Points(bgGeo, bgMat);
    bgStars.frustumCulled = false;
    scene.add(bgStars);

    // ------------------------------------------------------------------ 尺寸
    var W = 1, H = 1;
    function resize() {
      var pr = Math.min(global.devicePixelRatio || 1, 2);
      W = canvas.clientWidth || canvas.width;
      H = canvas.clientHeight || canvas.height;
      renderer.setPixelRatio(pr);
      renderer.setSize(W, H, false);
      camera.aspect = W / Math.max(1, H);
      camera.updateProjectionMatrix();
      uniforms.uProj.value = (renderer.domElement.height) /
        (2 * Math.tan(camera.fov * Math.PI / 360));
      drawOnce();
    }

    // ------------------------------------------------------------ 交互：拖动
    var dragging = false, lastX = 0, lastY = 0;
    var vx = 0, vy = 0;         // 松手后的惯性角速度
    var autoSpin = o.autoSpin === undefined ? 0 : o.autoSpin;   // 默认不转

    function onDown(e) {
      dragging = true;
      var t = e.touches ? e.touches[0] : e;
      lastX = t.clientX; lastY = t.clientY;
      vx = vy = 0;
    }
    function onMove(e) {
      if (!dragging) return;
      var t = e.touches ? e.touches[0] : e;
      var dx = t.clientX - lastX, dy = t.clientY - lastY;
      lastX = t.clientX; lastY = t.clientY;
      group.rotation.y += dx * 0.0045;
      group.rotation.x += dy * 0.0045;
      vy = dx * 0.00035;
      vx = dy * 0.00035;
    }
    function onUp() { dragging = false; }

    canvas.addEventListener('pointerdown', onDown);
    global.addEventListener('pointermove', onMove);
    global.addEventListener('pointerup', onUp);
    canvas.addEventListener('touchstart', onDown, { passive: true });
    global.addEventListener('touchmove', onMove, { passive: true });
    global.addEventListener('touchend', onUp);

    // 滚轮缩放（提示词：可拖拽旋转、滚轮缩放）
    canvas.addEventListener('wheel', function (e) {
      e.preventDefault();
      var z = camera.position.z + (e.deltaY > 0 ? 0.18 : -0.18);
      camera.position.z = Math.max(2.4, Math.min(7.5, z));
    }, { passive: false });

    // ------------------------------------------------------------------ 主循环
    var t = 0, last = (global.performance && performance.now) ? performance.now() : Date.now();
    var raf = 0, disposed = false;
    var fade = 0, targetEnergy = 0, energy = 0;
    var disperseT = -1;

    function drawOnce() {
      renderer.render(scene, camera);
    }

    function tick(now) {
      if (disposed) return;
      if (document.hidden) { raf = 0; return; }
      raf = requestAnimationFrame(tick);

      var dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      t += dt;

      energy += (targetEnergy - energy) * Math.min(1, dt * 6);
      fade += (1 - fade) * Math.min(1, dt / Math.max(0.02, o.fadeIn));

      if (!dragging) {
        group.rotation.y += vy * (dt * 60);
        group.rotation.x += vx * (dt * 60);
        var damp = Math.pow(0.94, dt * 60);
        vy *= damp; vx *= damp;
        group.rotation.y += autoSpin * dt;
      }
      if (disperseT >= 0 && disperseT < 1) disperseT = Math.min(1, disperseT + dt * 0.85);

      uniforms.uTime.value = t;
      uniforms.uEnergy.value = energy;
      uniforms.uFade.value = fade;
      uniforms.uDisperse.value = disperseT < 0 ? 0 : disperseT;

      drawOnce();
    }

    resize();
    raf = requestAnimationFrame(tick);
    if (global.ResizeObserver) {
      try { new ResizeObserver(resize).observe(canvas); } catch (e) {}
    } else {
      global.addEventListener('resize', resize);
    }

    var buildMs = ((global.performance && performance.now) ? performance.now() : Date.now()) - t0;
    console.log('[Nebula4] 流束 ' + NS + ' 束 × ' + NP + ' 点 = ' + total +
      ' · 建模 ' + Math.round(buildMs) + 'ms');

    // -------------------------------------------------------------------- API
    return {
      group: group, camera: camera, scene: scene, renderer: renderer,
      setEnergy: function (v) { targetEnergy = Math.max(0, Math.min(1, v || 0)); },
      fadeIn: function (ms) {
        fade = 0;
        o.fadeIn = Math.max(0.05, (ms || 900) / 1000);
      },
      disperse: function () { disperseT = 0; },
      resetDisperse: function () { disperseT = -1; uniforms.uDisperse.value = 0; },
      // 定格渲染：p 是 0..1 的进度，用来在无头环境里精确取某一刻的画面
      renderAt: function (pr) {
        pr = Math.max(0, Math.min(1, pr || 0));
        uniforms.uTime.value = pr * 12;
        uniforms.uFade.value = Math.min(1, pr * 4);
        drawOnce();
      },
      info: function () {
        return { strands: NS, perStrand: NP, total: total, radius: o.radius,
                 thickness: o.thickness, buildMs: Math.round(buildMs) };
      },
      dispose: function () {
        disposed = true;
        if (raf) cancelAnimationFrame(raf);
        canvas.removeEventListener('pointerdown', onDown);
        global.removeEventListener('pointermove', onMove);
        global.removeEventListener('pointerup', onUp);
        geo.dispose(); mat.dispose(); bgGeo.dispose(); bgMat.dispose();
        renderer.dispose();
      }
    };
  }

  global.Nebula4 = Nebula4;
})(window);







/* AEMEATH-ORIGIN · Aemeath 自产资产（AEMEATH 开屏插件 · 通用宿主版）· 2026-11-21 */
/*!
 * render-ribbon3.js —— 丝带编织的鲸鱼星云
 *
 * 为什么要这个（2026-11-18，漂泊者点名）：
 *   拆三段原版参考动画放大看，参考片的鲸鱼**不是点云**，是一条条丝线沿体表
 *   编织、持续起伏流动。之前 render-nebula3.js 做成撒点，质感差一个维度。
 *
 * 为什么不用 render-ribbon2.js：
 *   那一版每条丝带各自随机四元数旋转，20 条叠起来是「一团乱线」—— 当时就是
 *   因为这个才换成点云的。参考片的丝线是**平行编织**的：沿厚度方向均匀分层、
 *   沿体表同向绕行，只有微小抖动，不各转各的。
 *
 * 为什么单独一个模块、不并进 nebula3：
 *   nebula3 是 Points 点云（加法混合的辉光点），这个是三角形带（有宽度的实体
 *   丝带）。两套几何、两套 shader，混在一起会让那个已经很紧的 uniforms 更难
 *   推理。分开还能各自动画：丝带先出、粒子后凝，正好对上「前半段丝带、后面
 *   才是鲸鱼粒子」的节奏。
 *
 * 用法：
 *   var rt = NebulaRibbon3(canvas, contour, { layers: 54, seg: 320 });
 *   rt.setForm(0..1);    // 0 = 散开自由起伏，1 = 收拢贴合成鲸鱼
 *   rt.setEnergy(0..1);  // 语音响度：起伏幅度与亮度
 *   rt.disperse();       // 进 HUD 前散场
 */

(function () {
  'use strict';

  var TAU = Math.PI * 2;

  function NebulaRibbon3(canvas, contour, opts) {
    opts = opts || {};
    var THREE = window.THREE;
    if (!THREE) throw new Error('NebulaRibbon3 需要先加载 vendor/three.min.js');
    if (!canvas) throw new Error('NebulaRibbon3 需要一个 canvas');

    // ---------- 渲染器 ----------
    var renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setClearColor(0x000000, 0);

    var scene = new THREE.Scene();
    var camera = new THREE.PerspectiveCamera(45, 1, 0.1, 200);
    camera.position.set(0, 0, opts.camZ || 3.5);

    var group = new THREE.Group();
    if (opts.offsetX !== undefined) group.position.x = opts.offsetX;
    if (opts.offsetY !== undefined) group.position.y = opts.offsetY;
    if (opts.rotX !== undefined) group.rotation.x = opts.rotX;
    if (opts.rotY !== undefined) group.rotation.y = opts.rotY;
    scene.add(group);

    // ---------- 轮廓归一化 ----------
    // 和 nebula3 同一套规则：按轮廓自身 bbox 归一化，换任何图标都自动适配。
    var loop = (contour && contour.loops && contour.loops[0] && contour.loops[0].points) || [];
    if (loop.length < 3) throw new Error('NebulaRibbon3 拿到的轮廓点不足 3 个');

    var minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    var i, j;
    for (i = 0; i < loop.length; i++) {
      if (loop[i][0] < minX) minX = loop[i][0];
      if (loop[i][0] > maxX) maxX = loop[i][0];
      if (loop[i][1] < minY) minY = loop[i][1];
      if (loop[i][1] > maxY) maxY = loop[i][1];
    }
    var cx0 = (minX + maxX) * 0.5, cy0 = (minY + maxY) * 0.5;
    var longSide = Math.max(maxX - minX, maxY - minY) || 1;
    var span = opts.size || 3.1;
    var k = span / longSide;
    var N = loop.length;
    var PX = new Float64Array(N), PY = new Float64Array(N);
    for (i = 0; i < N; i++) {
      PX[i] = (loop[i][0] - cx0) * k;
      PY[i] = -(loop[i][1] - cy0) * k;
    }

    // 绕序 → 内法线方向
    var area2 = 0;
    for (i = 0; i < N; i++) {
      j = (i + 1) % N;
      area2 += PX[i] * PY[j] - PX[j] * PY[i];
    }
    var ccw = area2 > 0;

    // ---------- 按弧长等距重采样 ----------
    // 原始点曲率大的地方密，直接取会让丝带在弯折处挤成一坨。
    var cum = new Float64Array(N + 1);
    for (i = 0; i < N; i++) {
      j = (i + 1) % N;
      cum[i + 1] = cum[i] + Math.hypot(PX[j] - PX[i], PY[j] - PY[i]);
    }
    var totalLen = cum[N] || 1;
    var M = opts.seg || 320;
    var EX = new Float64Array(M), EY = new Float64Array(M);
    var ENX = new Float64Array(M), ENY = new Float64Array(M);
    var ETX = new Float64Array(M), ETY = new Float64Array(M);
    var seg = 0;
    for (var m = 0; m < M; m++) {
      var want = (m / M) * totalLen;
      while (seg < N - 1 && cum[seg + 1] < want) seg++;
      var segStart = cum[seg], segLen = Math.max(1e-9, cum[seg + 1] - segStart);
      var f = Math.min(1, Math.max(0, (want - segStart) / segLen));
      var jj = (seg + 1) % N;
      EX[m] = PX[seg] + (PX[jj] - PX[seg]) * f;
      EY[m] = PY[seg] + (PY[jj] - PY[seg]) * f;
      var tx = PX[jj] - PX[seg], ty = PY[jj] - PY[seg];
      var tl = Math.hypot(tx, ty) || 1;
      ETX[m] = tx / tl; ETY[m] = ty / tl;
      // 逆时针时内部在切线左侧
      ENX[m] = ccw ? -ETY[m] : ETY[m];
      ENY[m] = ccw ? ETX[m] : -ETX[m];
    }

    // ---------- 固定种子 ----------
    var baseSeed = (opts.seed === undefined ? 20261118 : opts.seed) | 0;
    var seed = baseSeed;
    function rnd() {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    }

    // ---------- 着色器 ----------
    // 必须定义在创建材质之前：var 只提升声明、不提升赋值，若写在下面循环之后，
    // 循环里拿到的 RIB_V 是 undefined，ShaderMaterial 会直接编译失败。
    //
    // 顶点做两件事：① uForm 把丝带从「散开漂浮」拉回「贴合体表」；
    //              ② 沿路径的高频正弦让它们持续起伏，像被气流托着。
    var RIB_V = [
      'attribute vec2 aUV;',
      'uniform float uTime, uFlow, uForm, uEnergy, uPhase;',
      'varying vec2 vUV;',
      'void main(){',
      '  vec3 p = position;',
      '  float u = aUV.x;',
      // 自由态：把丝带往三轴方向推出去，形成散开漂浮的一团。
      // 幅度给得很克制（0.22/0.18/0.34）：之前用 1.15/0.95/1.35，即使 form 已经
      // 收到 0.9，剩下那一成偏移也够把整条丝带推出剪影外，看着像飘带不是鲸鱼。
      '  vec3 freeP = p + vec3(',
      '    sin(u * 12.0 + uTime * 0.7 + uPhase) * 0.22,',
      '    cos(u * 9.0 + uTime * 0.55 + uPhase * 1.3) * 0.18,',
      '    sin(u * 7.0 + uTime * 0.45 + uPhase * 0.7) * 0.34',
      '  );',
      // 高频波动：贴合状态下也要一直起伏，这是「丝带在呼吸」的来源
      '  float wob = sin(u * 46.0 + uFlow * 2.0 + uPhase) * 0.020',
      '            + sin(u * 23.0 - uFlow * 1.3 + uPhase * 2.0) * 0.012;',
      '  p.z += wob * (0.7 + uEnergy * 1.5);',
      '  vec3 mixed = mix(freeP, p, clamp(uForm, 0.0, 1.0));',
      '  mixed *= 1.0 + uEnergy * 0.045;',
      '  vUV = aUV;',
      '  gl_Position = projectionMatrix * modelViewMatrix * vec4(mixed, 1.0);',
      '}'
    ].join('\n');

    // 片元：边缘发光（两侧亮、中间淡，才是「带」而不是「片」），
    // 沿长度再叠一层流动的明暗，远看才有丝线的层次。
    var RIB_F = [
      'uniform vec3 uC1, uC2;',
      'uniform float uFlow, uPhase, uFade, uGain, uEnergy;',
      'varying vec2 vUV;',
      'void main(){',
      '  float e = abs(vUV.y * 2.0 - 1.0);',
      '  float edge = pow(e, 4.0) * 1.15 + 0.10;',
      '  float along = 0.30 + 0.70 * pow(0.5 + 0.5 * sin(vUV.x * 18.85 + uFlow * 0.9 + uPhase), 1.8);',
      '  float stri = 0.55 + 0.45 * sin(vUV.y * 60.0 + vUV.x * 24.0 + uFlow * 0.4);',
      '  vec3 col = mix(uC1, uC2, 0.5 + 0.5 * sin(vUV.x * 6.283 + uPhase * 1.7));',
      '  float a = edge * along * stri * uGain * uFade;',
      '  gl_FragColor = vec4(col * a * (1.0 + uEnergy * 0.55), a * 0.92);',
      '}'
    ].join('\n');

    // ---------- 丝带几何 ----------
    // 一条丝带 = 沿体表绕一圈的三角形带，带宽在行进中起伏。
    // 关键在「层」：所有丝带沿 z（厚度方向）均匀分层、绕行方向一致，
    // 只有极小的相位/横向抖动 —— 这才是编织，不是各转各的。
    // ---------- 内法线朝内自检 ----------
    // 轮廓可能来自不同工具，绕序不一定和假定的相反。方向反了的话「内缩」会变成
    // 「外扩」—— 丝带整个飞到剪影外面，画出来是一条飘带而不是鲸鱼。
    // nebula3 里有这段，ribbon3 第一版漏抄了，白查一轮。抽查 12 个点用射线判定。
    function inPoly(x, y) {
      var hit = false;
      for (var q = 0; q < N; q++) {
        var q2 = (q + 1) % N;
        var ax = PX[q], ay = PY[q], bx2 = PX[q2], by2 = PY[q2];
        if (((ay > y) !== (by2 > y)) && (x < (bx2 - ax) * (y - ay) / (by2 - ay) + ax)) hit = !hit;
      }
      return hit;
    }
    var probe = span * 0.012, hitIn = 0;
    for (var s2 = 0; s2 < 12; s2++) {
      var pi = Math.floor(s2 * M / 12);
      if (inPoly(EX[pi] + ENX[pi] * probe, EY[pi] + ENY[pi] * probe)) hitIn++;
    }
    if (hitIn < 6) {
      for (i = 0; i < M; i++) { ENX[i] = -ENX[i]; ENY[i] = -ENY[i]; }
    }

    // 中心点：多层内缩要绕它收，否则会往一个方向偏。
    var cxAvg = 0, cyAvg = 0;
    for (i = 0; i < M; i++) { cxAvg += EX[i]; cyAvg += EY[i]; }
    cxAvg /= M; cyAvg /= M;

    // 密度（2026-11-18 按漂泊者截的 v1 0:09 帧重定）：参考片的星云是**成百上千条
    // 极细纤维**编成的暗色实体，不是几十条宽带。46 层出来像一束。
    var LAYERS = opts.layers || 380;
    var THICK = span * (opts.thickness || 0.10);
    var W0 = span * (opts.width || 0.0105);

    var FAN = new THREE.Group();
    group.add(FAN);

    var materials = [];
    var PAL = [
      ['#8fd8ff', '#2a6fd0'],
      ['#c8f2ff', '#3d8cf0'],
      ['#a5e4ff', '#2f7fe0'],
      ['#e0faff', '#4fa2f5']
    ];

    for (var L = 0; L < LAYERS; L++) {
      // 层位置：-0.5 .. 0.5 之间，中间层靠近观者、边缘层靠后
      var zLayer = (L / (LAYERS - 1) - 0.5) * THICK;
      // 每层绕行时的 z 起伏相位（让整束看起来在流动）
      var phase = rnd() * TAU;
      // 内缩比例：0 = 贴轮廓，1 = 收到最里。多层沿法线往内铺，整个体表才被丝线
      // 盖满 —— 所有层都沿同一条轮廓走的话，投影出来只有一条外轮廓线，不是鲸鱼。
      var insetK = LAYERS > 1 ? L / (LAYERS - 1) : 0;
      // 横向抖动（每层略有不同，避免完全同心的机械感）
      var jitter = (rnd() - 0.5) * span * 0.010;
      // 带宽系数
      var wK = 0.55 + rnd() * 0.9;
      // 亮度：中间层亮、边缘层暗，才有「一束光」的体积
      var centerK = 1 - Math.abs(L / (LAYERS - 1) - 0.5) * 2;

      // 每根纤维：从轮廓上一点出发、朝内（法线掺一点切向）延伸的一根短丝。
      // 参考片那团是「从体表往里长的纤维丛」，不是沿轮廓绕的一圈圈环。
      // 绕圈的做法无论怎么调，投影出来都是漩涡。
      // 每层一段**长弧**（沿体表走），层与层之间靠内缩拉开距离。
      // 试过「从体表向内射的短纤维」，出来是放射状毛球 —— 参考片的纤维是沿体表
      // 平行铺开的（像肌肉纤维），不是从里往外长。
      // 前 140 条做**描边**：几乎贴边、更亮更细，负责把鲸鱼剪影勾清楚。
      // 380 条随机深度纤维能把身体填满，但边界会糊；参考片的剪影非常清楚，
      // 靠的就是一圈贴轮廓的更亮纤维。
      // 默认 0：这层描边是后加的，跑起来是围着剪影散开的亮细线，
      // 参考片里根本没有这种东西 —— 默认关掉，要开由调用方显式传条数。
      var isOutline = L < (opts.outline || 0);
      var arcStart = rnd();
      var arcLen = isOutline ? (0.20 + rnd() * 0.45) : (0.10 + rnd() * 0.18);
      var AS = Math.max(10, Math.round(M * arcLen * 0.5));
      // 描边贴边（0~3%），主体随机分布在全深度内（0~70%）。
      // 按层均匀内缩会叠成一圈圈同心环（投影出来就是漩涡），只有随机散开
      // 才像纤维丛。幂次 0.85 让偏外层的稍多、更贴合体表。
      var pull = isOutline
        ? (rnd() * 0.03) * span
        : Math.pow(rnd(), 0.85) * span * 0.70;

      var pos = new Float32Array((AS + 1) * 2 * 3);
      var uv = new Float32Array((AS + 1) * 2 * 2);
      var idx = [];
      var P = [];
      for (i = 0; i <= AS; i++) {
        var t = i / AS;
        var mi = Math.floor(((arcStart + t * arcLen) % 1) * M) % M;
        // 沿体表的低频起伏：让整束纤维像被气流托着
        var wave = Math.sin(t * TAU * 2.2 + phase) * span * 0.018;
        var px = EX[mi] + ENX[mi] * (pull + wave);
        var py = EY[mi] + ENY[mi] * (pull + wave);
        // 内缩在凹处（嘴缝、鳍根）会穿出剪影：出界就截断，纤维才留在鲸鱼里
        if (t > 0.03 && !inPoly(px, py)) {
          var lastP = P[P.length - 1];
          while (P.length <= AS) P.push(lastP.clone());
          break;
        }
        var pz = zLayer + Math.sin(t * TAU * 1.7 + phase) * THICK * 0.5;
        P.push(new THREE.Vector3(px, py, pz));
      }
      var Tv = new THREE.Vector3(), Bv = new THREE.Vector3();
      for (i = 0; i <= AS; i++) {
        // 弧的两端不环绕：端点用单边差分，避免切线绕回起点把带子扭过去
        var pa = P[Math.max(0, i - 1)], pb = P[Math.min(AS, i + 1)], pc = P[i];
        Tv.subVectors(pb, pa).normalize();
        // 带宽方向的基：z 轴与切线叉乘，丝带面朝相机
        Bv.set(0, 0, 1).cross(Tv).normalize();
        if (!isFinite(Bv.x) || Bv.lengthSq() < 1e-6) Bv.set(0, 1, 0);
        var u = i / AS;
        var w = W0 * wK * (0.30 + 0.70 * Math.pow(0.5 + 0.5 * Math.sin(u * TAU * 2.0 + phase), 1.3));
        for (var s = 0; s < 2; s++) {
          var sg = s ? 0.5 : -0.5;
          var o = i * 2 + s;
          pos[o * 3] = pc.x + Bv.x * w * sg;
          pos[o * 3 + 1] = pc.y + Bv.y * w * sg;
          pos[o * 3 + 2] = pc.z + Bv.z * w * sg;
          uv[o * 2] = u;
          uv[o * 2 + 1] = s;
        }
        if (i < AS) {
          var oo = i * 2;
          idx.push(oo, oo + 1, oo + 2, oo + 1, oo + 3, oo + 2);
        }
      }

      var geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      geo.setAttribute('aUV', new THREE.BufferAttribute(uv, 2));
      geo.setIndex(idx);

      var pal = PAL[L % PAL.length];
      var mat = new THREE.ShaderMaterial({
        vertexShader: RIB_V,
        fragmentShader: RIB_F,
        uniforms: {
          uTime: { value: 0 },
          uFlow: { value: 0 },
          uForm: { value: 1 },
          uEnergy: { value: 0 },
          uFade: { value: 0 },
          uPhase: { value: phase },
          uC1: { value: new THREE.Color(pal[0]) },
          uC2: { value: new THREE.Color(pal[1]) },
          uGain: { value: (opts.gain === undefined ? 1.0 : opts.gain) * (0.45 + 0.75 * centerK) * (isOutline ? 2.4 : 1.0) }
        },
        transparent: true,
        depthWrite: false,
        depthTest: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending
      });
      materials.push(mat);

      var mesh = new THREE.Mesh(geo, mat);
      mesh.frustumCulled = false;
      mesh.renderOrder = 900;
      FAN.add(mesh);
    }


    // ---------- 背景深空 ----------
    var bn = opts.background || 900;
    var bpos = new Float32Array(bn * 3);
    for (i = 0; i < bn; i++) {
      var rr = 6 + rnd() * 9;
      var th = rnd() * TAU;
      var ph = Math.acos(2 * rnd() - 1);
      bpos[i * 3] = rr * Math.sin(ph) * Math.cos(th);
      bpos[i * 3 + 1] = rr * Math.sin(ph) * Math.sin(th);
      bpos[i * 3 + 2] = rr * Math.cos(ph);
    }
    var bgGeo = new THREE.BufferGeometry();
    bgGeo.setAttribute('position', new THREE.BufferAttribute(bpos, 3));
    var stars = new THREE.Points(bgGeo, new THREE.PointsMaterial({
      size: 0.035, color: 0x9fd8ff, transparent: true, opacity: 0.38,
      depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true
    }));
    scene.add(stars);

    // ---------- 边缘微星 ----------
    // 漂泊者截的 v1 0:09 帧里，鲸鱼剪影上有一层「几千颗微弱星点」，
    // 这正是「暗色纤维体」不显得死板的关键 —— 纤维给结构，微星给呼吸。
    var SPK = opts.sparks || 5200;
    var spos = new Float32Array(SPK * 3);
    var ssz = new Float32Array(SPK);
    for (i = 0; i < SPK; i++) {
      var mi3 = (rnd() * M) | 0;
      // 内缩 0~11%：贴着剪影一层，太深就散进体内、失去勾勒作用
      var ins3 = rnd() * span * 0.11;
      spos[i * 3] = EX[mi3] + ENX[mi3] * ins3;
      spos[i * 3 + 1] = EY[mi3] + ENY[mi3] * ins3;
      spos[i * 3 + 2] = (rnd() - 0.5) * THICK * 1.6;
      ssz[i] = 0.0018 + rnd() * 0.0072;
    }
    var spkGeo = new THREE.BufferGeometry();
    spkGeo.setAttribute('position', new THREE.BufferAttribute(spos, 3));
    spkGeo.setAttribute('aSize', new THREE.BufferAttribute(ssz, 1));
    var spkMat = new THREE.ShaderMaterial({
      vertexShader: [
        'attribute float aSize;',
        'uniform float uFade, uEnergy;',
        'void main(){',
        '  vec4 mv = modelViewMatrix * vec4(position, 1.0);',
        '  gl_PointSize = aSize * 1100.0 / max(0.3, -mv.z) * (1.0 + uEnergy * 0.4);',
        '  gl_Position = projectionMatrix * mv;',
        '}'
      ].join('\n'),
      fragmentShader: [
        'uniform float uFade;',
        'void main(){',
        '  vec2 c = gl_PointCoord - 0.5;',
        '  float d = length(c);',
        // 软圆点：边缘用 smoothstep 收，才是星点不是方块
        '  float a = smoothstep(0.5, 0.06, d);',
        '  gl_FragColor = vec4(vec3(0.72, 0.90, 1.0), a * 0.80 * uFade);',
        '}'
      ].join('\n'),
      uniforms: { uFade: { value: 0 }, uEnergy: { value: 0 } },
      transparent: true,
      depthWrite: false,
      depthTest: false,
      blending: THREE.AdditiveBlending
    });
    var sparks = new THREE.Points(spkGeo, spkMat);
    sparks.frustumCulled = false;
    FAN.add(sparks);

    // ---------- 状态 ----------
    var t = 0, last = performance.now();
    var targetForm = 1, form = 1;
    var targetEnergy = 0, energy = 0;
    var fade = 0, targetFade = 0;
    var disperseT = -1;
    var disposed = false;
    var raf = 0;

    function resize() {
      var w = canvas.clientWidth || window.innerWidth || 1;
      var h = canvas.clientHeight || window.innerHeight || 1;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    }
    resize();
    window.addEventListener('resize', resize);

    function tick(now) {
      if (disposed) return;
      if (document.hidden) { raf = 0; return; }
      raf = requestAnimationFrame(tick);

      var dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      t += dt;

      // 阻尼跟随：直接吸目标值会一顿一顿
      form += (targetForm - form) * Math.min(1, dt * 1.6);
      energy += (targetEnergy - energy) * Math.min(1, dt * 8);
      fade += (targetFade - fade) * Math.min(1, dt * 2.2);

      for (var q = 0; q < materials.length; q++) {
        var u = materials[q].uniforms;
        u.uTime.value = t;
        u.uFlow.value = t * 0.5;
        u.uForm.value = form;
        u.uEnergy.value = energy;
        u.uFade.value = fade * (disperseT < 0 ? 1 : Math.max(0, 1 - disperseT * 1.1));
      }
      // 微星跟纤维同一套淡入 / 散场节奏，否则纤维退了星星还挂着
      spkMat.uniforms.uFade.value = fade * (disperseT < 0 ? 1 : Math.max(0, 1 - disperseT * 1.1));
      spkMat.uniforms.uEnergy.value = energy;

      if (disperseT >= 0 && disperseT < 1) disperseT = Math.min(1, disperseT + dt * 0.8);
      group.scale.setScalar(1 + (disperseT > 0 ? disperseT * 0.85 : 0) + Math.sin(t * 0.8) * 0.008);

      renderer.render(scene, camera);
    }
    last = performance.now();
    raf = requestAnimationFrame(tick);

    return {
      setForm: function (v) { targetForm = Math.max(0, Math.min(1, v || 0)); },
      setEnergy: function (v) { targetEnergy = Math.max(0, Math.min(1, v || 0)); },
      fadeIn: function (ms) { targetFade = 1; },
      disperse: function () { if (disperseT < 0) disperseT = 0; },
      resetDisperse: function () { disperseT = -1; },
      info: function () {
        return { layers: LAYERS, seg: M, span: span, thickness: THICK, form: form };
      },
      // 调试用：量某层几何的 bbox。形状不对时先看顶点到底落在哪儿，
      // 别对着截图猜（这轮已经因为猜浪费过时间）。
      dump: function (idx) {
        var g = FAN.children[idx || 0];
        if (!g) return null;
        var arr = g.geometry.attributes.position.array;
        var x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity, z0 = Infinity, z1 = -Infinity;
        for (var q = 0; q < arr.length; q += 3) {
          if (arr[q] < x0) x0 = arr[q]; if (arr[q] > x1) x1 = arr[q];
          if (arr[q + 1] < y0) y0 = arr[q + 1]; if (arr[q + 1] > y1) y1 = arr[q + 1];
          if (arr[q + 2] < z0) z0 = arr[q + 2]; if (arr[q + 2] > z1) z1 = arr[q + 2];
        }
        return {
          verts: arr.length / 3,
          x: [Math.round(x0 * 1000) / 1000, Math.round(x1 * 1000) / 1000],
          y: [Math.round(y0 * 1000) / 1000, Math.round(y1 * 1000) / 1000],
          z: [Math.round(z0 * 1000) / 1000, Math.round(z1 * 1000) / 1000],
          // 稀疏采样点：拿去画出来就能一眼看出路径对不对，不用对着截图猜
          pts: (function () {
            var out = [];
            for (var q = 0; q < arr.length; q += 3 * Math.max(1, Math.floor(M / 24))) {
              out.push([Math.round(arr[q] * 100) / 100, Math.round(arr[q + 1] * 100) / 100]);
            }
            return out;
          })()
        };
      },
      dispose: function () {
        disposed = true;
        if (raf) cancelAnimationFrame(raf);
        window.removeEventListener('resize', resize);
        renderer.dispose();
      }
    };
  }

  window.NebulaRibbon3 = NebulaRibbon3;
})();

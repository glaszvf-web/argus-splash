/* ============================================================================
 * render-nebula5.js — 贾维斯星云（光带版）
 * ----------------------------------------------------------------------------
 * 为什么有这一版
 *   前四版都是「粒子撒点」：撒多少都只是一片噪点，做不出光带那种丝缎质感。
 *   真正对路的是本机核心中枢（核心中枢 = E:\<workspace>\core）里那团 ——
 *   它是把随机朝向的环拉成**有宽度的双面光带**，宽/亮沿曲线起伏，
 *   shader 按 UV 的边缘距离衰减出「光的软边」，再加法混合叠几十条，
 *   最后过一遍 UnrealBloom 出辉光。屏幕上才是「一束束光绕成的球」。
 *   本文件就是把那套做法搬过来，配色按提示词换成冷青蓝 + 少量冷白。
 *
 * 提示词对应（第 2 节）
 *   - 细密冷青蓝 + 少量冷白粒子   → 七条蓝弧打底（BLUE_PAIRS），粒子全蓝，
 *                                   冷白只给弧上约 14% 的高光点
 *   - 多组交错轨迹持续运动         → 每条带子随机四元数朝向 + 各自相位流动
 *   - 保留暗部空隙与前后层次       → 带子之间不填满，depthTest 关 + 加法混合
 *   - 可拖动旋转、滚轮缩放         → 见交互段
 *   - 语音响度驱动舒展与亮度       → setEnergy()
 *
 * 依赖：three r160 module + addons/postprocessing（见 nebula5-test.html 的 importmap）
 * ========================================================================== */

import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

const TAU = Math.PI * 2;

/* 确定性随机：截图取证要能复现同一团 */
function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* 2026-11-19 02:10 改：分组配色。
   上一版 8 对调色板里 4 对带金，而调色板是按条取模的 —— 九条弧里有四条是金，
   加法混合一叠，正中间就缠成一团金色的结，把蓝色主体全压住了。
   现在拆成两组：蓝色组当结构（七条），金色组只给 goldArcs 指定的两条。
   金给两条，才叫「显眼」；给四条，就变成「暖色星云」。
   其中一条是跨色对（金→蓝），一条弧里自己弯出冷暖过渡，是参考片里那种对撞。 */
// v6：整组压暗、往青里偏。上一版最亮的头是 #b9e2ff / #c2e8ff，已经贴近白，
// 再走 AdditiveBlending 叠一次就白掉了 —— 屏幕上那道「白色虚线描边」就是这么来的。
// 现在的头色都留在中蓝区间，加法混合之后才呈现「蓝」，高光交给星点和金弧。
const BLUE_PAIRS = [
  ['#6fb4e8', '#1d5182'],   // 冰蓝 → 深蓝（主结构）
  ['#5a9fdc', '#1a4776'],   // 蓝 → 更深蓝
  ['#78bff0', '#20558a'],   // 略亮蓝 → 深蓝
  ['#64a8e2', '#194571'],   // 中间蓝
  ['#5c9cd6', '#163e68']    // 蓝 → 深蓝
];
const GOLD_PAIRS = [
  ['#fff0d0', '#ffd59a'],   // 近白香槟 → 暖金（亮到能「显眼」，但不发棕）
  ['#ffe4b8', '#9fc8ff']    // 香槟金 → 蓝（一条弧里的冷暖对撞）
];
const GOLD = new THREE.Color('#ffd9a0');
const BLUE = new THREE.Color('#7cbaff');
const COLDWHITE = new THREE.Color('#dff2ff');

/* ------------------------------------------------------------------ 着色器 */
// 顶点：沿径向（aNrm）做正弦位移 —— 这就是「舒展/呼吸」，不是整团旋转
const RB_V = `
attribute vec2 aUV;
attribute vec3 aNrm;
uniform float uFlow, uPh, uAmp, uAmpK, uVib;
varying vec2 vUV;
void main() {
  // ── 2026-11-20 v8：照核心中枢 core.js 的纤维写法重做语音项。
  // 人家的原话是 "voice: fine fast tremor across the sheet; the shape never changes"，
  // 位移量级 0.012，乘的是法线，而且用独立的一项加进去。
  // 我们前两版都在拿 uVib 去「乘振幅系数」—— 等于语音一响就把整条带子的宽度放大，
  // 相邻顶点被硬拉开，屏幕上就是绸带断成几截。乘法项这次彻底删掉。
  vec3 p = position + aNrm * sin(aUV.x * 18.85 + uFlow * 1.5 + uPh) * uAmp * uAmpK;
  // 语音只加这一项：法线方向的高频细颤，形状不动，所以永远不会撕开
  p += aNrm * uVib * 0.008 * sin(uFlow * 58.0 + aUV.x * 26.0 + uPh);
  vUV = aUV;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}`;

// 片元：边缘衰减造软边、细条纹造丝感、沿长度明暗造暗部空隙
const RB_F = `
uniform vec3 uC1, uC2;
uniform float uFlow, uPh, uA, uFade;
varying vec2 vUV;
void main() {
  float e = abs(vUV.y * 2.0 - 1.0);
  // 中心亮、上下缘化开成光。原来写成 pow(e, 5)，那是「边缘亮、中心暗」——
  // 于是每条带子看起来像两条平行边线夹着一根暗芯，那种「绸带感 / 双线感」
  // 从第一版起就一直在，调宽度和 alpha 都调不掉。反过来写才是「光」。
  float edge = pow(1.0 - e, 2.4) * 0.90 + 0.10;
  // v6：频率 70 → 24。70 在 1080p 下每像素采样不到一次，直接拍成断续虚线，
  // 那种「白色虚线勾边」的机械感一半来自这里。振幅也收窄，让条纹是质地而不是图案。
  float str = 0.66 + 0.34 * sin(vUV.y * 24.0 + vUV.x * 11.0);
  // 沿长度的明暗：参考片的弧是「一段明一段暗」，谷底接近黑。上一版 2 个周期、
  // 谷底 0.25，整条弧看着一直亮着 —— 弧不断，就没有「云」的呼吸感。
  // v6：谷底从 0.10 压到 0.04，弧段之间真的落到接近黑。
  // 参考片那团的暗部占比在七成以上，弧是「浮在黑暗里」，不是「一直亮着的带子」。
  float along = 0.04 + 0.96 * pow(0.5 + 0.5 * sin(vUV.x * 18.85 + uFlow * 0.7 + uPh), 2.6);
  vec3 col = mix(uC1, uC2, 0.5 + 0.5 * sin(vUV.x * 6.2832 * 2.0 + uPh));
  gl_FragColor = vec4(col * edge * (0.55 + 0.45 * str) * along * uA * uFade, 1.0);
}`;

/* ------------------------------------------------- 弧带几何：大弧 → 三角带 */
/* 一条弧 = 垂直于「近共同极轴」的一个倾斜圆。
   上一版给每条带子一个随机四元数（三个欧拉角各随机一次），十二条各自乱转，
   投影到屏幕上必然是「一团缠在一起的丝」—— 屏幕上那个金色的结就是这么来的。
   参考片里那几道是**大致平行的大弧**：绕同一根轴走，只是半径、相位、起伏不同。
   现在给每条一个「共同轴 + 小扰动」，弧与弧之间就平行了；
   半径再叠一次三次谐波，弧本身就不是死正圆，宽窄有变化。

   def 里带着这条弧的全部参数（axis/phase/R/w0/lobe/k1）—— 粒子那一层要拿同一份
   参数去贴弧撒点，所以参数必须先算好再传进来，不能藏在几何函数内部。 */
function arcGeo(def, seg) {
  const { axis, phase, R, w0, lobe, k1 } = def;

  // 轴上的正交基：挑一个和轴不平行的参考向量来叉
  const up = Math.abs(axis.y) > 0.94 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
  const U = new THREE.Vector3().crossVectors(axis, up).normalize();
  const V = new THREE.Vector3().crossVectors(axis, U).normalize();
  def.U = U; def.V = V;              // 粒子层复用

  const P = [];
  for (let i = 0; i <= seg; i++) {
    const u0 = i / seg;
    const th = u0 * TAU + phase;
    const rr = R * (1 + lobe * Math.sin(3 * th + phase * 1.7));
    P.push(new THREE.Vector3()
      .addScaledVector(U, Math.cos(th) * rr)
      .addScaledVector(V, Math.sin(th) * rr)
      // 沿轴方向也游走一点：弧不是压在一个平面上的平面圆
      .addScaledVector(axis, R * 0.17 * Math.sin(k1 * th + phase)));
  }

  const pos = new Float32Array((seg + 1) * 6);
  const uv = new Float32Array((seg + 1) * 4);
  const nrm = new Float32Array((seg + 1) * 6);
  const idx = [];
  const T = new THREE.Vector3(), N = new THREE.Vector3(), B = new THREE.Vector3();

  for (let i = 0; i <= seg; i++) {
    const a = P[(i + seg - 1) % seg], b = P[(i + 1) % seg], p = P[i];
    T.subVectors(b, a).normalize();
    N.copy(p).normalize();
    B.crossVectors(T, N).normalize();

    const u = i / seg;
    const w = w0 * (0.25 + 0.75 * Math.pow(0.5 + 0.5 * Math.sin(u * TAU * 2 + phase), 1.5));

    for (let s = 0; s < 2; s++) {
      const sg = s ? 0.5 : -0.5, o = i * 2 + s;
      pos[o * 3] = p.x + B.x * w * sg;
      pos[o * 3 + 1] = p.y + B.y * w * sg;
      pos[o * 3 + 2] = p.z + B.z * w * sg;
      uv[o * 2] = u;
      uv[o * 2 + 1] = s;
      nrm[o * 3] = N.x;
      nrm[o * 3 + 1] = N.y;
      nrm[o * 3 + 2] = N.z;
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

/* 弧上一点（u ∈ 0..1）。粒子撒点与几何共用同一套公式，
   粒子才会真的「贴着弧」，而不是各自按球壳乱撒。 */
function pointOnArc(def, u, out) {
  const th = u * TAU + def.phase;
  const rr = def.R * (1 + def.lobe * Math.sin(3 * th + def.phase * 1.7));
  out.set(0, 0, 0)
    .addScaledVector(def.U, Math.cos(th) * rr)
    .addScaledVector(def.V, Math.sin(th) * rr)
    .addScaledVector(def.axis, def.R * 0.17 * Math.sin(def.k1 * th + def.phase));
  return out;
}

/* 圆形柔光贴图：中心实、边缘化开，给中心辉光和星点用 */
function glowTexture() {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 128;
  const x = cv.getContext('2d');
  const g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.25, 'rgba(255,255,255,.45)');
  g.addColorStop(0.6, 'rgba(255,255,255,.10)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g;
  x.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(cv);
}

export function Nebula5(canvas, opts = {}) {
  const o = Object.assign({
    ribbons: 5,          // 弧带条数：参考片只数得出三到四道主弧，多了就是「铁丝球」
    radius: 2.55,        // 球半径（世界单位）
    width: 1.02,         // 带子基础宽度：条数少了，单条要宽一点才撑得住体量
    seg: 240,            // 每条带子的分段数
    amp: 0.115,          // 呼吸振幅：弧带要能明显起伏
    alpha: 0.32,         // v6/v7：0.24 时弧带本体太透，被贴弧星尘压成一条点线
    arcLobe: 0.14,       // 弧半径的三次谐波幅度：让弧不是死正圆
    goldArcs: [1, 3],    // 哪几条走金色，五条里给两条，别的蓝色衬着它才显眼
    bloomStrength: 0.44, // 辉光再收一档：整屏最亮的东西该是弧上的高光点
    bloomRadius: 0.60,
    bloomThreshold: 0.48,// 阈值抬高：只让最亮的弧与星点过阈值，暗部才留得住
    camZ: 11.2,          // 拉远到团占屏约六成，四周留给八块仪表
    bgStars: 900,
    dust: 52000,         // 星尘：贴弧撒，粒径调细，靠数量堆「细密」而不是靠大小
    dustSize: 0.030,     // v7：0.050 时每颗都有明显半径，弧就成了「一串小圆点」；0.030 才化成光
    shellRatio: 0.16,    // 贴壳但不沿弧的比例（压暗，只做体积感）
    innerRatio: 0.07,    // 内层极暗粒子比例（透出纵深）
    mist: 900,           // 雾团：v6 从 2600 砍到 900 —— 原来那层把中心糊成一颗毛球
    mistSize: 0.50,      // 颗粒也从 0.68 收到 0.50，只垫厚度，不再盖住星尘
    adaptive: true,     // 实机掉帧时自动收采样；?full=1 取证时关闭
    seed: 20261118,
    offsetX: 0,
    offsetY: 0
  }, opts);

  const rng = mulberry32(o.seed | 0);

  /* ------------------------------------------------------------ 渲染基础 */
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  renderer.setClearColor(0x000000, 0);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.95;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 200);
  camera.position.set(0, 0, o.camZ);

  const group = new THREE.Group();
  group.position.set(o.offsetX, o.offsetY, 0);
  scene.add(group);

  /* ------------------------------------------------------- 共享 uniforms */
  const FU = {
    uFlow: { value: 0 },
    uVib: { value: 0 },
    uFade: { value: 0 },
    uAmpK: { value: 1 }
  };

  /* --------------------------------------------------------------- 弧带层 */
  const geoList = [], matList = [];
  const ribbons = [];
  const arcDefs = [];          // 粒子层要复用这份参数去贴弧撒点

  /* 弧的朝向：每条一个自己的倾角。
     · 全都绕同一根 Y 轴 → 弧全躺在水平面里，从镜头正面看必然压成一条横带
       （上一版看起来「扁」，根因在这里，跟粒子层的 y 缩放没关系）
     · 三个欧拉角全随机 → 各自乱转，缠成一个结（上上一版）
     取中间：倾斜方向分散在 32°~66°，半径集中在同一层壳上，
     弧与弧之间平行交错 —— 既不成横带，也不打死结。 */
  for (let i = 0; i < o.ribbons; i++) {
    const gi = o.goldArcs.indexOf(i);
    const isGold = gi >= 0;
    const [c1, c2] = isGold
      ? GOLD_PAIRS[gi % GOLD_PAIRS.length]
      : BLUE_PAIRS[i % BLUE_PAIRS.length];

    const polar = 0.56 + rng() * 0.60;         // 0.56~1.16 rad ≈ 32°~66°
    const azim = rng() * TAU;

    const def = {
      axis: new THREE.Vector3(
        Math.sin(polar) * Math.cos(azim),
        Math.cos(polar),
        Math.sin(polar) * Math.sin(azim)).normalize(),
      phase: rng() * TAU,
      R: o.radius * (0.90 + rng() * 0.13),    // 半径集中：弧都贴在同一层壳上
      w0: o.width * (0.62 + rng() * 0.55),
      lobe: o.arcLobe * (0.7 + rng() * 0.8),
      k1: 2 + ((rng() * 2) | 0),
      gold: isGold
    };
    arcDefs.push(def);

    const geo = arcGeo(def, o.seg);
    const mat = new THREE.ShaderMaterial({
      uniforms: Object.assign({}, FU, {
        uPh: { value: rng() * TAU },
        uAmp: { value: o.amp * (0.6 + rng() * 0.9) },
        uC1: { value: new THREE.Color(c1) },
        uC2: { value: new THREE.Color(c2) },
        // 金色弧给实一点才「显眼」；蓝弧压低当底，金色的对比就是这么出来的
        uA: { value: o.alpha * (0.55 + rng() * 0.6) * (isGold ? 1.35 : 1.0) }
      }),
      vertexShader: RB_V,
      fragmentShader: RB_F,
      transparent: true,
      depthWrite: false,
      depthTest: false,          // 关深度：弧之间互相穿透叠加，才有前后层次
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending
    });

    const mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false;
    mesh.renderOrder = 901;
    // 弧带不再独立旋转。旋转会让 5 条光带与贴弧粒子逐帧错位：
    // 第二幕后半段就会出现「丝带在一处、星尘在另一处」的脱层。
    // 生命感交给 uFlow 顶点呼吸、雾团漂移和 group 的整体胀缩。
    mesh.userData.sp = 0;

    group.add(mesh);
    ribbons.push(mesh);
    geoList.push(geo); matList.push(mat);
  }

  /* --------------------------------------------------------- 中心辉光 */
  const GLOW = glowTexture();
  const coreGlow = new THREE.Sprite(new THREE.SpriteMaterial({
    map: GLOW, color: 0xcfe2ff, transparent: true, opacity: 0.09,
    blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false
  }));
  coreGlow.scale.setScalar(o.radius * 2.6);
  coreGlow.renderOrder = 898;
  group.add(coreGlow);

  /* ------------------------------------------------------- 背景稀疏星点 */
  const bgGeo = new THREE.BufferGeometry();
  const bgN = o.bgStars;
  const bgPos = new Float32Array(bgN * 3);
  for (let i = 0; i < bgN; i++) {
    const a = rng() * TAU;
    const r = 9 + Math.abs(rng() * 2 - 1) * 16;
    const h = (rng() * 2 - 1) * 9;
    bgPos[i * 3] = Math.cos(a) * r;
    bgPos[i * 3 + 1] = h;
    bgPos[i * 3 + 2] = Math.sin(a) * r - 6;
  }
  bgGeo.setAttribute('position', new THREE.BufferAttribute(bgPos, 3));
  // v6：补上 GLOW 圆贴图。没贴图时点就是硬方块，1080p 上一颗颗马赛克，最掉价。
  const bgMat = new THREE.PointsMaterial({
    color: 0x9fd4ff, size: 0.09, sizeAttenuation: true,
    map: GLOW, transparent: true, opacity: 0.42, depthWrite: false,
    blending: THREE.AdditiveBlending
  });
  const bgSt = new THREE.Points(bgGeo, bgMat);
  bgSt.frustumCulled = false;
  scene.add(bgSt);

  /* --------------------------------- 星尘：贴弧 / 贴壳 / 内层（三层，各有职责） */
  // 参考片（A03 / C03）那团的构造是：极薄的暗壳 + 沿大弧聚集的细粒子 + 弧间大片近黑。
  // 上一版是「66% 沿内螺旋丝 + 34% 均匀球壳」，半径又卡在 0.74~1.02，
  // 于是整团变成一颗均匀、带毛边的噪点球 —— 均匀就是噪点的定义。
  //
  // 现在密度和亮度都按「结构」给，不再按「球」给：
  //   77% 贴弧（沿上面那几条大弧）—— 唯一会亮的一层
  //   16% 贴壳（任意方向，压很暗）—— 只负责体积感与前后层次
  //    7% 内层（更深更暗）—— 透一点纵深，防止中间空成洞
  const dustN = o.dust | 0;
  const dPos = new Float32Array(dustN * 3);
  const dCol = new Float32Array(dustN * 3);

  // 弧不是一条均匀的线，有亮段、有断口 —— 参考片那些弧上都是「一段明一段暗」。
  // 这个闸门按弧参数 u 出值，越负的段落越该稀疏。
  function arcGate(u, phase) {
    return Math.sin(u * TAU * 3.0 + phase * 1.7) * 0.7
         + Math.sin(u * TAU * 7.0 + phase * 0.9) * 0.3;
  }

  const tmp = new THREE.Vector3();
  const ARC_R = Math.max(0.55, 1 - o.shellRatio - o.innerRatio);
  let wi = 0, guard = 0;
  const MAXG = dustN * 6;

  while (wi < dustN && guard < MAXG) {
    guard++;
    const roll = rng();
    let x, y, z, bright, cold;

    if (roll < ARC_R) {
      /* ---- 贴弧 ---- */
      const def = arcDefs[(rng() * arcDefs.length) | 0];
      const u = rng();
      // 断口：落在暗段就大概率跳过，少量保留，弧才不会断成虚线
      if (arcGate(u, def.phase) < -0.55 && rng() < 0.85) continue;

      pointOnArc(def, u, tmp);
      const rad = 0.975 + rng() * 0.055;        // 薄壳，贴着弧走
      x = tmp.x * rad; y = tmp.y * rad; z = tmp.z * rad;
      const j = 0.020 + rng() * 0.040;          // 横向抖动：给弧一点「毛」的感觉，不是刀切线
      x += (rng() - 0.5) * j * 2;
      y += (rng() - 0.5) * j * 2;
      z += (rng() - 0.5) * j * 2;

      // 弧上本该「密而亮」，但只有极少数是真正的高光点 —— 层次就是靠这个 6%
      // v7：高光比例 8.5% → 6%，中亮 0.52 → 0.42，暗档 0.26 → 0.18。
      // 上一版的颗粒是「一把萤火虫」，就是因为中亮那三成太多太亮。
      const t = rng();
      bright = t < 0.06 ? 1.00 : (t < 0.30 ? 0.42 : 0.18 + rng() * 0.12);
      cold = t < 0.14;
    } else if (roll < ARC_R + o.shellRatio) {
      /* ---- 贴壳（暗）---- */
      const th = Math.acos(2 * rng() - 1);
      const ph = rng() * TAU;
      const rr = o.radius * (0.92 + rng() * 0.09);
      x = Math.sin(th) * Math.cos(ph) * rr;
      // y 压 0.96 而不是 0.88：上一版压太狠，整团成了横躺的扁球，
      // 参考片里是「接近球、略偏高」，压扁反而更像飞碟而不像星云。
      y = Math.sin(th) * Math.sin(ph) * 0.96 * rr;
      z = Math.cos(th) * rr;
      bright = 0.10 + rng() * 0.14;
      cold = rng() < 0.10;
    } else {
      /* ---- 内层（深）---- */
      const th = Math.acos(2 * rng() - 1);
      const ph = rng() * TAU;
      const rr = o.radius * (0.42 + rng() * 0.46);
      x = Math.sin(th) * Math.cos(ph) * rr;
      y = Math.sin(th) * Math.sin(ph) * 0.92 * rr;
      z = Math.cos(th) * rr;
      bright = 0.05 + rng() * 0.11;
      cold = rng() < 0.06;
    }

    dPos[wi * 3] = x; dPos[wi * 3 + 1] = y; dPos[wi * 3 + 2] = z;
    const c = cold ? COLDWHITE : BLUE;
    dCol[wi * 3] = c.r * bright;
    dCol[wi * 3 + 1] = c.g * bright;
    dCol[wi * 3 + 2] = c.b * bright;
    wi++;
  }
  // 兜底：闸门筛太狠时，空出来的槽位颜色置 0（加法混合下完全不可见），
  // 不能让它们留在 (0,0,0) 上 —— 那里会聚成一团假的中心亮斑。
  for (; wi < dustN; wi++) {
    dPos[wi * 3] = 0; dPos[wi * 3 + 1] = 0; dPos[wi * 3 + 2] = 0;
    dCol[wi * 3] = 0; dCol[wi * 3 + 1] = 0; dCol[wi * 3 + 2] = 0;
  }

  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dPos, 3));
  dustGeo.setAttribute('color', new THREE.BufferAttribute(dCol, 3));
  const dustMat = new THREE.PointsMaterial({
    size: o.dustSize, sizeAttenuation: true, vertexColors: true,
    map: GLOW, transparent: true, opacity: 0.9,
    depthWrite: false, depthTest: false,
    blending: THREE.AdditiveBlending
  });
  const dust = new THREE.Points(dustGeo, dustMat);
  dust.frustumCulled = false;
  dust.renderOrder = 900;
  group.add(dust);

  /* ------------------------------------------- 雾团：给「壳」垫一点体积 */
  // 只有弧 + 星尘时，整团看起来是「几条亮线绕着一个空球」。参考片那团是有厚度
  // 的云，弧是浮在云里的。这层用大尺寸、极暗的点做雾团，不承担任何结构，
  // 只把弧背后的空间填出层次 —— 尺寸大才不会变成另一层噪点。
  const mistN = o.mist | 0;
  let mistMat = null;          // tick 里要拿它做淡入淡出，得提到外层
  let mistObj = null;
  if (mistN > 0) {
    const mPos = new Float32Array(mistN * 3);
    const mCol = new Float32Array(mistN * 3);
    // 雾团不是均匀球：用多组低频场制造「成团的暗纤维与空洞」。
    // 加法混合画不出黑色，所以黑色是通过拒绝采样留下的，而不是画上去的。
    let wi = 0, tries = 0;
    while (wi < mistN && tries < mistN * 10) {
      tries++;
      const th = Math.acos(2 * rng() - 1);
      const ph = rng() * TAU;
      const rr = o.radius * (0.36 + rng() * 0.62);
      const x0 = Math.sin(th) * Math.cos(ph);
      const y0 = Math.sin(th) * Math.sin(ph) * 0.96;
      const z0 = Math.cos(th);
      const field =
        Math.sin(x0 * 3.1 + y0 * 1.4) * 0.42 +
        Math.sin(z0 * 4.3 - x0 * 1.7 + 1.9) * 0.34 +
        Math.sin((x0 + y0 + z0) * 5.7) * 0.24;
      if (field < -0.30) continue;
      mPos[wi * 3] = x0 * rr;
      mPos[wi * 3 + 1] = y0 * rr;
      mPos[wi * 3 + 2] = z0 * rr;
      const density = Math.max(0.18, Math.min(1.35, 0.74 + field * 0.42));
      const k = (0.032 + rng() * 0.070) * density;
      mCol[wi * 3] = BLUE.r * k;
      mCol[wi * 3 + 1] = BLUE.g * k;
      mCol[wi * 3 + 2] = BLUE.b * k;
      wi++;
    }
    for (; wi < mistN; wi++) {
      mPos[wi * 3] = mPos[wi * 3 + 1] = mPos[wi * 3 + 2] = 0;
      mCol[wi * 3] = mCol[wi * 3 + 1] = mCol[wi * 3 + 2] = 0;
    }
    const mGeo = new THREE.BufferGeometry();
    mGeo.setAttribute('position', new THREE.BufferAttribute(mPos, 3));
    mGeo.setAttribute('color', new THREE.BufferAttribute(mCol, 3));
    const mMat = new THREE.PointsMaterial({
      size: o.mistSize, sizeAttenuation: true, vertexColors: true,
      map: GLOW, transparent: true, opacity: 0.22,
      depthWrite: false, depthTest: false,
      blending: THREE.AdditiveBlending
    });
    mistMat = mMat;
    mistObj = new THREE.Points(mGeo, mMat);
    mistObj.frustumCulled = false;
    mistObj.renderOrder = 899;
    group.add(mistObj);
    geoList.push(mGeo); matList.push(mMat);
  }

  /* ------------------------------------------------------------ 后处理 */
  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(
    new THREE.Vector2(1, 1), o.bloomStrength, o.bloomRadius, o.bloomThreshold);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());

  /* ---------------------------------------------------------------- 尺寸 */
  let W = 1, H = 1;
  function resize() {
    W = canvas.clientWidth || canvas.width || 1;
    H = canvas.clientHeight || canvas.height || 1;
    renderer.setSize(W, H, false);
    composer.setSize(W, H);
    camera.aspect = W / Math.max(1, H);
    camera.updateProjectionMatrix();
    drawOnce();
  }

  /* ------------------------------------------------------------ 交互 */
  let dragging = false, lastX = 0, lastY = 0, vx = 0, vy = 0;

  function onDown(e) {
    dragging = true;
    const t = e.touches ? e.touches[0] : e;
    lastX = t.clientX; lastY = t.clientY;
    vx = vy = 0;
  }
  function onMove(e) {
    if (!dragging) return;
    const t = e.touches ? e.touches[0] : e;
    const dx = t.clientX - lastX, dy = t.clientY - lastY;
    lastX = t.clientX; lastY = t.clientY;
    group.rotation.y += dx * 0.0042;
    group.rotation.x += dy * 0.0042;
    vy = dx * 0.00032;
    vx = dy * 0.00032;
  }
  function onUp() { dragging = false; }

  canvas.addEventListener('pointerdown', onDown);
  window.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', onUp);
  const onWheel = (e) => {
    e.preventDefault();
    camera.position.z = Math.max(4.0, Math.min(13, camera.position.z + (e.deltaY > 0 ? 0.25 : -0.25)));
  };
  canvas.addEventListener('wheel', onWheel, { passive: false });

  /* ------------------------------------------------------------ 主循环 */
  let t = 0, last = performance.now(), raf = 0, disposed = false;
  let fade = 0, energy = 0, targetEnergy = 0, pulseT = 0;
  let disperseT = -1;
  let quality = 1, slowFrames = 0, fastFrames = 0;

  function applyQuality() {
    const pr = Math.min(window.devicePixelRatio || 1, 1.5) * quality;
    renderer.setPixelRatio(pr);
    if (composer.setPixelRatio) composer.setPixelRatio(pr);
    composer.setSize(W, H);
  }

  function adapt(dt) {
    if (!o.adaptive) return;
    if (dt > 0.034) { slowFrames++; fastFrames = 0; }
    else if (dt < 0.020) { fastFrames++; slowFrames = 0; }
    if (slowFrames >= 45 && quality > 0.78) {
      quality = quality > 0.90 ? 0.84 : 0.78;
      slowFrames = 0;
      applyQuality();
    } else if (fastFrames >= 360 && quality < 1) {
      quality = quality < 0.90 ? 0.90 : 1;
      fastFrames = 0;
      applyQuality();
    }
  }

  function drawOnce() { composer.render(); }

  function tick(now) {
    if (disposed) return;
    if (document.hidden) { raf = 0; return; }
    raf = requestAnimationFrame(tick);

    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    t += dt;
    adapt(dt);

    // ★ 生命感：energy 跟得快（说话立刻涨），并且叠加一次性的 pulse 包络 ——
    //   开口那一下整团「胀」一下再收回去，这就是参考片里的脉搏感。
    energy += (targetEnergy - energy) * Math.min(1, dt * 8);
    if (pulseT > 0) pulseT = Math.max(0, pulseT - dt * 1.9);
    const pulseEnv = pulseT > 0 ? Math.sin(pulseT * Math.PI) : 0;
    const pump = energy + pulseEnv * 0.85;
    fade += (1 - fade) * Math.min(1, dt / 0.85);

    // 松手惯性
    if (!dragging) {
      group.rotation.y += vy * (dt * 60);
      group.rotation.x += vx * (dt * 60);
      const damp = Math.pow(0.94, dt * 60);
      vy *= damp; vx *= damp;
    }
    group.rotation.x = Math.max(-1.1, Math.min(1.1, group.rotation.x));

    for (let i = 0; i < ribbons.length; i++) {
      // 光带位置保持与星尘同源，防止长期播放后两层逐渐分离。
      ribbons[i].rotation.set(0, 0, 0);
    }

    FU.uFlow.value = t;
    FU.uVib.value = energy;
    // 淡入淡出只有弧带吃 uFade 是不够的：粒子层和雾团层用的是 PointsMaterial 的
    // opacity，不动它就会在星云「亮起来」的那一拍硬蹦出来，看着像两套东西。
    const fadeAll = fade * (1 - Math.max(0, disperseT));
    FU.uFade.value = fadeAll;
    dustMat.opacity = 0.9 * fadeAll;
    if (mistMat) mistMat.opacity = 0.34 * fadeAll;
    // 脉搏的位移必须封顶：原来 1 + pump*2.2，pump 满格能到 1.85 → 位移系数 5，
    // 顶点位移 0.86（整团半径才 2.3），带子直接被扯断 —— 就是「放大缩小时绸带断掉」。
    // 现在最多 1.55 倍，位移 0.26，看得出胀缩但不会撕开。
    FU.uAmpK.value = 1 + Math.min(1, pump) * 0.55;

    dust.rotation.y = Math.sin(t * 0.13) * 0.045;
    dust.rotation.z = Math.sin(t * 0.097) * 0.028;
    if (mistObj) {
      mistObj.rotation.y = Math.sin(t * 0.081) * 0.075;
      mistObj.rotation.x = Math.sin(t * 0.064) * 0.035;
    }

    // 整团体积也跟着胀缩 —— 只调亮度不够「活」，得看得出它在呼吸
    const breatheScale = 1 + pump * 0.075 + Math.max(0, disperseT) * 0.52;
    group.scale.setScalar(breatheScale);

    // 中心辉光随呼吸、能量与脉冲起伏
    const breath = 0.5 + 0.5 * Math.sin(t * 0.9);
    // 中心那点薄雾：只有一层壳时，正中间会抠出一个规规矩矩的正圆黑洞，
    // 而参考片的中心是「不规则暗区」。垫一层很淡的雾，黑洞的边缘就化开了。
    // 用 fadeAll 而不是 fade —— 散场（disperse）时它也该跟着退，不能单独留着。
    coreGlow.material.opacity = (0.085 + 0.040 * breath + pump * 0.16) * fadeAll;
    coreGlow.scale.setScalar(o.radius * (2.04 + 0.20 * breath + pump * 0.8));

    if (disperseT >= 0 && disperseT < 1) disperseT = Math.min(1, disperseT + dt * 0.8);

    drawOnce();
  }

  resize();
  raf = requestAnimationFrame(tick);
  let resizeObs = null;
  if (window.ResizeObserver) {
    try { resizeObs = new ResizeObserver(resize); resizeObs.observe(canvas); } catch (e) {}
  } else {
    window.addEventListener('resize', resize);
  }

  return {
    group, camera, scene, renderer, composer, bloom,
    setEnergy(v) { targetEnergy = Math.max(0, Math.min(1, v || 0)); },
    // 一次性脉冲：说话开头调用，整团先胀后收一下
    pulse(s) { pulseT = Math.max(pulseT, Math.min(1, s == null ? 1 : s)); },
    fadeIn(ms) { fade = 0; },
    disperse() { disperseT = 0; },
    resetDisperse() { disperseT = -1; },
    // 定格渲染：无头取证用，p 是 0..1 的进度
    renderAt(p) {
      p = Math.max(0, Math.min(1, p || 0));
      FU.uFlow.value = p * 12;
      FU.uFade.value = Math.min(1, p * 5 + 0.15);
      for (let i = 0; i < ribbons.length; i++) {
        const m = ribbons[i];
        m.rotation.set(p * 1.6 * m.userData.sp, p * 2.2 * m.userData.sp, 0);
      }
      drawOnce();
    },
    info() {
      return {
        ribbons: o.ribbons, seg: o.seg, radius: o.radius,
        verts: ribbons.length * (o.seg + 1) * 2,
        bloom: [o.bloomStrength, o.bloomRadius, o.bloomThreshold]
      };
    },
    dispose() {
      disposed = true;
      if (raf) cancelAnimationFrame(raf);
      canvas.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      canvas.removeEventListener('wheel', onWheel);
      if (resizeObs) resizeObs.disconnect();
      else window.removeEventListener('resize', resize);
      geoList.forEach(g => g.dispose());
      matList.forEach(m => m.dispose());
      bgGeo.dispose(); bgMat.dispose(); GLOW.dispose();
      composer.dispose && composer.dispose();
      renderer.dispose();
    }
  };
}

export default Nebula5;





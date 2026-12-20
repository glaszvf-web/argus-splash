/* ============================================================================
 * render-nebula9.js — 贾维斯星云（发丝盘 + 实体核 + 脉动壳）
 * ----------------------------------------------------------------------------
 * 为什么要重写 v7
 *   1) v7 的 renderAt(p) 把 uPump 钉成常数 → 导出成片里星云是死的，
 *      「一扩一张」在页面上有、在片子里没有。这一版 renderAt 里用
 *      时间相位自己算呼吸与心跳，导出必然带脉动。
 *   2) v7 的中心是一张 fbm 面片 + opacity 0.14 的 sprite，
 *      面片一旦编译/精度出问题就整片 discard，屏幕上只剩一个黑洞。
 *      这一版中心改成「球内点云 + 垂直光柱 + 光晕」三件套，不依赖 fbm。
 *   3) v7 的 disperse 是整层淡出，观感就是「突然炸没」。
 *      这一版改成外壳向外飘散 + 核心收缩，2.6 秒走完，不做硬切。
 *   4) 参考 B/C 片里每次开口说话，星云都整体胀一下并推出一圈光壳。
 *      这一版 pulse() 同时驱动：整体胀、亮度抬、光壳外推、核心收紧。
 *
 * 形态对齐参考 B/C
 *   · 横躺的扁环（y 压 0.84、z 只到 0.5R），不是球
 *   · 丝是连续的、允许几乎透明但不许断口（闭合 LineSegments）
 *   · 冷青白为主，深蓝打底，金色只留一丝做冷暖引子
 *   · 中心：白核 + 青边 + 竖直亮柱，外面一圈暗腔，丝从腔里穿过去
 *
 * 接口同 v7：
 *   Nebula5(canvas, opts) → { group, camera, scene, renderer, composer, bloom,
 *                             setEnergy, pulse, fadeIn, disperse, resetDisperse,
 *                             renderAt, info, dispose, freeze }
 * ========================================================================== */

import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

const TAU = Math.PI * 2;

function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* 冷青白 —— 参考 B/C 是以深青蓝为主的暗云，只有少数丝亮到白 */
const C_BLUE = ['#12354b', '#1b5175', '#2a6f96', '#0e2a3c', '#3f8fbe', '#173f58'];
const C_CYAN = '#7fd0f6';
const C_WHITE = '#e6f2ff';
const C_GOLD = '#f2ab55';

/* ---- 主盘发丝 ------------------------------------------------------------ */
const DISK_V = `
uniform float uTime, uPhase, uExpand, uBright, uGain, uLine, uFade, uVib, uPump;
attribute vec4 aA;
attribute vec4 aB;
attribute vec3 aC;
attribute vec4 aX;
attribute vec4 aSeed;
attribute float aT;
varying vec3 vC;
varying float vA;

void main() {
  // 关键：每条丝不再绕满一圈，只画一段弧。
  // 绕满一圈的话，不管把盘压多扁、把中心挖多空，68 条同心环叠起来永远是「一个球」
  // —— 这就是它一直像缠线/像线球的原因。参考片里那些丝各自只有短短一截，
  // 长度还不一样，散在盘面上，所以读出来的是「一丛毛」，不是「一圈环」。
  // 每条弧占 0.16~0.50 圈，起点按 aSeed.z 散开，端点两头虚掉。
  float span = 0.52 + 0.40 * aSeed.w;
  float t = aSeed.z * 6.2831853 + aT * span * 6.2831853 + uPhase * 0.26 * aB.w;
  // 半径随弧长微微内收，弧段就不是同心的一段，而是往核心卷回去的一小截毛
  float R = aA.x * (1.0 + aA.y * sin(2.0 * t + aB.z)) * (1.0 - 0.10 * aT);
  // 扁盘：竖直方向压到 0.48 —— 参考片那团是横着铺开的一层毛丝，
  // 上下被压得很薄，所以左右撑得开、中间不鼓成球。
  vec3 c = vec3(cos(t) * R, sin(t) * R * 0.55, aA.z * sin(aA.w * t + aB.z));
  vec3 rad = normalize(vec3(cos(t), sin(t) * 0.55, 0.0));
  vec3 up = vec3(0.0, 0.0, 1.0);
  float phi = aB.y * t + aB.z + uTime * 0.11 * aB.w;
  vec3 d = cos(phi) * rad + sin(phi) * up;
  vec3 nrm = -sin(phi) * rad + cos(phi) * up;

  float u = aSeed.x * 2.0 - 1.0;
  float wid = aB.x * (0.62 + 0.5 * sin(t * 2.0 + aB.z * 1.4 + uTime * 0.24));
  vec3 p = c + d * u * wid
         + nrm * ((aSeed.y - 0.5) * 0.06 + 0.024 * sin(t * 6.0 + aSeed.z * 28.0 + uTime * 0.4));

  // 低频湍流：让丝在盘面里游，而不是硬转
  float tt = uTime * 0.66;
  p += 0.115 * vec3(
      sin(p.y * 2.4 + tt + aB.z),
      sin(p.z * 2.0 + tt * 1.15 + aB.z),
      sin(p.x * 2.2 + tt * 0.85));
  p += nrm * uVib * 0.012 * sin(uTime * 48.0 + t * 20.0 + aSeed.z * 6.0);

  // 脉动：整团向外胀
  p *= (1.0 + uPump * 0.105);
  // 偏心：每个丝圈的中心各不相同，叠起来才是一团不对称的云，不是同心圆
  p.x += aX.z;
  p.y += aX.w;

  float ct = cos(aX.x), st = sin(aX.x);
  p = vec3(p.x, p.y * ct - p.z * st, p.y * st + p.z * ct);
  float ca = cos(aX.y), sa = sin(aX.y);
  p = vec3(p.x * ca - p.y * sa, p.x * sa + p.y * ca, p.z) * uExpand;

  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;

  float gateRaw = sin(t * 2.0 + aB.z * 2.1) * 0.52 + sin(t * 5.0 + aB.z * 0.9) * 0.26
                + sin(t * 11.0 + aB.z * 3.7) * 0.22;
  float gate = mix(0.0, 1.0, pow(clamp(gateRaw * 0.5 + 0.5, 0.0, 1.0), 2.0));
  float s = pow(0.5 + 0.5 * sin(t * 2.0 - uPhase * 2.0 + aSeed.z * 0.9), 4.0);
  float edge = 0.68 + 0.70 * pow(abs(u), 4.0);
  float depthFade = mix(1.25, 0.50, clamp((-mv.z - 5.4) / 3.8, 0.0, 1.0));

  vC = mix(aC, vec3(1.0), s * 0.14) * uBright;
  // 弧段两端虚掉，不然每根丝的断头是一个硬切口，画面上就是一堆"短线头"
  float kap = smoothstep(0.0, 0.10, aT) * (1.0 - smoothstep(0.90, 1.0, aT));
  // 中心挖空：半径最小的那几圈丝正好叠在核心上，亮度一加就烧成一颗白球，
  // 参考片中间是空的、暗的，只有一圈绒毛。所以按丝半径把中心那部分压下去。
  float hollow = smoothstep(0.24, 0.60, aA.x);
  vA = 0.030 * (0.50 + 0.90 * aSeed.w) * (0.32 + 1.60 * s) * edge * gate * depthFade
     * hollow * kap
     * (1.0 + uVib * 0.30) * (1.0 + uPump * 0.55) * uGain * uLine * uFade;
}
`;

const DISK_F = `
varying vec3 vC;
varying float vA;
void main() { gl_FragColor = vec4(vC * vA, 1.0); }
`;

/* ---- 核心球内点云 -------------------------------------------------------- */
const CORE_V = `
uniform float uTime, uExpand, uBright, uPixel, uFade, uPump, uR;
attribute vec3 aDir;
attribute float aRad;
attribute vec3 aC;
attribute vec4 aSeed;
varying vec3 vC;
varying float vA;

void main() {
  // 差速自转：内圈快、外圈慢，拖出旋臂
  float rr = aRad * aRad;
  float sp = uTime * (0.62 + 2.1 / (1.0 + rr * 5.0));
  float ca = cos(sp), sa = sin(sp);
  vec3 p = vec3(aDir.x * ca - aDir.y * sa, aDir.x * sa + aDir.y * ca, aDir.z) * rr * uR;
  // 呼吸：径向一扩一张
  p *= (1.0 + uPump * 0.20) * uExpand;

  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;

  float tw = pow(0.5 + 0.5 * sin(uTime * (1.4 + aSeed.w * 3.0) + aSeed.x * 40.0), 6.0);
  gl_PointSize = (0.9 + tw * 1.7) * uPixel * (3.2 / -mv.z);
  vC = mix(aC, vec3(1.0), 0.42 + tw * 0.5) * uBright;
  // 核心点云原来全挤在中心，2600 个点叠在一起就是那颗过曝白球。
  // 往外挪空一圈（smoothstep 起于 0.28），中心留空，亮点只出现在外圈的旋臂上。
  vA = (0.05 + rr * 0.03 + tw * 0.10) * smoothstep(0.62, 1.05, aRad) * uFade
     * (0.75 + uPump * 0.9);
}
`;

const CORE_F = `
varying vec3 vC;
varying float vA;
void main() {
  vec2 d = gl_PointCoord - 0.5;
  float r = dot(d, d) * 4.0;
  if (r > 1.0) discard;
  gl_FragColor = vec4(vC * vA * exp(-r * 2.2), 1.0);
}
`;

/* ---- 垂直光柱（参考里核下方那束亮柱） ------------------------------------ */
const BEAM_V = `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;
const BEAM_F = `
varying vec2 vUv;
uniform float uFade, uPump, uT;
void main() {
  float x = abs(vUv.x - 0.5) * 2.0;
  float y = abs(vUv.y - 0.5) * 2.0;
  float col = exp(-x * x * 34.0) * exp(-y * y * 1.2);
  float ends = pow(max(0.0, 1.0 - y), 2.2);
  float flick = 0.82 + 0.18 * sin(uT * 3.4);
  vec3 c = mix(vec3(0.48, 0.76, 1.0), vec3(1.0), exp(-x * x * 40.0));
  gl_FragColor = vec4(c * col * ends * flick * (0.035 + uPump * 0.085) * uFade, 1.0);
}
`;

/* ---- 脉动光壳：每次开口推出去的一圈 -------------------------------------- */
const SHELL_V = `
varying vec3 vN;
varying vec3 vV;
void main() {
  vN = normalize(normalMatrix * normal);
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vV = normalize(-mv.xyz);
  gl_Position = projectionMatrix * mv;
}
`;
const SHELL_F = `
varying vec3 vN;
varying vec3 vV;
uniform float uFade, uProg;
void main() {
  float rim = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 2.3);
  float a = rim * uFade * (1.0 - uProg) * 0.55;
  vec3 c = mix(vec3(0.62, 0.88, 1.0), vec3(1.0), 0.35);
  gl_FragColor = vec4(c * a, 1.0);
}
`;

/* ---- 星尘 ---------------------------------------------------------------- */
const DUST_V = `
uniform float uTime, uExpand, uBright, uVib, uPixel, uGain, uFade, uPhase, uPump;
attribute vec4 aA;
attribute vec4 aB;
attribute vec3 aC;
attribute vec4 aX;
attribute vec4 aSeed;
attribute float aT;
varying vec3 vC;
varying float vA;

void main() {
  // 雾点和丝必须同构，否则丝改成短毛了、雾点还在绕整圈，
  // 26000 个点在核心叠了十几层，additive 一加就是那团糊掉的白。
  float spanD = 0.55 + 0.36 * aSeed.w;
  float t = aSeed.z * 6.2831853 + aT * spanD * 6.2831853 + uPhase * 0.35 * aB.w;
  float R = aA.x * (1.0 + aA.y * sin(2.0 * t + aB.z)) * (0.88 + aSeed.y * 0.28) * (1.0 - 0.14 * aT);
  vec3 c = vec3(cos(t) * R, sin(t) * R * 0.55, aA.z * sin(aA.w * t + aB.z));
  vec3 rad = normalize(vec3(cos(t), sin(t) * 0.55, 0.0));
  vec3 up = vec3(0.0, 0.0, 1.0);
  float phi = aB.y * t + aB.z + uTime * 0.11 * aB.w;
  vec3 d = cos(phi) * rad + sin(phi) * up;
  vec3 nrm = -sin(phi) * rad + cos(phi) * up;
  float u = aSeed.x * 2.0 - 1.0;
  vec3 p = c + d * u * aB.x * 1.25 + nrm * (aSeed.z - 0.5) * 0.15;
  p += nrm * uVib * 0.02 * sin(uTime * 52.0 + t * 22.0 + aSeed.w * 30.0);
  p *= (1.0 + uPump * 0.11);

  float ct = cos(aX.x), st = sin(aX.x);
  p = vec3(p.x, p.y * ct - p.z * st, p.y * st + p.z * ct);
  float ca = cos(aX.y), sa = sin(aX.y);
  p = vec3(p.x * ca - p.y * sa, p.x * sa + p.y * ca, p.z) * uExpand;

  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;

  float gateRaw = sin(t * 2.0 + aB.z * 2.1) * 0.62 + sin(t * 5.0 + aB.z * 0.9) * 0.38;
  float gate = mix(0.06, 1.0, pow(clamp(gateRaw * 0.5 + 0.5, 0.0, 1.0), 1.6));
  float tw = pow(0.5 + 0.5 * sin(uTime * (1.6 + aSeed.w * 4.0) + aSeed.z * 90.0), 9.0);

  gl_PointSize = (0.6 + tw * 1.7) * uPixel * (3.6 / -mv.z);
  vC = mix(aC, vec3(1.0), 0.30 + tw * 0.55) * uBright;
  float kapD = smoothstep(0.0, 0.10, aT) * (1.0 - smoothstep(0.90, 1.0, aT));
  float hollowD = smoothstep(0.22, 0.58, aA.x);
  vA = (0.016 + tw * 0.13) * gate * hollowD * kapD * uFade * uGain * (1.0 + uPump * 0.35);
}
`;

const DUST_F = `
varying vec3 vC;
varying float vA;
void main() {
  vec2 d = gl_PointCoord - 0.5;
  float r = dot(d, d) * 4.0;
  if (r > 1.0) discard;
  gl_FragColor = vec4(vC * vA * exp(-r * 2.6), 1.0);
}
`;

function glowTexture() {
  const s = 128;
  const cv = document.createElement('canvas');
  cv.width = cv.height = s;
  const g = cv.getContext('2d');
  const rg = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
  rg.addColorStop(0, 'rgba(255,255,255,0.98)');
  rg.addColorStop(0.28, 'rgba(205,235,255,0.55)');
  rg.addColorStop(0.62, 'rgba(120,190,255,0.16)');
  rg.addColorStop(1, 'rgba(80,150,255,0)');
  g.fillStyle = rg;
  g.fillRect(0, 0, s, s);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function Nebula5(canvas, opts = {}) {
  const o = Object.assign({
    radius: 2.12, camZ: 11.2, offsetX: 0, offsetY: 0,
    ribbons: 12, fibers: 24000, segv: 96, dust: 16000, bgStars: 700,
    corePts: 2600,
    // bloom 半径调大、强度收小：要的是「雾」，不是「发光球」。
    bloomStrength: 0.34, bloomRadius: 0.72, bloomThreshold: 0.54,
    adaptive: true, seed: 20261121
  }, opts);

  const rng = mulberry32(o.seed | 0);

  const renderer = new THREE.WebGLRenderer({
    canvas, antialias: false, alpha: true, powerPreference: 'high-performance'
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.0));
  renderer.setClearColor(0x000000, 0);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.06;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 200);
  camera.position.set(0, 0, o.camZ);

  const group = new THREE.Group();
  group.position.set(o.offsetX, o.offsetY, 0);
  scene.add(group);

  const W = () => canvas.clientWidth || canvas.width || 1600;
  const H = () => canvas.clientHeight || canvas.height || 900;

  /* 后期 */
  // 这里原来默认把 composer 整段 throw 掉（只有 URL 带 ?comp 才启用 bloom）。
  // 于是星云一直是「裸硬线」渲染 —— 68 条丝一根根清清楚楚，看着像缠了一堆电线。
  // 参考片那种绒毛/雾的质感，一大半是 bloom 把亮点糊开得来的。所以现在默认开。
  let composer = null, bloom = null;
  const NO_COMP = new URLSearchParams(location.search).has('nocomp');
  try {
    if (NO_COMP) throw new Error('disabled by query');
    const cRt = new THREE.WebGLRenderTarget(W(), H(), {
      type: THREE.UnsignedByteType, format: THREE.RGBAFormat,
      minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: true
    });
    composer = new EffectComposer(renderer, cRt);
    composer.addPass(new RenderPass(scene, camera));
    bloom = new UnrealBloomPass(
      new THREE.Vector2(W(), H()), o.bloomStrength, o.bloomRadius, o.bloomThreshold);
    composer.addPass(bloom);
    composer.addPass(new OutputPass());
  } catch (e) {
    composer = null; bloom = null;
    console.warn('[nebula9] composer unavailable, direct render', e);
  }
  const renderFrame = () => { if (composer) composer.render(); else renderer.render(scene, camera); };

  /* ---- ribbon 参数 ---- */
  // 一条束 = 一条宽丝带。少爷给的那张参考是「十几束粗丝带白/金交错缠在一起」，
  // 不是几十根细线 —— 细线多了就成一堆发光的烂线。所以束数砍到 12，
  // 每束宽度放大到 0.10~0.19R，束内靠 2 万根纤维撑出细密纹理。
  const NR = o.ribbons;
  const ribA = [], ribB = [], ribC = [], ribX = [];
  for (let i = 0; i < NR; i++) {
    const isGold = (i % 2 === 1);
    const isCyan = (i % 6 === 4);
    const col = isCyan ? C_CYAN : (isGold ? C_GOLD : C_WHITE);
    // 半径从内到外铺开，但每束只错半档 —— 错太多就散成一片网
    const layerIdx = i % 6;
    const rBase = o.radius * (0.62 + layerIdx * 0.070 + rng() * 0.030);
    ribA.push(new THREE.Vector4(
      rBase,
      0.30 + rng() * 0.34,     // 椭圆度：每束都是明显的扁弧，不是正圆
      (rng() - 0.5) * 0.62,    // z 只到 ±0.31R，扁盘
      1 + ((rng() * 3) | 0)));
    ribB.push(new THREE.Vector4(
      // 宽丝带。白束略宽、金束略窄，青束最细（做穿插的虚丝）
      isCyan ? 0.055 + rng() * 0.030
             : (isGold ? 0.105 + rng() * 0.060 : 0.125 + rng() * 0.065),
      1 + ((rng() * 2) | 0),
      rng() * TAU,
      rng() < 0.5 ? 1 : -1));
    ribC.push(new THREE.Color(col));
    // 倾角：主体接近水平，只给 ±0.22 rad 的错层；z/w 存偏心量
    ribX.push(new THREE.Vector4(
      (rng() - 0.5) * 0.44, rng() * TAU,
      (rng() - 0.5) * o.radius * 0.26,
      (rng() - 0.5) * o.radius * 0.22));
  }

  const U = {
    uTime: { value: 0 }, uPhase: { value: 0 }, uSpeed: { value: 0.30 },
    uExpand: { value: 1.0 }, uBright: { value: 1.0 }, uVib: { value: 0 },
    uPixel: { value: renderer.getPixelRatio() }, uGain: { value: 1.0 },
    uLine: { value: 1.18 }, uFade: { value: 0 }, uPump: { value: 0 }
  };

  /* ---- 主盘几何（参数烘焙进 attribute，shader 不读 uniform 数组） ---- */
  const FIB = o.fibers, SEGV = o.segv;
  const n = FIB * SEGV;
  const attA = new Float32Array(n * 4);
  const attB = new Float32Array(n * 4);
  const attC = new Float32Array(n * 3);
  const attX = new Float32Array(n * 4);
  const attS = new Float32Array(n * 4);
  const attT = new Float32Array(n);
  const idx = new Uint32Array(n * 2);
  let v = 0, e = 0;
  for (let bi = 0; bi < NR; bi++) {
    const count = bi === NR - 1 ? (FIB - Math.floor(FIB / NR) * (NR - 1)) : Math.floor(FIB / NR);
    const A = ribA[bi], B = ribB[bi], Cc = ribC[bi], X = ribX[bi];
    for (let s = 0; s < count; s++) {
      const u0 = rng();
      const s0 = Math.min(1, Math.max(0, 0.5 + (u0 - 0.5) * (0.6 + 0.4 * rng()) * 1.7));
      const start = v;
      for (let p = 0; p < SEGV; p++, v++) {
        attA[v * 4] = A.x; attA[v * 4 + 1] = A.y; attA[v * 4 + 2] = A.z; attA[v * 4 + 3] = A.w;
        attB[v * 4] = B.x; attB[v * 4 + 1] = B.y; attB[v * 4 + 2] = B.z; attB[v * 4 + 3] = B.w;
        attC[v * 3] = Cc.r; attC[v * 3 + 1] = Cc.g; attC[v * 3 + 2] = Cc.b;
        attX[v * 4] = X.x; attX[v * 4 + 1] = X.y;
        attS[v * 4] = s0; attS[v * 4 + 1] = rng(); attS[v * 4 + 2] = rng(); attS[v * 4 + 3] = rng();
        attT[v] = p / SEGV;
        idx[e++] = v;
        idx[e++] = p === SEGV - 1 ? start : v + 1;
      }
    }
  }
  const fibGeo = new THREE.BufferGeometry();
  const posZero = new Float32Array(n * 3);
  fibGeo.setAttribute('position', new THREE.BufferAttribute(posZero, 3));
  fibGeo.setAttribute('aA', new THREE.BufferAttribute(attA, 4));
  fibGeo.setAttribute('aB', new THREE.BufferAttribute(attB, 4));
  fibGeo.setAttribute('aC', new THREE.BufferAttribute(attC, 3));
  fibGeo.setAttribute('aX', new THREE.BufferAttribute(attX, 4));
  fibGeo.setAttribute('aSeed', new THREE.BufferAttribute(attS, 4));
  fibGeo.setAttribute('aT', new THREE.BufferAttribute(attT, 1));
  fibGeo.setIndex(new THREE.BufferAttribute(idx, 1));
  fibGeo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 14);

  const fibMat = new THREE.ShaderMaterial({
    uniforms: U, vertexShader: DISK_V, fragmentShader: DISK_F,
    transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending
  });
  const fibers = new THREE.LineSegments(fibGeo, fibMat);
  fibers.frustumCulled = false;
  fibers.renderOrder = 901;
  group.add(fibers);

  /* ---- 星尘 ---- */
  const dustN = o.dust | 0;
  const dPos = new Float32Array(dustN * 3);
  const dA = new Float32Array(dustN * 4);
  const dB = new Float32Array(dustN * 4);
  const dC = new Float32Array(dustN * 3);
  const dX = new Float32Array(dustN * 4);
  const dS = new Float32Array(dustN * 4);
  const dT = new Float32Array(dustN);
  for (let i = 0; i < dustN; i++) {
    const bi = (rng() * NR) | 0;
    const A = ribA[bi], B = ribB[bi], Cc = ribC[bi], X = ribX[bi];
    dA[i * 4] = A.x; dA[i * 4 + 1] = A.y; dA[i * 4 + 2] = A.z; dA[i * 4 + 3] = A.w;
    dB[i * 4] = B.x; dB[i * 4 + 1] = B.y; dB[i * 4 + 2] = B.z; dB[i * 4 + 3] = B.w;
    dC[i * 3] = Cc.r; dC[i * 3 + 1] = Cc.g; dC[i * 3 + 2] = Cc.b;
    dX[i * 4] = X.x; dX[i * 4 + 1] = X.y;
    dS[i * 4] = rng(); dS[i * 4 + 1] = rng(); dS[i * 4 + 2] = rng(); dS[i * 4 + 3] = rng();
    dT[i] = rng();
  }
  const dGeo = new THREE.BufferGeometry();
  dGeo.setAttribute('position', new THREE.BufferAttribute(dPos, 3));
  dGeo.setAttribute('aA', new THREE.BufferAttribute(dA, 4));
  dGeo.setAttribute('aB', new THREE.BufferAttribute(dB, 4));
  dGeo.setAttribute('aC', new THREE.BufferAttribute(dC, 3));
  dGeo.setAttribute('aX', new THREE.BufferAttribute(dX, 4));
  dGeo.setAttribute('aSeed', new THREE.BufferAttribute(dS, 4));
  dGeo.setAttribute('aT', new THREE.BufferAttribute(dT, 1));
  dGeo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 14);
  const dustMat = new THREE.ShaderMaterial({
    uniforms: U, vertexShader: DUST_V, fragmentShader: DUST_F,
    transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending
  });
  const dust = new THREE.Points(dGeo, dustMat);
  dust.frustumCulled = false;
  dust.renderOrder = 900;
  group.add(dust);

  const GLOW = glowTexture();

  /* ---- 核心球内点云：中心必须「实」 ----------------------------------------
     参考那团的中心不是洞，是一颗白核加一圈青边，丝从核里穿出去。
     球内按 r² 分布（内密外疏），差速自转，尺寸 0.30R。               */
  const CP = o.corePts | 0;
  const cDir = new Float32Array(CP * 3);
  const cRad = new Float32Array(CP);
  const cCol = new Float32Array(CP * 3);
  const cS = new Float32Array(CP * 4);
  const cPos = new Float32Array(CP * 3);
  for (let i = 0; i < CP; i++) {
    // 均匀球面方向
    const z = rng() * 2 - 1;
    const th = rng() * TAU;
    const rxz = Math.sqrt(Math.max(0, 1 - z * z));
    cDir[i * 3] = Math.cos(th) * rxz;
    cDir[i * 3 + 1] = Math.sin(th) * rxz * 0.84;
    cDir[i * 3 + 2] = z * 0.62;
    cRad[i] = Math.pow(rng(), 0.62);          // r^0.62 → 靠内更密
    // 内暖白、外冷青
    const t = cRad[i];
    cCol[i * 3] = 0.86 - 0.30 * t;
    cCol[i * 3 + 1] = 0.95 - 0.12 * t;
    cCol[i * 3 + 2] = 1.0;
    cS[i * 4] = rng(); cS[i * 4 + 1] = rng(); cS[i * 4 + 2] = rng(); cS[i * 4 + 3] = rng();
  }
  const coreGeo = new THREE.BufferGeometry();
  coreGeo.setAttribute('position', new THREE.BufferAttribute(cPos, 3));
  coreGeo.setAttribute('aDir', new THREE.BufferAttribute(cDir, 3));
  coreGeo.setAttribute('aRad', new THREE.BufferAttribute(cRad, 1));
  coreGeo.setAttribute('aC', new THREE.BufferAttribute(cCol, 3));
  coreGeo.setAttribute('aSeed', new THREE.BufferAttribute(cS, 4));
  coreGeo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 14);
  const coreMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: U.uTime, uExpand: U.uExpand, uBright: U.uBright, uPixel: U.uPixel,
      uFade: U.uFade, uPump: U.uPump, uR: { value: o.radius * 0.28 }
    },
    vertexShader: CORE_V, fragmentShader: CORE_F,
    transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending
  });
  const corePts = new THREE.Points(coreGeo, coreMat);
  corePts.frustumCulled = false;
  corePts.renderOrder = 903;
  group.add(corePts);

  /* ---- 竖直光柱 ---- */
  const beamMat = new THREE.ShaderMaterial({
    uniforms: { uFade: U.uFade, uPump: U.uPump, uT: U.uTime },
    vertexShader: BEAM_V, fragmentShader: BEAM_F,
    transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending
  });
  const beam = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), beamMat);
  beam.scale.set(o.radius * 0.92, o.radius * 3.05, 1);
  beam.position.set(0, 0, 0);
  beam.renderOrder = 902;
  beam.frustumCulled = false;
  group.add(beam);

  /* ---- 核心光晕（两层：紧白 + 松青） ---- */
  const glowIn = new THREE.Sprite(new THREE.SpriteMaterial({
    map: GLOW, color: 0xffffff, transparent: true, opacity: 0.09,
    blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false
  }));
  glowIn.scale.setScalar(o.radius * 0.30);
  glowIn.renderOrder = 904;
  group.add(glowIn);

  const glowOut = new THREE.Sprite(new THREE.SpriteMaterial({
    map: GLOW, color: 0x8fd0ff, transparent: true, opacity: 0.10,
    blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false
  }));
  glowOut.scale.setScalar(o.radius * 1.16);
  glowOut.renderOrder = 899;
  group.add(glowOut);

  /* ---- 脉动不在画面上留任何壳 ----
     上一版这里放了一个 SphereGeometry 光壳，脉动时从 0.55R 推到 2.4R。
     它在屏幕上就是一圈 60% 屏宽的巨大球体轮廓，把整片星云罩进了玻璃球里。
     脉动应该只体现在「星云本身的胀缩与亮度」，不该多出一个物体。 */

  /* ---- 宽丝带主体（照参考项目 E:\<other>\jarvis-console\js\cores\nebula.js 的 ribbonBall 做的）----
     之前所有版本都错在把「一条丝」做成一个极细的 line strip：几十条细线绕同心的环，
     不管怎么压扁都是「一堆发光烂线」。参考那团根本不是线，是**有宽度的带**：
     每条带子由一条闭合曲线沿法向左右各展开半个宽度，形成一条 quad strip，
     片元里靠近带边做羽化（pow(e,5)）、横向叠 70 频的纤维纹、沿弧再叠一层明暗起伏。
     带宽约 0.3R，条数只有 24 条 —— 于是看到的是「十几束布带缠在一起」，不是线球。
     每条带子自带一个随机转轴慢慢自转，缠出来的形态才不僵。                      */
  const RB_V = `
attribute vec2 aUV; attribute vec3 aNrm;
uniform float uFlow, uPh, uAmp, uVib;
varying vec2 vUV;
void main(){
  vec3 p = position + aNrm * sin(aUV.x * 18.85 + uFlow * 1.5 + uPh) * uAmp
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
  float edge = pow(e, 5.0) * 1.1 + 0.14;                       // 带边羽化
  float str = 0.5 + 0.5 * sin(vUV.y * 70.0 + vUV.x * 30.0);    // 横向纤维纹
  float along = 0.25 + 0.75 * pow(0.5 + 0.5 * sin(vUV.x * 12.566 + uFlow * 0.6 + uPh), 2.0);
  vec3 col = mix(uC1, uC2, 0.5 + 0.5 * sin(vUV.x * 6.2832 * 2.0 + uPh));
  gl_FragColor = vec4(col * edge * (0.55 + 0.45 * str) * along * uA * uFade, 1.0);
}`;

  const ribbonGeo = (R, w0, seg) => {
    const q = new THREE.Quaternion().setFromEuler(
      new THREE.Euler(rng() * TAU, rng() * TAU, rng() * TAU));
    const p1 = rng() * TAU, p2 = rng() * TAU, k1 = 2 + ((rng() * 2) | 0);
    const P = [];
    for (let i = 0; i <= seg; i++) {
      const u = i / seg * TAU;
      const rr = R * (1 + 0.14 * Math.sin(3 * u + p1));
      P.push(new THREE.Vector3(Math.cos(u) * rr, R * 0.22 * Math.sin(k1 * u + p2),
                               Math.sin(u) * rr).applyQuaternion(q));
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
      const w = w0 * (0.25 + 0.75 * Math.pow(0.5 + 0.5 * Math.sin(u * TAU * 2 + p1), 1.5));
      for (let s = 0; s < 2; s++) {
        const sg = s ? 0.5 : -0.5, o = i * 2 + s;
        pos[o * 3] = p.x + B.x * w * sg;
        pos[o * 3 + 1] = p.y + B.y * w * sg;
        pos[o * 3 + 2] = p.z + B.z * w * sg;
        uv[o * 2] = u; uv[o * 2 + 1] = s;
        nrm[o * 3] = N.x; nrm[o * 3 + 1] = N.y; nrm[o * 3 + 2] = N.z;
      }
      if (i < seg) { const o = i * 2; idx.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aUV', new THREE.BufferAttribute(uv, 2));
    g.setAttribute('aNrm', new THREE.BufferAttribute(nrm, 3));
    g.setIndex(idx);
    return g;
  };

  // 蓝/金为主，按少爷要求「颜色保留蓝、金」；白只在少数带里做高光尖
  const RB_PAL = [['#d9ecff', '#6fa8ff'], ['#ffffff', '#f4ad63'],
                  ['#9fd4ff', '#ffffff'], ['#f2ab55', '#d9ecff'],
                  ['#7fb2ff', '#e6f2ff'], ['#ffffff', '#8fc4ff']];
  const RIB_N = 12;
  const ribbonG = new THREE.Group();
  const ribbons = [];
  ribbonG.renderOrder = 903;
  for (let i = 0; i < RIB_N; i++) {
    const [c1, c2] = RB_PAL[i % RB_PAL.length];
    const R = o.radius * (0.86 + rng() * 0.36);
    const w0 = o.radius * (0.26 + rng() * 0.20);   // 带宽 0.20~0.36R
    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uFlow: { value: 0 },
        uPh: { value: rng() * TAU },
        uAmp: { value: 0.10 + rng() * 0.10 },
        uVib: { value: 0 },
        uC1: { value: new THREE.Color(c1) },
        uC2: { value: new THREE.Color(c2) },
        uA: { value: 0.26 * (0.7 + rng() * 0.6) },
        uFade: { value: 0 }
      },
      vertexShader: RB_V, fragmentShader: RB_F,
      transparent: true, depthWrite: false, depthTest: false,
      side: THREE.DoubleSide, blending: THREE.AdditiveBlending
    });
    const m = new THREE.Mesh(ribbonGeo(R, w0, 200), mat);
    m.frustumCulled = false;
    m.renderOrder = 903;
    m.userData.ax = new THREE.Vector3(rng() - 0.5, rng() - 0.5, rng() - 0.5).normalize();
    m.userData.sp = (0.05 + rng() * 0.12) * (rng() < 0.5 ? -1 : 1);
    m.userData.q0 = m.quaternion.clone();
    ribbons.push(m);
    ribbonG.add(m);
  }
  // 横向压扁：参考那团是横躺的一坨，不是球
  ribbonG.scale.set(1.0, 0.62, 1.0);
  group.add(ribbonG);
  ribbonG.visible = false;   // 宽绸带实验关掉：随机朝向那版会互相穿插、胀缩时撕裂

  /* ---- 星尘背景 ---- */
  const bgN = o.bgStars;
  const bgGeo = new THREE.BufferGeometry();
  const bgPos = new Float32Array(bgN * 3);
  for (let i = 0; i < bgN; i++) {
    const a = rng() * TAU;
    const r = 9 + Math.abs(rng() * 2 - 1) * 16;
    bgPos[i * 3] = Math.cos(a) * r;
    bgPos[i * 3 + 1] = (rng() * 2 - 1) * 9;
    bgPos[i * 3 + 2] = Math.sin(a) * r - 6;
  }
  bgGeo.setAttribute('position', new THREE.BufferAttribute(bgPos, 3));
  const bgSt = new THREE.Points(bgGeo, new THREE.PointsMaterial({
    color: 0x9fd4ff, size: 0.075, sizeAttenuation: true, map: GLOW,
    transparent: true, opacity: 0.32, depthWrite: false, blending: THREE.AdditiveBlending
  }));
  bgSt.frustumCulled = false;
  scene.add(bgSt);

  /* ---- 交互：拖拽旋转 + 惯性，悬停时整团轻微响应 ---- */
  let dragging = false, px = 0, py = 0, vx = 0, vy = 0, hover = 0, hoverT = 0;
  function onDown(ev) {
    dragging = true; px = ev.clientX; py = ev.clientY; vx = vy = 0;
    try { canvas.setPointerCapture(ev.pointerId); } catch (e) {}
    try { if (window.SFX && window.SFX.tap) window.SFX.tap(); } catch (e) {}
  }
  function onMove(ev) {
    if (!dragging) return;
    const dx = ev.clientX - px, dy = ev.clientY - py;
    px = ev.clientX; py = ev.clientY;
    vy += dx * 0.0012; vx += dy * 0.0012;
    group.rotation.y += dx * 0.0042;
    group.rotation.x += dy * 0.0042;
  }
  function onUp() { dragging = false; }
  function onHover(ev) {
    const nx = (ev.clientX / (W() || 1)) * 2 - 1;
    const ny = (ev.clientY / (H() || 1)) * 2 - 1;
    hoverT = 0.10;
    hover = 0.10;
    canvas.style.setProperty('--hx', nx.toFixed(3));
    canvas.style.setProperty('--hy', ny.toFixed(3));
  }
  canvas.addEventListener('pointerdown', onDown);
  window.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', onUp);
  canvas.addEventListener('pointermove', onHover);
  canvas.addEventListener('pointerleave', function () { hover = 0; });
  canvas.addEventListener('wheel', (ev) => {
    ev.preventDefault();
    camera.position.z = Math.max(4.2, Math.min(15, camera.position.z + (ev.deltaY > 0 ? 0.3 : -0.3)));
  }, { passive: false });

  function resize() {
    const w = W(), h = H();
    renderer.setSize(w, h, false);
    if (composer) composer.setSize(w, h);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    U.uPixel.value = renderer.getPixelRatio();
    pxScale = (h / 900.0) * renderer.getPixelRatio();
  }
  let pxScale = 1.0;
  resize();

  /* ---- 主循环 ---- */
  let t = 0, last = 0, raf = 0, disposed = false;
  let fade = 0, energy = 0, targetEnergy = 0;
  let pulseT = 0;            // 语音心跳包络 1→0
  let disperseT = -1;        // 退场 0→1
  let heldPr = null;
  let quality = 1, slow = 0, fast = 0;

  function applyQuality() {
    const pr = Math.min(window.devicePixelRatio || 1, 1.5) * quality;
    renderer.setPixelRatio(pr);
    if (composer && composer.setPixelRatio) composer.setPixelRatio(pr);
    if (composer) composer.setSize(W(), H());
    resize();
  }
  function adapt(dt) {
    if (!o.adaptive) return;
    if (dt > 0.034) { slow++; fast = 0; } else if (dt < 0.020) { fast++; slow = 0; }
    if (slow >= 45 && quality > 0.78) { quality = quality > 0.9 ? 0.84 : 0.78; slow = 0; applyQuality(); }
    else if (fast >= 360 && quality < 1) { quality = quality < 0.9 ? 0.9 : 1; fast = 0; applyQuality(); }
  }

  /* 呼吸 + 心跳：真实播放与逐帧导出共用同一套公式。
     导出以前就是死在「renderAt 把 pump 钉成常数」这一步。 */
  function envelope(tt) {
    const breath = 0.5 + 0.5 * Math.sin(tt * 0.74);
    const beat = Math.pow(0.5 + 0.5 * Math.sin(tt * 0.74 - 1.35), 7.0);
    return Math.min(1.25, breath * 0.46 + beat * 0.62);
  }

  let speaking = false, speakEnv = 0;
  const tmpQ = new THREE.Quaternion();

  function applyDynamic(tt, fadeAll, pump) {
    // 整体胀缩：以前泵只推 shader 的 uExpand（十个百分点），屏幕上看不出来。
    // 现在直接改 group 的缩放，一次心跳整体撑开一成，外围丝也跟着往外拱，
    // 才是「心脏收一下」的观感。横向 1.14 / 竖向 0.86 让这团是宽扁的，
    // 参考 A 片那团星云就是横向铺开、上下压得薄的一层毛丝。
    // 扩张幅度收回来：上一版一次心跳整团撑开 17%，看着像在「鼓气球」，很丑。
    // 参考片里的律动其实很克制 —— 体积只浮一点点，张力全在丝被拉开的那一下。
    // 横向也不再硬拉 1.14，回到 1.04，接近圆的扁盘。
    const gs = 1.0 + pump * 0.006;
    group.scale.set(1.04 * gs, 0.94 * gs, 0.97 * gs);
    U.uTime.value = tt;
    U.uPhase.value = tt * U.uSpeed.value;
    U.uFade.value = fadeAll;
    U.uPump.value = pump;
    U.uBright.value = 0.52 + pump * 0.20;
    U.uExpand.value = 1.0 + pump * 0.045;
    U.uVib.value = Math.max(energy, pump * 0.35);

    corePts.scale.setScalar(1.0 + pump * 0.06);
    glowIn.material.opacity = (0.26 + pump * 0.30) * fadeAll;
    glowIn.scale.setScalar(o.radius * (0.38 + pump * 0.22));
    glowOut.material.opacity = (0.16 + pump * 0.14) * fadeAll;
    glowOut.scale.setScalar(o.radius * (1.16 + pump * 0.40));
    beam.material.uniforms.uFade.value = fadeAll;
    beam.material.uniforms.uPump.value = pump;

    // 丝带：说话时带宽和小幅位移都涨一点，就是「按音节涌动」的那种律动，
    // 不是整团炸开。每条带子按自己的轴转，缠出来的形态一直在变。
    tmpQ.setFromAxisAngle(new THREE.Vector3(0, 0, 1), 0);
    for (const rb of ribbons) {
      const u = rb.material.uniforms;
      u.uFlow.value = tt;
      u.uFade.value = fadeAll;
      u.uAmp.value = 0.085 + pump * 0.14;
      u.uVib.value = Math.max(energy, pump * 0.28);
      rb.quaternion.copy(rb.userData.q0)
        .premultiply(tmpQ.setFromAxisAngle(rb.userData.ax, rb.userData.sp * tt));
    }
    ribbonG.scale.setScalar(1.0 + pump * 0.020);
    ribbonG.scale.y *= 0.62;

    if (bloom) bloom.strength = o.bloomStrength + pump * 0.16;
  }

  function tick(now) {
    if (disposed) return;
    raf = requestAnimationFrame(tick);

    const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
    last = now; t += dt;
    adapt(dt);

    energy += (targetEnergy - energy) * Math.min(1, dt * 6);
    // 一次「心跳」0.85 秒走完：起得快、收得慢，像脉搏而不是缓呼吸
    if (pulseT > 0) pulseT = Math.max(0, pulseT - dt * 1.55);
    if (disperseT >= 0 && disperseT < 1) disperseT = Math.min(1, disperseT + dt * 0.38);  // 2.6 秒
    fade += (1 - fade) * Math.min(1, dt / 1.1);

    if (!dragging) {
      group.rotation.y += vy * (dt * 60);
      group.rotation.x += vx * (dt * 60);
      const damp = Math.pow(0.94, dt * 60);
      vy *= damp; vx *= damp;
    }
    group.rotation.x = Math.max(-1.05, Math.min(1.05, group.rotation.x));
    // 悬停：整团往指针方向轻微偏移，观感是「它有反应」
    group.position.x = o.offsetX + hoverX;
    group.position.y = o.offsetY + hoverY;
    if (hover > 0) hover = Math.max(0, hover - dt * 0.55);
    hoverX += (hover * 0.10 - hoverX) * Math.min(1, dt * 4);
    hoverY += (-hover * 0.06 - hoverY) * Math.min(1, dt * 4);

    const dOut = Math.max(0, disperseT);
    const fadeAll = (heldPr !== null ? 1 : fade) * (1 - dOut * 0.92);
    const pulseEnv = pulseT > 0 ? Math.pow(Math.sin(pulseT * Math.PI), 0.5) : 0;
    // 说话时的律动：不是「点一下就炸开」，是开口的那几秒里一直轻轻起伏，
    // 像一直在换气。不说话就回到只有背景呼吸 + 缓慢自转。
    speakEnv += ((speaking ? 1 : 0) - speakEnv) * Math.min(1, dt * 3.2);
    const speakWave = speakEnv * (0.42 + 0.58 * Math.sin(t * 3.4));
    // 心跳的幅度要压过背景呼吸，否则一句语音说完看不出它「胀过」
    // 心跳：一次脉搏要像心脏收缩 —— 起得快、落得干净，不能拖成一段缓慢的淡入淡出。
    // pulseT 衰减 1.05/s 时，整次心跳拖到近一秒，跟背景呼吸糊在一起就看不出来了。
    // 现在阻尼提到 1.45/s（约 0.55 秒走完），峰值也抬高一档，胀缩才有「砰」一下的反馈。
    const pump = Math.min(1.15, envelope(t) * 0.26 + speakWave * 0.58 + pulseEnv * 0.16 + energy * 0.08);

    applyDynamic(t, fadeAll, pump);

    /* 退场：外壳向外飘、核心缩回去，不做整层淡出 */
    if (dOut > 0) {
      const out = 1 + dOut * 1.10;
      fibers.scale.setScalar(out);
      dust.scale.setScalar(out);
      corePts.scale.setScalar(1 - dOut * 0.55);
      beam.scale.y = o.radius * 3.05 * (1 - dOut * 0.7);
    } else {
      fibers.scale.setScalar(1);
      dust.scale.setScalar(1);
      corePts.scale.setScalar(1.0 + pump * 0.06);
      beam.scale.y = o.radius * 3.05;
    }

    renderFrame();
  }
  let hoverX = 0, hoverY = 0;

  raf = requestAnimationFrame(tick);
  let ro = null;
  if (window.ResizeObserver) {
    try { ro = new ResizeObserver(resize); ro.observe(canvas); } catch (e) {}
  } else {
    window.addEventListener('resize', resize);
  }

  return {
    group, camera, scene, renderer,
    get composer() { return composer; },
    get bloom() { return bloom; },
    setEnergy(v) { targetEnergy = Math.max(0, Math.min(1, v || 0)); },
    /** 开口一次 → 一次心跳：整团胀一下、亮度抬一档、核心收紧。不留任何壳体 */
    pulse(s) {
      pulseT = Math.max(pulseT, Math.min(1, s == null ? 1 : s));
    },
    /** 说话开关：true 期间一直有轻微的律动起伏，false 之后回到静默自转 */
    speak(on) { speaking = !!on; },
    fadeIn() { fade = 0; },
    /** 退场改成缓慢飘散，不再瞬间消失 */
    disperse() { disperseT = 0; },
    resetDisperse() { disperseT = -1; },
    info() {
      return {
        ribbons: NR, seg: SEGV, verts: n, core: CP, radius: o.radius,
        bloom: [o.bloomStrength, o.bloomRadius, o.bloomThreshold]
      };
    },
    /** 逐帧导出：这里必须自己算呼吸，否则成片里星云是静的 */
    renderAt(p) {
      p = Math.max(0, Math.min(1, p || 0));
      heldPr = p;
      const tt = p * 14;
      const pump = envelope(tt);
      group.rotation.set(0.10, -0.26 * p + 0.04, 0.0);
      fibers.scale.setScalar(1);
      dust.scale.setScalar(1);
      beam.scale.set(o.radius * 0.92, o.radius * 3.05, 1);
      applyDynamic(tt, Math.min(1, p * 5 + 0.12), pump);
      resize();
      renderFrame();
    },
    freeze() {
      disposed = true;
      if (raf) cancelAnimationFrame(raf);
    },
    dispose() {
      disposed = true;
      if (raf) cancelAnimationFrame(raf);
      try { ro && ro.disconnect(); } catch (e) {}
      canvas.removeEventListener('pointerdown', onDown);
      canvas.removeEventListener('pointermove', onHover);
      canvas.removeEventListener('pointerleave', onHover);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      fibGeo.dispose(); dGeo.dispose(); bgGeo.dispose(); coreGeo.dispose();
      fibMat.dispose(); dustMat.dispose(); coreMat.dispose(); beamMat.dispose();
      beam.geometry.dispose();
      renderer.dispose();
    }
  };
}

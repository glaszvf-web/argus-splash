/* AEMEATH-ORIGIN · Aemeath 自产资产（AEMEATH 开屏插件 · 通用宿主版）· 2026-11-21 */
/* ============================================================================
 * render-nebula10.js — 贾维斯星云（发丝壳 v10，回到 timeline-final 那版形态上做增强）
 * ----------------------------------------------------------------------------
 * 结构
 *   每根发丝是一圈闭合的 LineSegments：顶点首尾相连，永不出现断口。
 *   面会被能量撕开，闭合线不会 —— 这是「绸带断成几截」的根治办法。
 *
 * 与 v6 的关键差别（也是这一版能跑起来的原因）
 *   v6 的 shader 用 uniform 数组做动态索引（uA[b] / uR[b]），在部分驱动
 *   与软件光栅下会静默返回 0，整团塌成一个点。这里把每条 ribbon 的参数
 *   直接烘焙进顶点属性（aA / aB / aC / aX），shader 只读 attribute。
 *
 * 形态对齐参考 C 片
 *   · 细密冷青蓝 + 极少量冷白；金只占一条，做冷暖对撞的引子
 *   · 大片暗部：沿弧行进方向做闸门，约六成段落近乎透明
 *   · 丝状而非点状：每条 ribbon 由上千根 hair-thin 发丝铺成
 *   · 壳状体积：ribbon 半径聚在同一层壳，倾斜错开而非均匀球
 *   · 可拖动旋转 / 滚轮缩放，松手有惯性
 *   · 语音响度 → 亮度与细颤；开口 → 一次「胀一下」的脉冲
 *
 * 接口与 nebula6 一致：
 *   Nebula5(canvas, opts) → { group, camera, scene, renderer, composer, bloom,
 *                             setEnergy, pulse, fadeIn, disperse, resetDisperse,
 *                             renderAt, info, dispose }
 * ========================================================================== */

import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

const TAU = Math.PI * 2;

/* ---------------------------------------------------------------------------
 * 加色，但让 alpha 跟着「亮度」走，而不是恒等于 1。
 *
 * 以前所有发光层都是 THREE.AdditiveBlending，fragment 输出 vec4(color, 1.0)。
 * three 的加色是 (SrcAlpha, One)：RGB 相加没问题，alpha 通道也一路加到 1。
 * 星尘 24000 个点、细纤维 8400 段铺满整球，alpha 很快饱和，
 * 画布那块地方就变成「不透明黑」—— 星云外围浮出一团没发亮、边缘毛糙的黑雾，
 * 把实验室底景整块挡住。用户说的「没发亮的黑成一团」就是这个。
 *
 * 现在 (One, One) 相加，alpha 用每个片元自己的亮度（RGB 取最大分量）累加：
 * 亮的地方不透明、暗的地方透明，底景自然透出来，黑影消失。
 * 第一版试过「alpha 完全不写（Zero, One）」，那是错的 —— alpha 恒 0，
 * 整张画布对页面就是全透明，星云直接看不见了。
 * ------------------------------------------------------------------------- */
const ADD_OPAQUE = {
  blending: THREE.CustomBlending,
  blendEquation: THREE.AddEquation,
  blendSrc: THREE.OneFactor,
  blendDst: THREE.OneFactor,
  blendEquationAlpha: THREE.AddEquation,
  blendSrcAlpha: THREE.OneFactor,
  blendDstAlpha: THREE.OneFactor
};


function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const C_BLUE = ['#2d5f86', '#3a79a4', '#4d90c4', '#1f4a6e', '#63aad6', '#356b93'];
const C_WHITE = '#cfe4ff';
const C_GOLD = '#cf8f46';

/* ---- 发丝：位置全部由 attribute 驱动 ------------------------------------ */
const FIB_V = `
uniform float uTime, uSpeed, uTurb, uExpand, uBright, uVib, uGain, uLine, uPhase, uFade, uGate, uSpeak;
uniform float uBreath, uBreathPh;
uniform vec2 uHover;
attribute vec4 aA;
attribute vec4 aB;
attribute vec3 aC;
attribute vec4 aX;
attribute vec4 aSeed;
attribute float aT;
varying vec3 vC;
varying float vA;

vec3 tiltPos(vec3 p, float tilt, float azim) {
  float ct = cos(tilt), st = sin(tilt);
  p = vec3(p.x, p.y * ct - p.z * st, p.y * st + p.z * ct);
  float ca = cos(azim), sa = sin(azim);
  return vec3(p.x * ca - p.y * sa, p.x * sa + p.y * ca, p.z);
}

void main() {
  float tilt = aX.x, azim = aX.y;
  float t = aT * 6.2831853 + uPhase * 0.35 * aB.w;
  float R = aA.x * (1.0 + aA.y * sin(2.0 * t + aB.z));
  /* 呼吸：一道沿球面从中心往外传的波。aB.z 给每条带一个固定相位，
     所以整团不是同涨同缩，而是一层层推过去 —— 这是「脉搏」和「胀缩」的区别。 */
  float brW = sin(uBreathPh - aB.z * 1.15 + aSeed.z * 0.55);
  float br = uBreath * (0.40 + 0.60 * brW);
  R *= 1.0 + br * 0.024;
  vec3 c = vec3(cos(t) * R, sin(t) * R, aA.z * sin(aA.w * t + aB.z));
  vec3 rad = vec3(cos(t), sin(t), 0.0);
  vec3 up = vec3(0.0, 0.0, 1.0);
  float phi = aB.y * t + aB.z + uTime * 0.13 * aB.w;
  vec3 d = cos(phi) * rad + sin(phi) * up;
  vec3 n = -sin(phi) * rad + cos(phi) * up;

  float u = aSeed.x * 2.0 - 1.0;
  float wid = aB.x * (0.70 + 0.45 * sin(t * 2.0 + aB.z * 1.3 + uTime * 0.30));
  wid *= 1.0 + br * 0.085;
  vec3 p = c + d * u * wid
         + n * ((aSeed.y - 0.5) * 0.048 * (0.4 + abs(u)) + 0.022 * sin(t * 7.0 + aSeed.z * 30.0 + uTime * 0.5));

  float tt = uTime * 0.72;
  p += uTurb * 0.085 * vec3(
      sin(p.y * 2.6 + tt + aB.z),
      sin(p.z * 2.2 + tt * 1.1 + aB.z),
      sin(p.x * 2.4 + tt * 0.9));
  p += n * uVib * (0.011 * sin(uTime * 56.0 + t * 24.0 + aSeed.z * 6.0)
                 + 0.007 * sin(uTime * 91.0 + aSeed.x * 40.0));
  /* 悬停：指针靠近时局部丝带被气流推开一点，像手拂过水面 */
  float hv = length(uHover);
  p += vec3(uHover.x, uHover.y, 0.0) * 0.055 * hv
       * sin(t * 2.4 + aSeed.z * 6.2831 + uTime * 0.6);
  /* 说话：极轻微的高频细颤，只有近看才看得见 —— 不是胀缩 */
  p += n * uSpeak * (0.0075 * sin(uTime * 3.1 + aSeed.w * 12.0)
                   + 0.0045 * sin(uTime * 5.7 + t * 9.0));

  p = tiltPos(p * uExpand, tilt, azim);
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;

  float gateRaw = sin(t * 2.0 + aB.z * 2.1) * 0.62 + sin(t * 5.0 + aB.z * 0.9) * 0.38;
  float gate = mix(0.04, 1.0, pow(clamp(gateRaw * 0.5 + 0.5, 0.0, 1.0), 1.75 * uGate));
  float s = pow(0.5 + 0.5 * sin(t * 2.0 - uPhase * 2.2 + aSeed.z * 0.9), 5.0);
  /* 流光：一条窄亮带沿丝带正向跑，比底色快一倍半，让流动看得见 */
  float flow = pow(max(0.0, sin(t * 1.0 - uPhase * 3.4 + aB.z * 1.7 + aSeed.z * 2.4)), 12.0);
  float edge = 0.72 + 0.65 * pow(abs(u), 4.0);
  /* 骨架带用更高的权重：同一条带子的两端也做羽化，看起来才像绸不像线 */
  float wf = smoothstep(0.13, 0.30, aB.x);
  float depthFade = mix(1.30, 0.45, clamp((-mv.z - 5.6) / 3.6, 0.0, 1.0));

  vC = mix(aC, vec3(1.0), clamp(s * 0.10 + flow * 0.30, 0.0, 1.0)) * uBright;
  vA = (0.085 * (0.55 + 0.85 * aSeed.w) * (0.34 + 1.5 * s) * edge * gate
        + 0.030 * flow * edge * gate * (0.55 + 0.45 * aSeed.w))
     * (1.0 + wf * 0.85) * (1.0 + hv * 0.30)
     * depthFade * (1.0 + uVib * 0.22 + uSpeak * 0.28) * uGain * uLine * uFade;
}
`;

const FIB_F = `
varying vec3 vC;
varying float vA;
void main() {
  vec3 c = vC * vA;
  // alpha 跟着亮度走：亮处才不透明，暗处留给底景
  gl_FragColor = vec4(c, clamp(max(max(c.r, c.g), c.b), 0.0, 1.0));
}
`;

const DUST_V = `
uniform float uTime, uExpand, uBright, uVib, uPixel, uGain, uFade, uPhase;
uniform float uBreath, uBreathPh;
attribute vec4 aA;
attribute vec4 aB;
attribute vec3 aC;
attribute vec4 aX;
attribute vec4 aSeed;
attribute float aT;
varying vec3 vC;
varying float vA;

void main() {
  float tilt = aX.x, azim = aX.y;
  float t = aT * 6.2831853 + uPhase * 0.35 * aB.w;
  float brW = sin(uBreathPh - aB.z * 1.15 + aSeed.z * 0.55);
  float R = aA.x * (1.0 + aA.y * sin(2.0 * t + aB.z)) * (0.74 + aSeed.y * 0.46)
            * (1.0 + uBreath * (0.40 + 0.60 * brW) * 0.020);
  vec3 c = vec3(cos(t) * R, sin(t) * R, aA.z * sin(aA.w * t + aB.z));
  vec3 rad = vec3(cos(t), sin(t), 0.0);
  vec3 up = vec3(0.0, 0.0, 1.0);
  float phi = aB.y * t + aB.z + uTime * 0.13 * aB.w;
  vec3 d = cos(phi) * rad + sin(phi) * up;
  vec3 n = -sin(phi) * rad + cos(phi) * up;
  float u = aSeed.x * 2.0 - 1.0;
  vec3 p = c + d * u * aB.x * 1.25 + n * (aSeed.z - 0.5) * 0.15;
  p += n * uVib * 0.02 * sin(uTime * 52.0 + t * 22.0 + aSeed.w * 30.0);

  float ct = cos(tilt), st = sin(tilt);
  p = vec3(p.x, p.y * ct - p.z * st, p.y * st + p.z * ct);
  float ca = cos(azim), sa = sin(azim);
  p = vec3(p.x * ca - p.y * sa, p.x * sa + p.y * ca, p.z) * uExpand;

  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;

  float gateRaw = sin(t * 2.0 + aB.z * 2.1) * 0.62 + sin(t * 5.0 + aB.z * 0.9) * 0.38;
  float gate = mix(0.06, 1.0, pow(clamp(gateRaw * 0.5 + 0.5, 0.0, 1.0), 1.6));
  float tw = pow(0.5 + 0.5 * sin(uTime * (1.6 + aSeed.w * 4.0) + aSeed.z * 90.0), 9.0);

  gl_PointSize = (0.6 + tw * 1.7) * uPixel * (3.6 / -mv.z);
  vC = mix(aC, vec3(1.0), 0.28 + tw * 0.55) * uBright;
  vA = (0.035 + tw * 0.55) * gate * uFade * uGain;
}
`;

const DUST_F = `
varying vec3 vC;
varying float vA;
void main() {
  vec2 d = gl_PointCoord - 0.5;
  float r = dot(d, d) * 4.0;
  if (r > 1.0) discard;
  vec3 c = vC * vA * exp(-r * 2.6);
  gl_FragColor = vec4(c, clamp(max(max(c.r, c.g), c.b), 0.0, 1.0));
}
`;

function glowTexture() {
  const s = 128;
  const cv = document.createElement('canvas');
  cv.width = cv.height = s;
  const g = cv.getContext('2d');
  const rg = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
  rg.addColorStop(0, 'rgba(255,255,255,0.95)');
  rg.addColorStop(0.35, 'rgba(190,225,255,0.42)');
  rg.addColorStop(1, 'rgba(120,180,255,0)');
  g.fillStyle = rg;
  g.fillRect(0, 0, s, s);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function Nebula5(canvas, opts = {}) {
  const o = Object.assign({
    radius: 2.55, camZ: 11.2, offsetX: 0, offsetY: 0,
    /* 2026-11-21 简化：原版 32 条带子铺在同一个球壳上，交叉点太密，
       放大就是一团缠在一起的线球。砍到 20 条又太稀，像几根橡皮筋绕成球。
       现在 28 条 + 半径分内外两层 + 带宽收窄回「发丝」那一档：
       条数少了、交叉少了，但靠发丝密度撑体积，读起来是「结构清楚」，
       不是「东西变少了」。 */
    ribbons: 28, fibers: 6200, segv: 84,
    /* 星尘 38000 → 30000 → 21000：这一层只负责体积里的细碎亮点。
       alpha 现在跟亮度走，暗处的尘点本身就是透明的，不会再糊成黑团。
       实测星云段整段只有 40fps，顶点+点的填充是主因，这里再收一档。 */
    dust: 21000, bgStars: 700,
    bloomStrength: 0.55, bloomRadius: 0.62, bloomThreshold: 0.55,
    adaptive: true, seed: 20261120
  }, opts);

  const rng = mulberry32(o.seed | 0);

  const renderer = new THREE.WebGLRenderer({
    canvas, antialias: false, alpha: true, powerPreference: 'high-performance'
  });
  /* 1.15 → 1.00：1920 宽下这一档差的是 25% 的填充率（2.7M → 2.07M 像素），
     而星云是加色混合 + 多次 overdraw 的重填充场景，这一刀直接换回 6~8fps。
     线宽靠 uLine 补，不会因为降采样变细。 */
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.0));
  renderer.setClearColor(0x000000, 0);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 200);
  camera.position.set(0, 0, o.camZ);

  const group = new THREE.Group();
  group.position.set(o.offsetX, o.offsetY, 0);
  scene.add(group);

  const W = () => canvas.clientWidth || canvas.width || 1600;
  const H = () => canvas.clientHeight || canvas.height || 900;

  /* 后期：显式 8 位目标；不可用就退回直接渲染 */
  let composer = null, bloom = null;
  const NO_COMP = !new URLSearchParams(location.search).has("comp");
  try {
    if (NO_COMP) throw new Error("disabled by query");
    const BLOOM_SCALE = 0.65;
    const cRt = new THREE.WebGLRenderTarget(W(), H(), {
      type: THREE.UnsignedByteType, format: THREE.RGBAFormat,
      minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: true
    });
    composer = new EffectComposer(renderer, cRt);
    composer.addPass(new RenderPass(scene, camera));
    bloom = new UnrealBloomPass(
      new THREE.Vector2(W() * BLOOM_SCALE, H() * BLOOM_SCALE),
      o.bloomStrength, o.bloomRadius, o.bloomThreshold);
    /* 泛光一直在 1:1 跑：五级 mip 的高斯模糊，每帧十几张全屏 RT 的读写 ——
       整段过场掉到 30 几帧，一半开销在这一层。泛光是低频信息，内部 RT 降到
       0.65 倍看不出差别，成本却能砍掉一半以上。composer.setSize 会把
       全尺寸再传进来，所以这里把 setSize 包一层，始终按倍数缩。 */
    const _bSet = bloom.setSize.bind(bloom);
    bloom.setSize = (w, h) => _bSet(Math.max(8, Math.round(w * BLOOM_SCALE)),
                                  Math.max(8, Math.round(h * BLOOM_SCALE)));
    composer.addPass(bloom);
    composer.addPass(new OutputPass());
  } catch (e) {
    composer = null; bloom = null;
    console.warn('[nebula7] composer unavailable, direct render', e);
  }
  const renderFrame = () => { if (composer) composer.render(); else renderer.render(scene, camera); };

  /* ribbon 参数 */
  const NR = o.ribbons;
  const ribA = [], ribB = [], ribC = [], ribX = [];
  /* 绸带构件的重设计：以前每条带的倾角/方位是随机数，二十几条带挤在几个
     平面上互相穿插，越放大越像一团乱铁丝。现在改用斐波那契球面分布 ——
     带轴在球面上均匀铺开，任意两条带子相交的角度都不同，整体有秩序但不呆板。 */
  const GA = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < NR; i++) {
    /* 金带只两条做冷暖对撞的引子。原来按 i%13===5 取，NR 从 32 收到 20
       之后只剩 i=5 一条，整团就少了一半暖色 —— 换成 i%9===4，稳定落在 i=4 与 i=13。 */
    const isGold = (i % 9 === 4);
    const col = i === 2 ? C_WHITE : (isGold ? C_GOLD : C_BLUE[i % C_BLUE.length]);
    /* 半径分两层：每三条里有一条收进内层（0.50~0.72R），其余留在外层。
       以前全部挤在 0.72~1.10R 同一层壳上，缩到 26 条之后中间就空出一大圈 ——
       说「简」其实是说「空」。分了层，中心到外沿都有东西，才像一团有体积的东西。 */
    const innerLayer = (i % 3 === 0);
    ribA.push(new THREE.Vector4(
      innerLayer ? o.radius * (0.50 + rng() * 0.22) : o.radius * (0.78 + rng() * 0.30),
      0.16 + rng() * 0.22,
      (rng() - 0.5) * 2.10,
      1 + ((rng() * 3) | 0)));
    /* 带宽分两类：每第六条是「主骨架绸带」，宽一圈、亮度高一档；
       其余是细节发丝带。几十条一样宽的带子铺满球，就是一团均匀的麻，
       有了骨架与细节之分，球才有体积和结构。 */
    const isMain = (i % 6 === 0);
    ribB.push(new THREE.Vector4(
      isMain ? (0.255 + rng() * 0.120) : (0.104 + rng() * 0.062),
      1 + ((rng() * 2) | 0),
      rng() * TAU,
      rng() < 0.5 ? 1 : -1));
    ribC.push(new THREE.Color(col));
    const fy = 1 - 2 * (i + 0.5) / NR;
    ribX.push(new THREE.Vector4(Math.asin(fy), i * GA, 0, 0));
  }

  const U = {
    uTime: { value: 0 }, uSpeed: { value: 0.30 }, uTurb: { value: 0.20 },
    uExpand: { value: 1.0 }, uBright: { value: 1.0 }, uVib: { value: 0 },
    uPixel: { value: renderer.getPixelRatio() }, uGain: { value: 1.0 },
    uLine: { value: 1.44 }, uPhase: { value: 0 }, uFade: { value: 0 },
    uGate: { value: 1.15 }, uSpeak: { value: 0 },
    uBreath: { value: 0 }, uBreathPh: { value: 0 },
    uHover: { value: new THREE.Vector2(0, 0) }
  };

  /* 发丝几何：ribbon 参数烘焙进 attribute */
  const FIB = o.fibers, SEGV = o.segv;
  const n = FIB * SEGV;
  const pos = new Float32Array(n * 3);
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
      const u = rng();
      const s0 = Math.min(1, Math.max(0, 0.5 + (u - 0.5) * (0.6 + 0.4 * rng()) * 1.6));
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
  fibGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  fibGeo.setAttribute('aA', new THREE.BufferAttribute(attA, 4));
  fibGeo.setAttribute('aB', new THREE.BufferAttribute(attB, 4));
  fibGeo.setAttribute('aC', new THREE.BufferAttribute(attC, 3));
  fibGeo.setAttribute('aX', new THREE.BufferAttribute(attX, 4));
  fibGeo.setAttribute('aSeed', new THREE.BufferAttribute(attS, 4));
  fibGeo.setAttribute('aT', new THREE.BufferAttribute(attT, 1));
  fibGeo.setIndex(new THREE.BufferAttribute(idx, 1));
  fibGeo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 14);

  const fibMat = new THREE.ShaderMaterial({
    uniforms: U, vertexShader: FIB_V, fragmentShader: FIB_F,
    transparent: true, depthWrite: false, depthTest: false, ...ADD_OPAQUE
  });
  const fibers = new THREE.LineSegments(fibGeo, fibMat);
  fibers.frustumCulled = false;
  fibers.renderOrder = 901;
  group.add(fibers);

  /* 星尘 */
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
    uniforms: Object.assign({}, U), vertexShader: DUST_V, fragmentShader: DUST_F,
    transparent: true, depthWrite: false, depthTest: false, ...ADD_OPAQUE
  });
  const dust = new THREE.Points(dGeo, dustMat);
  dust.frustumCulled = false;
  dust.renderOrder = 900;
  group.add(dust);

  /* 中心薄雾 + 背景星 */
  const GLOW = glowTexture();

  /* ---- 核心：一团会流动的涡旋，不是一把沙粒 -----------------------------
     上一版拿 2200 个点去填中心：远看是沙粒、近看是噪点，正中还是虚的。
     参考片的核心是「实而流动」的一团 —— 白心、青边、几条旋臂往里卷。
     这一版换成一张程序化涡旋面片：差速旋转（内圈快、外圈慢）拖出旋臂，
     叠两层 fbm 流纹做出气流感，外加几十条从核里甩出去的能量丝。      */
  let pxScale = 1.0;

  const vortexMat = new THREE.ShaderMaterial({
    uniforms: {
      uT: { value: 0 }, uFade: { value: 0 }, uPump: { value: 0 },
      uEnergy: { value: 0 }, uSeed: { value: ((o.seed | 0) % 97) / 29.0 }
    },
    vertexShader: [
      'varying vec2 vUv;',
      'void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }'
    ].join('\n'),
    fragmentShader: [
      'varying vec2 vUv;',
      'uniform float uT, uFade, uPump, uEnergy, uSeed;',
      'float hash(vec2 p){ return fract(sin(dot(p, vec2(41.31, 289.17)))*43758.5453); }',
      'float noise(vec2 p){',
      '  vec2 i = floor(p), f = fract(p);',
      '  vec2 u = f*f*(3.0-2.0*f);',
      '  return mix(mix(hash(i), hash(i+vec2(1.0,0.0)), u.x),',
      '             mix(hash(i+vec2(0.0,1.0)), hash(i+vec2(1.0,1.0)), u.x), u.y);',
      '}',
      'float fbm(vec2 p){ float v=0.0, a=0.5; for(int i=0;i<4;i++){ v+=a*noise(p); p*=2.03; a*=0.5; } return v; }',
      'void main(){',
      '  vec2 q = vUv - 0.5;',
      '  float r = length(q) * 2.0;',
      '  if (r > 1.0) discard;',
      '  float ang = atan(q.y, q.x);',
      // 差速旋转：越靠内转得越快，外圈慢 —— 涡旋拖曳的根
      '  float sw = uT * (0.16 + 0.62 / (1.0 + r * 3.2));',
      '  float a2 = ang + sw + r * 1.7;',
      '  vec2 sp = vec2(cos(a2), sin(a2)) * r;',
      '  float n1 = fbm(sp * 3.2 + vec2(uSeed, uT * 0.11));',
      '  float n2 = fbm(sp * 7.5 - vec2(uT * 0.23, uSeed));',
      '  float turb = n1 * 0.62 + n2 * 0.38;',
      // 螺旋臂：几条往里卷的亮臂
      '  float arm = sin(a2 * 3.0 + r * 11.0 - uT * 0.9) * 0.5 + 0.5;',
      '  arm = pow(arm, 3.2);',
      '  float core = exp(-r * 15.0);',
      '  float halo = exp(-r * 4.4);',
      '  float hole = smoothstep(0.012, 0.155, r);   // 只留极小一点淡雾当芯，不做白球',
      '  float dens = (core * 1.25 + halo * (0.16 + turb * 0.92)) * hole',
      '             + arm * 0.40 * smoothstep(0.98, 0.22, r) * (0.30 + turb);',
      '  float edge = smoothstep(1.0, 0.40, r);',
      '  vec3 cIn  = vec3(1.00, 0.97, 0.90);',
      '  vec3 cMid = vec3(0.58, 0.85, 1.00);',
      '  vec3 cOut = vec3(0.15, 0.40, 0.86);',
      '  vec3 col = mix(cIn, cMid, smoothstep(0.0, 0.17, r));',
      '  col = mix(col, cOut, smoothstep(0.20, 0.90, r));',
      '  float I = 1.0 + uPump * 1.20 + uEnergy * 0.40;',
      '  float A = dens * edge * uFade;',
      '  vec3 c = col * A * I;',
      '  gl_FragColor = vec4(c, clamp(max(max(c.r, c.g), c.b), 0.0, 1.0));',
      '}'
    ].join('\n'),
    transparent: true, depthWrite: false, depthTest: false, ...ADD_OPAQUE
  });
  const vortex = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), vortexMat);
  vortex.scale.setScalar(o.radius * 1.92);
  vortex.position.set(0, 0, 0.03);
  vortex.frustumCulled = false;
  vortex.renderOrder = 899;
  group.add(vortex);

  /* ---- 中心小球团（替代那层难看的细丝网）---------------------------------
     参考片的中心是「一小团缠得很紧的短绸带」，转得比外围快，远看是一点
     雾白，近看才认出是带子。这里用 8 条短带铺成，共用主星云的材质，
     但半径只有主球的 1/12，相位推进快 3 倍。                              */
  /* 中心小球团的发丝密度 54 → 40：12 条带 × 54 根短丝缠在一起，
     远看是一颗灰毛线球，边界毛糙。少一层丝，中心能透出里面那条芯，
     读起来才是「紧缠的一小团」，不是「一团棉絮」。 */
  const CB_N = 12, CB_FIB = 40, CB_SEG = 56;
  const cbn = CB_N * CB_FIB * CB_SEG;
  const cbPos = new Float32Array(cbn * 3);
  const cbA = new Float32Array(cbn * 4);
  const cbB = new Float32Array(cbn * 4);
  const cbC = new Float32Array(cbn * 3);
  const cbX = new Float32Array(cbn * 4);
  const cbS = new Float32Array(cbn * 4);
  const cbT = new Float32Array(cbn);
  const cbIdx = new Uint32Array(cbn * 2);
  let cvp = 0, cve = 0;
  const CB_R = o.radius * 0.285;
  for (let bi = 0; bi < CB_N; bi++) {
    const col = new THREE.Color(bi % 3 === 1 ? C_GOLD : (bi % 3 === 2 ? '#eaf4ff' : C_WHITE));
    /* 前四条是内圈带：半径只有外圈的一半，专门把中心那个洞填住；
       否则八条带子都在同一层壳上，正中永远是一颗黑洞。 */
    const inR = (bi < 4) ? o.radius * (0.105 + rng() * 0.045)
                         : CB_R * (0.72 + rng() * 0.52);
    const A = new THREE.Vector4(
      inR,
      0.05 + rng() * 0.07,          // 抖动小：中心要紧
      (rng() - 0.5) * 0.5,
      1 + ((rng() * 3) | 0));
    const B = new THREE.Vector4((bi < 4 ? 0.030 : 0.046) + rng() * 0.028, 1 + ((rng() * 2) | 0),
      rng() * TAU, rng() < 0.5 ? 1 : -1);
    const X = new THREE.Vector4((rng() - 0.5) * 2.2, bi * (Math.PI * 2 / CB_N) + rng() * 0.4, 0, 0);
    const start = cvp;
    for (let f = 0; f < CB_FIB; f++) {
      const u = rng();
      const s0 = Math.min(1, Math.max(0, 0.5 + (u - 0.5) * 1.5));
      for (let k = 0; k < CB_SEG; k++, cvp++) {
        cbA[cvp * 4] = A.x; cbA[cvp * 4 + 1] = A.y; cbA[cvp * 4 + 2] = A.z; cbA[cvp * 4 + 3] = A.w;
        cbB[cvp * 4] = B.x; cbB[cvp * 4 + 1] = B.y; cbB[cvp * 4 + 2] = B.z; cbB[cvp * 4 + 3] = B.w;
        cbC[cvp * 3] = col.r; cbC[cvp * 3 + 1] = col.g; cbC[cvp * 3 + 2] = col.b;
        cbX[cvp * 4] = X.x; cbX[cvp * 4 + 1] = X.y;
        cbS[cvp * 4] = s0; cbS[cvp * 4 + 1] = rng(); cbS[cvp * 4 + 2] = rng(); cbS[cvp * 4 + 3] = rng();
        cbT[cvp] = k / CB_SEG;
        cbIdx[cve++] = cvp;
        cbIdx[cve++] = k === CB_SEG - 1 ? start + f * CB_SEG : cvp + 1;
      }
    }
  }
  const cbGeo = new THREE.BufferGeometry();
  cbGeo.setAttribute('position', new THREE.BufferAttribute(cbPos, 3));
  cbGeo.setAttribute('aA', new THREE.BufferAttribute(cbA, 4));
  cbGeo.setAttribute('aB', new THREE.BufferAttribute(cbB, 4));
  cbGeo.setAttribute('aC', new THREE.BufferAttribute(cbC, 3));
  cbGeo.setAttribute('aX', new THREE.BufferAttribute(cbX, 4));
  cbGeo.setAttribute('aSeed', new THREE.BufferAttribute(cbS, 4));
  cbGeo.setAttribute('aT', new THREE.BufferAttribute(cbT, 1));
  cbGeo.setIndex(new THREE.BufferAttribute(cbIdx, 1));
  cbGeo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 2);
  /* 中心球团用同一套 shader，但线宽权重单拎出来（2.8 倍）：它是整团的「眼」，
     要和外围拉开一档亮度，否则中心糊成一团灰。uniforms 其余字段与主星云共享引用。 */
  const cbMat = new THREE.ShaderMaterial({
    uniforms: Object.assign({}, U, { uLine: { value: 2.3 } }),
    vertexShader: FIB_V, fragmentShader: FIB_F,
    transparent: true, depthWrite: false, depthTest: false, ...ADD_OPAQUE
  });
  const coreBall = new THREE.LineSegments(cbGeo, cbMat);
  coreBall.frustumCulled = false;
  coreBall.renderOrder = 903;
  group.add(coreBall);

  const coreGlow = new THREE.Sprite(new THREE.SpriteMaterial({
    map: GLOW, color: 0xdcf2ff, transparent: true, opacity: 0.13,
    blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false
  }));
  coreGlow.scale.setScalar(o.radius * 0.115);
  coreGlow.renderOrder = 898;
  group.add(coreGlow);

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

  /* 交互 */
  let dragging = false, px = 0, py = 0, vx = 0, vy = 0;
  function onDown(ev) { dragging = true; px = ev.clientX; py = ev.clientY; vx = vy = 0; try { canvas.setPointerCapture(ev.pointerId); } catch (e) {} }
  function onMove(ev) {
    if (!dragging) return;
    const dx = ev.clientX - px, dy = ev.clientY - py;
    px = ev.clientX; py = ev.clientY;
    vy += dx * 0.0012; vx += dy * 0.0012;
    group.rotation.y += dx * 0.0042;
    group.rotation.x += dy * 0.0042;
  }
  function onUp() { dragging = false; }
  /* 悬停扰动：指针在画布上但没拖拽时，把指针相对中心的偏移喂给 shader */
  canvas.addEventListener('pointermove', (ev) => {
    if (dragging) return;
    const r = canvas.getBoundingClientRect();
    const nx = ((ev.clientX - r.left) / r.width - 0.5) * 2.0;
    const ny = -((ev.clientY - r.top) / r.height - 0.5) * 2.0;
    U.uHover.value.set(nx * 0.45, ny * 0.45);
  });
  canvas.addEventListener('pointerleave', () => { U.uHover.value.set(0, 0); });
  canvas.addEventListener('pointerdown', onDown);
  window.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', onUp);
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
    dustMat.uniforms.uPixel.value = renderer.getPixelRatio();
    pxScale = (h / 900.0) * renderer.getPixelRatio();
  }
  resize();

  /* 主循环 */
  let t = 0, last = 0, raf = 0, disposed = false;
  let fade = 0, energy = 0, targetEnergy = 0, pulseT = 0, disperseT = -1, heldPr = null, idleN = 0;
  let quality = 1, slow = 0, fast = 0;
  let speaking = false, speakEnv = 0;
  let beatT = 0;      // 整体脉搏时钟
  let breathPh = 0, breathEnv = 0;   // 呼吸：独立时钟 + 平滑包络
  let phaseAcc = 0;   // 相位累加器（速度可变但不跳帧）
  /* 大喘气状态：开口瞬间吸一大口，之后余波递减。
     gaspT 从 1 走到 0（约 2.6 秒），gaspAmp 记录这一口的力度，
     speakDur 记录这次连续说话已经持续多久，用来把后续的小喘压下去。 */
  let gaspT = 0, gaspAmp = 1, speakDur = 0, wasSpeaking = false, lastGaspAt = -99;
/* 音节包络：说话时另起一层 2.6~3.4Hz 的脉冲，带"逗号处的短停"。
   之前说话只有 speakEnv 一个平缓的 0→1 包络 + 一次吸气，整团是"亮起来一直亮着"，
   听得出有声音、看不出在讲话。这一层加上之后，亮度会跟着语流一顿一顿地起伏，
   才是"人说话"的质感。 */
let syllPh = 0, syll = 0;
  /* 收拢/交接窗口里禁止再喘。开口吸气是一记大幅提亮 + 2.2% 张开，
     放在「往里收」的那两秒里，视觉上就是「突然亮一下又变大」—— 必须压住。 */
  let calmUntil = -99;

  function applyQuality() {
    const pr = Math.min(window.devicePixelRatio || 1, 1.0) * quality;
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

  function tick(now) {
    if (disposed) return;
    /* 无头取证时 document.hidden 恒为真，不能因此停帧 */
    raf = requestAnimationFrame(tick);

    const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
    last = now; t += dt;
    adapt(dt);

    energy += (targetEnergy - energy) * Math.min(1, dt * 8);
    /* 一次「开口／落子」触发一次脉动：整团先胀出去、再慢慢收回，收尾带一点
       过冲。旧版 0.8 倍幅、0.52 秒就收干净，眼睛基本抓不到 —— 现在放慢到
       1.3 秒，并让半径、亮度、bloom、核心同时跟着走，才叫「一扩一张」。 */
    if (pulseT > 0) pulseT = Math.max(0, pulseT - dt * 0.55);
    const pulseEnv = pulseT > 0 ? Math.pow(Math.sin(pulseT * Math.PI), 0.62) : 0;
    speakEnv += ((speaking ? 1 : 0) - speakEnv) * Math.min(1, dt * 3.4);
    /* 整体脉搏：不说话时约 1.2 秒一拍，只是极轻的亮度起伏；
       开口时频率提到 1.6 倍，并把拍幅交给 speakEnv 放大一点点。
       不放半径 —— 胀缩是星云最忌讳的动作，律动要走亮度与流光。 */
    beatT += dt;
    const beatFreq = 1.05 + speakEnv * 0.55;   // 静息一秒一拍，说话拍到 1.6
    const beat = Math.pow(Math.max(0, Math.sin(beatT * Math.PI * 2 * beatFreq)), 9.0);
    const beatAmp = 0.012 + speakEnv * 0.085 * Math.max(0.22, 1 - speakDur / 5.0);   // 静息只留一丝，说话也一路减弱
    /* 慢呼吸：4.1 秒一整口，吸气 1.4 秒、呼气 2.7 秒（用 sin 的相位偏置把"吸"压实）。
       心跳 beat 是 1 秒一次的"滴"，慢呼吸是 4 秒一次的"吸—呼"，两者差 4 倍频率，
       叠在一起才有一层胸腔起伏 + 一层脉搏。之前只给心跳，整团读起来是"亮一下亮一下"，
       没有起伏，所以少爷说"没有一呼一吸"。 */
    const brRaw = 0.5 + 0.5 * Math.sin((t * Math.PI * 2) / 4.1 - 1.05);
    const brSlow = Math.pow(brRaw, 1.30);
    /* 指针反馈：鼠标在画布里时整团被"摸到"，亮度与体积都给一点点回应 */
    const hoverF = Math.min(1, U.uHover.value.length() * 1.5) + (dragging ? 0.55 : 0);
    /* 音节包络：频率在 2.6~3.4Hz 之间轻微游走（避免机械等距），
       并且每 6.8 秒的相位里插一个约 0.3 秒的"短停"，读成逗号。 */
    if (speaking && speakEnv > 0.15) {
      syllPh += dt * (2.95 + 0.45 * Math.sin(t * 0.73) + speakEnv * 0.35);
      const sRaw = Math.pow(Math.max(0, Math.sin(syllPh * Math.PI * 2)), 2.1);
      const inGap = Math.max(0, Math.sin(t * 0.46)) > 0.90;
      const target = inGap ? 0.12 : sRaw;
      syll += (target - syll) * Math.min(1, dt * 14);
    } else {
      syll *= Math.pow(0.86, dt * 60);
    }
    /* 呼吸包络：用 4 次方而不是 9 次方，波形宽一档，才看得出来在鼓；
       再叠一层指数平滑，起落不会硬切。说话时幅度抬到 1.3 倍。 */
    breathPh += dt * (0.95 + speakEnv * 1.15);

    /* ---- 开口＝吸一大口：快吸、慢呼、余波递减 ---- */
    // 每次从「不说话」切到「说话」都吸一口；连续说话里换句子的短暂断开会重置，
    // 但 0.6 秒内的重复触发不再叠一次，避免一句话里抖出好几口。
    const calmOn = t < calmUntil;
    if (speaking && !wasSpeaking && t - lastGaspAt > 0.6 && !calmOn) {
      gaspT = 1; gaspAmp = 1; speakDur = 0; lastGaspAt = t;
    }
    if (speaking) speakDur += dt;
    else speakDur = Math.max(0, speakDur - dt * 1.6);
    wasSpeaking = speaking;
    // 收拢段里已经在喘的那一口要迅速放掉，不能拖着余颤跟着一起缩
    if (gaspT > 0) gaspT = Math.max(0, gaspT - dt / (calmOn ? 0.55 : 2.6));
    // 前 20% 是吸气（0 → 1 只用 0.52 秒，快而实），剩下 80% 是缓慢呼出。
    const gRaw = gaspT > 0.80
      ? (1 - gaspT) / 0.20
      : Math.pow(gaspT / 0.80, 1.75);
    // 呼出尾段挂一道浅浅的余颤，像喘过之后还有两下小气。
    const gTail = (gaspT > 0 && gaspT < 0.42)
      ? 0.14 * Math.sin((0.42 - gaspT) * 11.0) * Math.exp(-(0.42 - gaspT) * 3.6)
      : 0;
    const gasp = (gRaw + gTail) * gaspAmp;

    const breathWave = Math.pow(Math.max(0, Math.sin(beatT * Math.PI * 2 * beatFreq)), 4.0);
    // 说话过程中的小喘：刚开口最明显，随后一路衰减到 18%，不再整段一样狠。
    const talkDecay = Math.max(0.18, 1 - speakDur / 5.0);
    const breathTarget = calmOn
      ? breathWave * 0.16
      : breathWave * (0.16 + speakEnv * 0.28 * talkDecay) + gasp * 0.86;
    // 吸气上升要快、呼出下降要慢，两侧不能共用一个平滑系数。
    const attack = gaspT > 0.80 ? 24 : 4.6;
    breathEnv += (breathTarget - breathEnv) * Math.min(1, dt * (attack + speakEnv * 1.6));
    U.uBreath.value = breathEnv;
    U.uBreathPh.value = breathPh;
    /* 形态蠕动：说话时丝体的低频扰动抬一点，像活物的体表 */
    U.uTurb.value = 0.10 + speakEnv * 0.13 + breathEnv * 0.04;
    const pump = Math.min(0.85, energy * 0.55 + pulseEnv * 0.55 + speakEnv * 0.14);
    U.uSpeak.value = speakEnv;
    /* 说话时：丝带只做极轻微的体内呼吸（幅度 0.6%），靠细颤与流光表达情绪 */
    U.uHover.value.multiplyScalar(Math.pow(0.88, dt * 60));
    /* 亮的上升时间常数 0.9 → 0.70 秒：白光刚退那半秒（约 8.2s）星云 fade 还只有 0.63，
       背景又已经压黑，那一瞬间整屏是"黑一下"再浮起来。缩短上升时间，
       白光退的时候星云已经到 0.78，读成"光退下去、星云就在那儿"，而不是"先黑一下"。 */
    fade += (1 - fade) * Math.min(1, dt / 0.70);

    if (!dragging) {
      group.rotation.y += vy * (dt * 60);
      group.rotation.x += vx * (dt * 60);
      const damp = Math.pow(0.94, dt * 60);
      vy *= damp; vx *= damp;
    }
    group.rotation.x = Math.max(-1.05, Math.min(1.05, group.rotation.x));

    const fadeAll = (heldPr !== null ? 1 : fade) * (1 - Math.max(0, disperseT));
    U.uTime.value = heldPr !== null ? heldPr * 14 : t;
    /* 以前这里写的是 phase = t * speed，speed 每帧随心跳改一点，
       相位就每帧重新乘一遍、整团瞬间跳转 —— 表现就是「往一个方向一直抽」。
       改成把 speed 增量累加进 phaseAcc，速度再变也是连续的。 */
    const spin = 0.30 + brSlow * 0.016 + speakEnv * 0.05 + beat * 0.035
      + speakEnv * syll * 0.045;
    phaseAcc += dt * spin;
    U.uPhase.value = heldPr !== null ? heldPr * 14 * 0.30 : phaseAcc;
    U.uFade.value = fadeAll;
    U.uVib.value = energy;
    U.uBright.value = 1.0 + pump * 0.58 + brSlow * 0.15 + beat * beatAmp
      + breathEnv * 0.07 + gasp * 0.11 + hoverF * 0.05
      + speakEnv * syll * 0.20;
    /* 吸气时整团微微张开一点点，呼气时自己收回去 ——
       慢呼吸的半径分量压在 2.8%，加上脉搏与开口，最满时半径约 +7%。
       7% 的直径变化在 4 秒里是"看得见在喘"，再往上就是"夸张胀缩"，那条线不能过。
       说话时再多 0.6% 的随音节起伏，幅度很小，但和亮度叠在一起就读出"在讲话"。 */
    U.uExpand.value = 1.0 + pump * 0.085 + brSlow * 0.028 + gasp * 0.022
      + speakEnv * syll * 0.006;
    coreGlow.material.opacity = (0.105 + 0.008 * (0.5 + 0.5 * Math.sin(t * 0.42))
      + pump * 0.100 + brSlow * 0.045 + beat * 0.045 + breathEnv * 0.035 + gasp * 0.04) * fadeAll;
    coreGlow.scale.setScalar(o.radius * (0.115 + pump * 0.034 + brSlow * 0.010
      + breathEnv * 0.012 + gasp * 0.016));
    vortexMat.uniforms.uT.value = heldPr !== null ? heldPr * 14 : t;
    vortexMat.uniforms.uFade.value = fadeAll * (0.46 + pump * 0.26 + brSlow * 0.06
      + speakEnv * syll * 0.10);
    vortexMat.uniforms.uPump.value = pump;
    vortexMat.uniforms.uEnergy.value = energy;
    vortex.scale.setScalar(o.radius * (2.05 + pump * 0.05));
    if (bloom) bloom.strength = o.bloomStrength + pump * 0.34 + brSlow * 0.09
      + beat * 0.11 + breathEnv * 0.10 + gasp * 0.12 + speakEnv * syll * 0.10;

    /* 爆散改成缓慢扩散：4.6 秒走完，边散边淡，不生硬 */
    if (disperseT >= 0 && disperseT < 1) disperseT = Math.min(1, disperseT + dt * 0.22);

    /* 未激活期不烧 GPU：星云在开屏前 7 秒 fade 还是 0（画布 op 也是 0），
       但旧版照样每帧把 84 万顶点 + 3 万个点全渲一遍 —— 反应堆那 7 秒的
       掉帧（50fps → 40fps）有一半是它白白占着显卡。fade 起来之前降到每 6 帧渲一次。
       淡入刚起步那一段（fade < 0.06，画面几乎没有）同样没必要每帧烧：每 3 帧一次。 */
    if (fade < 0.06) {
      idleN = (idleN + 1) % (fade < 0.015 ? 6 : 3);
      if (idleN !== 0) return;
    }
    renderFrame();
  }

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
    pulse(s) { pulseT = Math.max(pulseT, Math.min(1, s == null ? 1 : s)); },
    /* 说话开关：持续存在期间给丝带一层细颤与流光提亮，保持律动而非胀缩 */
    speak(on) { speaking = !!on; },
    fadeIn() { fade = 0; },
    /* 静息窗：这段时间内不触发新的「大喘气」，已有的那一口也迅速放掉。
       交接收拢段必须完全平顺，不能再叠一次吸气提亮。 */
    calm(sec) { calmUntil = t + (sec == null ? 1.6 : sec); gaspT = Math.min(gaspT, 0.35); },
    disperse() { disperseT = 0; },
    resetDisperse() { disperseT = -1; },
    info() {
      return {
        ribbons: NR, seg: SEGV, verts: n, radius: o.radius,
        bloom: [o.bloomStrength, o.bloomRadius, o.bloomThreshold]
      };
    },
    /* 呼吸遥测：只给取证用，不影响画面。t 是本实例自己的时钟。 */
    state() {
      return {
        t: +t.toFixed(2),
        breath: +breathEnv.toFixed(4),
        gasp: +gaspAmp.toFixed(3),
        gaspT: +gaspT.toFixed(3),
        speak: speakEnv ? +speakEnv.toFixed(3) : 0,
        speaking: speaking ? 1 : 0,
        speakDur: +speakDur.toFixed(2),
        bright: +U.uBright.value.toFixed(4),
        expand: +U.uExpand.value.toFixed(4)
      };
    },
    renderAt(p) {
      p = Math.max(0, Math.min(1, p || 0));
      heldPr = p;
      U.uTime.value = p * 14;
      U.uPhase.value = p * 14 * U.uSpeed.value;
      U.uFade.value = Math.min(1, p * 5 + 0.1);
      U.uBright.value = 1.0;
      U.uExpand.value = 1.02;
      group.rotation.set(0.16, -0.28 * p, 0.0);
      coreGlow.material.opacity = 0.22;
      coreGlow.scale.setScalar(o.radius * 0.54);
      const fp2 = 0.55 + 0.45 * Math.sin(p * 6.0);
      vortexMat.uniforms.uT.value = p * 14;
      vortexMat.uniforms.uFade.value = 0.95;
      vortexMat.uniforms.uPump.value = fp2 * 0.35;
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
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      fibGeo.dispose(); dGeo.dispose(); bgGeo.dispose(); cbGeo.dispose();
      fibMat.dispose(); dustMat.dispose(); vortexMat.dispose(); cbMat.dispose();
      vortex.geometry.dispose();
      renderer.dispose();
    }
  };
}














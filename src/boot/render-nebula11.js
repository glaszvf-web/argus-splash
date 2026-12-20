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
void main() { gl_FragColor = vec4(vC * vA, 1.0); }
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
  gl_FragColor = vec4(vC * vA * exp(-r * 2.6), 1.0);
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
    ribbons: 32, fibers: 8400, segv: 110, dust: 38000, bgStars: 700,
    bloomStrength: 0.55, bloomRadius: 0.62, bloomThreshold: 0.55,
    adaptive: true, seed: 20261120
  }, opts);

  const rng = mulberry32(o.seed | 0);

  const renderer = new THREE.WebGLRenderer({
    canvas, antialias: false, alpha: true, powerPreference: 'high-performance'
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.15));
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
    const isGold = (i % 13 === 5);
    const col = i === 2 ? C_WHITE : (isGold ? C_GOLD : C_BLUE[i % C_BLUE.length]);
    ribA.push(new THREE.Vector4(
      o.radius * (0.72 + rng() * 0.38),
      0.16 + rng() * 0.22,
      (rng() - 0.5) * 2.10,
      1 + ((rng() * 3) | 0)));
    /* 带宽分两类：每第四条是「主骨架绸带」，宽一圈、亮度高一档；
       其余是细节发丝带。几十条一样宽的带子铺满球，就是一团均匀的麻，
       有了骨架与细节之分，球才有体积和结构。 */
    const isMain = (i % 4 === 0);
    ribB.push(new THREE.Vector4(
      isMain ? (0.265 + rng() * 0.135) : (0.100 + rng() * 0.075),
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
    uLine: { value: 1.30 }, uPhase: { value: 0 }, uFade: { value: 0 },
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
    transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending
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
    transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending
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
      '  gl_FragColor = vec4(col * A * I, 1.0);',
      '}'
    ].join('\n'),
    transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending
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
  const CB_N = 12, CB_FIB = 54, CB_SEG = 56;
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
    transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending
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
  let fade = 0, energy = 0, targetEnergy = 0, pulseT = 0, disperseT = -1, heldPr = null;
  let quality = 1, slow = 0, fast = 0;
  let speaking = false, speakEnv = 0;
  let beatT = 0;      // 整体脉搏时钟
  let breathPh = 0, breathEnv = 0;   // 呼吸：独立时钟 + 平滑包络
  let phaseAcc = 0;   // 相位累加器（速度可变但不跳帧）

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
    if (pulseT > 0) pulseT = Math.max(0, pulseT - dt * 0.78);
    const pulseEnv = pulseT > 0 ? Math.pow(Math.sin(pulseT * Math.PI), 0.62) : 0;
    speakEnv += ((speaking ? 1 : 0) - speakEnv) * Math.min(1, dt * 3.4);
    /* 整体脉搏：不说话时约 1.2 秒一拍，只是极轻的亮度起伏；
       开口时频率提到 1.6 倍，并把拍幅交给 speakEnv 放大一点点。
       不放半径 —— 胀缩是星云最忌讳的动作，律动要走亮度与流光。 */
    beatT += dt;
    const beatFreq = (speaking ? 1.55 : 1.0) * 1.20;
    const beat = Math.pow(Math.max(0, Math.sin(beatT * Math.PI * 2 * beatFreq)), 9.0);
    const beatAmp = 0.055 + speakEnv * 0.035;
    /* 呼吸包络：用 4 次方而不是 9 次方，波形宽一档，才看得出来在鼓；
       再叠一层指数平滑，起落不会硬切。说话时幅度抬到 1.3 倍。 */
    breathPh += dt * 1.55;
    const breathWave = Math.pow(Math.max(0, Math.sin(beatT * Math.PI * 2 * beatFreq)), 4.0);
    const breathTarget = breathWave * (0.55 + speakEnv * 0.75);
    breathEnv += (breathTarget - breathEnv) * Math.min(1, dt * 7.5);
    U.uBreath.value = breathEnv;
    U.uBreathPh.value = breathPh;
    /* 形态蠕动：说话时丝体的低频扰动抬一点，像活物的体表 */
    U.uTurb.value = 0.17 + speakEnv * 0.10 + breathEnv * 0.05;
    const pump = Math.min(0.85, energy * 0.55 + pulseEnv * 0.55 + speakEnv * 0.14);
    U.uSpeak.value = speakEnv;
    /* 说话时：丝带只做极轻微的体内呼吸（幅度 0.6%），靠细颤与流光表达情绪 */
    U.uHover.value.multiplyScalar(Math.pow(0.88, dt * 60));
    fade += (1 - fade) * Math.min(1, dt / 0.9);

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
    const spin = 0.30 + speakEnv * 0.05 + beat * 0.035;
    phaseAcc += dt * spin;
    U.uPhase.value = heldPr !== null ? heldPr * 14 * 0.30 : phaseAcc;
    U.uFade.value = fadeAll;
    U.uVib.value = energy;
    U.uBright.value = 1.0 + pump * 0.30 + beat * beatAmp + breathEnv * 0.06;
    U.uExpand.value = 1.0 + pump * 0.048;
    coreGlow.material.opacity = (0.105 + 0.035 * (0.5 + 0.5 * Math.sin(t * 0.9))
      + pump * 0.05 + beat * 0.035 + breathEnv * 0.035) * fadeAll;
    coreGlow.scale.setScalar(o.radius * (0.115 + pump * 0.022 + breathEnv * 0.012));
    vortexMat.uniforms.uT.value = heldPr !== null ? heldPr * 14 : t;
    vortexMat.uniforms.uFade.value = fadeAll * (0.46 + pump * 0.18);
    vortexMat.uniforms.uPump.value = pump;
    vortexMat.uniforms.uEnergy.value = energy;
    vortex.scale.setScalar(o.radius * (2.05 + pump * 0.05));
    if (bloom) bloom.strength = o.bloomStrength + pump * 0.18 + beat * 0.09 + breathEnv * 0.10;

    /* 爆散改成缓慢扩散：4.6 秒走完，边散边淡，不生硬 */
    if (disperseT >= 0 && disperseT < 1) disperseT = Math.min(1, disperseT + dt * 0.22);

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
    disperse() { disperseT = 0; },
    resetDisperse() { disperseT = -1; },
    info() {
      return {
        ribbons: NR, seg: SEGV, verts: n, radius: o.radius,
        bloom: [o.bloomStrength, o.bloomRadius, o.bloomThreshold]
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














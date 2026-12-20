/* AEMEATH-ORIGIN · Aemeath 自产资产（AEMEATH 开屏插件 · 通用宿主版）· 2026-11-21 */
/* ============================================================
   sfx.js — 开屏音效合成（零外部音频文件）
   ------------------------------------------------------------
   为什么要有它：
   开屏原来只有语音和一段 5.4 秒就淡完的双正弦低鸣，反应堆通电、
   白光穿越、面板点亮全是哑的。参考片那种「电影感」有一半在声音上，
   静音的 HUD 再亮也只是张图。

   为什么不下载音效：
   上一版试过找免费的 sci-fi 音效包，风格不统一、许可还要逐个核。
   这几段声音都极简单（低频正弦、噪声扫频、短促衰减音），
   用 Web Audio 直接合成，风格天然统一，还能跟着画面实时变化。

   关键约束：
   · 全局只允许一个 AudioContext。浏览器上限是 6 个，以前 hum() 每次
     new 一个，动画一跑长就会撞上限然后静音 —— 这里统一管。
   · 所有音效走同一个 master，方便整体压音量或静音。
   ============================================================ */
(function () {
  'use strict';

  var ctx = null;
  var master = null;
  var noiseBuf = null;
  var ambientNodes = null;
  var muted = false;

  function ensure() {
    if (ctx) {
      // 浏览器会把新建的 ctx 挂成 suspended，必须每次主动 resume
      if (ctx.state === 'suspended') { try { ctx.resume(); } catch (e) {} }
      return ctx;
    }
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    try {
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.85;
      master.connect(ctx.destination);

      // 预生成 2 秒白噪声，所有「气流 / 电流」类音效都从它切片
      var len = Math.floor(ctx.sampleRate * 2);
      noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
      var d = noiseBuf.getChannelData(0);
      for (var i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    } catch (e) {
      ctx = null;
    }
    return ctx;
  }

  function T() { return ctx ? ctx.currentTime : 0; }

  function noise(dur, loop) {
    var s = ctx.createBufferSource();
    s.buffer = noiseBuf;
    s.loop = !!loop;
    // 从噪声中间随便切一段，避免每次听起来都是同一小段
    s.start(T(), Math.random() * 1.2);
    s.stop(T() + dur);
    return s;
  }

  function gainNode(v) {
    var g = ctx.createGain();
    g.gain.value = v == null ? 1 : v;
    return g;
  }

  /* ---------------- 反应堆低鸣 ----------------
     2026-11-20 漂泊者原话：「为什么要旋转，还他妈有旋转的声音，那是风扇吗」。
     旧版是 54 + 81Hz 正弦 + 96Hz 锯齿波过 380Hz 低通，再叠一层 190Hz 低通的气流噪声 ——
     周期性的锯齿谐波 + 气流噪，听感就是一台机器在转。
     现在全部换掉：只留两根低频正弦做「磁场嗡鸣」，不用锯齿、不要气流噪，
     再加一条 0.13Hz 的极慢频率漂移，让它像能量在壳里蓄着，而不是有个东西在转。 */
  function hum(durSec) {
    if (!ensure() || muted) return null;
    durSec = durSec || 6.2;
    var t = T();
    var out = gainNode(0);
    out.connect(master);

    // 38 / 57Hz：纯低频，不走锯齿，谐波干净，才不会生出「电机」的音色
    var o1 = ctx.createOscillator(); o1.type = 'sine'; o1.frequency.value = 38;
    var o2 = ctx.createOscillator(); o2.type = 'sine'; o2.frequency.value = 57;
    // 一点点 114Hz 的空气感，增益压得很低，只给「壳内有能量」不给人声以外的机械味
    var o3 = ctx.createOscillator(); o3.type = 'sine'; o3.frequency.value = 114;
    var lp = ctx.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = 240; lp.Q.value = 0.6;
    var g3 = gainNode(0.045);

    o1.connect(out); o2.connect(out);
    o3.connect(lp); lp.connect(g3); g3.connect(out);

    // 极慢的频率漂移：蓄能感来自这里，不是来自转速
    try {
      o1.frequency.setValueAtTime(38, t);
      o1.frequency.linearRampToValueAtTime(43, t + durSec * 0.7);
      o1.frequency.linearRampToValueAtTime(36, t + durSec);
      o2.frequency.setValueAtTime(57, t);
      o2.frequency.linearRampToValueAtTime(63, t + durSec * 0.7);
      o2.frequency.linearRampToValueAtTime(55, t + durSec);
    } catch (e) {}

    o1.start(t); o2.start(t); o3.start(t);

    // 起：憋着往上顶；平：留一点起伏；落：慢慢熄
    out.gain.setValueAtTime(0, t);
    out.gain.linearRampToValueAtTime(0.30, t + 1.1);
    out.gain.linearRampToValueAtTime(0.24, t + durSec * 0.55);
    out.gain.linearRampToValueAtTime(0.10, t + durSec * 0.82);
    out.gain.linearRampToValueAtTime(0, t + durSec);

    var stopAt = t + durSec + 0.1;
    o1.stop(stopAt); o2.stop(stopAt); o3.stop(stopAt);
    return { stop: function (fade) {
      try {
        var n = T();
        out.gain.cancelScheduledValues(n);
        out.gain.setValueAtTime(out.gain.value, n);
        out.gain.linearRampToValueAtTime(0, n + (fade || 0.6));
      } catch (e) {}
    } };
  }

  /* ---------------- 单段通电：扇区亮起那一下 ----------------
     锯齿波从 240 扫到 860Hz，过带通，0.16 秒。太干净会像手机提示音，
     所以叠 30% 噪声，让它有「电流打穿一块金属」的毛刺。 */
  function spark(delay, detune) {
    if (!ensure() || muted) return;
    var t = T() + (delay || 0);
    var o = ctx.createOscillator();
    o.type = 'sawtooth';
    var f0 = 240 * (detune || 1);
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(f0 * 3.6, t + 0.14);

    var bp = ctx.createBiquadFilter();
    bp.type = 'bandpass'; bp.frequency.value = 1500; bp.Q.value = 2.2;

    var g = gainNode(0);
    o.connect(bp); bp.connect(g); g.connect(master);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.11, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0008, t + 0.17);
    o.start(t); o.stop(t + 0.2);
  }

  /* ---------------- 白光穿越 ----------------
     噪声带通从 380Hz 扫到 5200Hz 再拉回，配一条 180→1400Hz 的滑音。
     这是整套里唯一需要「很响」的音效，电平给到 0.5。 */
  function whoosh() {
    if (!ensure() || muted) return;
    var t = T();
    var nz = noise(1.5, false);
    var bp = ctx.createBiquadFilter();
    bp.type = 'bandpass'; bp.Q.value = 1.1;
    bp.frequency.setValueAtTime(380, t);
    bp.frequency.exponentialRampToValueAtTime(5200, t + 0.62);
    bp.frequency.exponentialRampToValueAtTime(700, t + 1.35);

    var g = gainNode(0);
    nz.connect(bp); bp.connect(g); g.connect(master);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.34, t + 0.42);
    g.gain.linearRampToValueAtTime(0.06, t + 0.95);
    g.gain.linearRampToValueAtTime(0, t + 1.4);

    var o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(180, t);
    o.frequency.exponentialRampToValueAtTime(1400, t + 0.8);
    var og = gainNode(0);
    o.connect(og); og.connect(master);
    og.gain.setValueAtTime(0, t);
    og.gain.linearRampToValueAtTime(0.16, t + 0.5);
    og.gain.linearRampToValueAtTime(0, t + 1.1);
    o.start(t); o.stop(t + 1.2);
  }

  /* ---------------- 星云环境垫底 ----------------
     两个相差 0.6Hz 的三角波互相拍频，慢速 LFO 推动带通。
     音量压得很低（0.018），它是背景空气，不是主角。 */
  function ambient(on) {
    if (!ensure() || muted) return;
    if (on === false) {
      if (!ambientNodes) return;
      var n = T();
      try {
        ambientNodes.g.gain.cancelScheduledValues(n);
        ambientNodes.g.gain.setValueAtTime(ambientNodes.g.gain.value, n);
        ambientNodes.g.gain.linearRampToValueAtTime(0, n + 1.6);
        ambientNodes.o1.stop(n + 1.8);
        ambientNodes.o2.stop(n + 1.8);
        ambientNodes.o3.stop(n + 1.8);
      } catch (e) {}
      ambientNodes = null;
      return;
    }
    if (ambientNodes) return;
    var t = T();
    var o1 = ctx.createOscillator(); o1.type = 'triangle'; o1.frequency.value = 110;
    var o2 = ctx.createOscillator(); o2.type = 'triangle'; o2.frequency.value = 110.6;
    var o3 = ctx.createOscillator(); o3.type = 'sine'; o3.frequency.value = 165;
    var bp = ctx.createBiquadFilter();
    bp.type = 'bandpass'; bp.frequency.value = 420; bp.Q.value = 0.7;
    var g = gainNode(0);
    o1.connect(bp); o2.connect(bp); o3.connect(bp);
    bp.connect(g); g.connect(master);
    o1.start(t); o2.start(t); o3.start(t);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.020, t + 3.2);
    ambientNodes = { o1: o1, o2: o2, o3: o3, g: g, bp: bp };
  }

  /* ---------------- 面板点亮 / 悬停 ----------------
     blip 用 1240Hz 加一个 2 倍泛音，60ms 指数衰减，
     听起来像玻璃屏被光点了一下，不刺耳。 */
  function blip(freq, vol) {
    if (!ensure() || muted) return;
    var t = T();
    var f = freq || 1240;
    [1, 2].forEach(function (mul, i) {
      var o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.value = f * mul;
      var g = gainNode(0);
      o.connect(g); g.connect(master);
      var v = (vol == null ? 0.075 : vol) * (i === 0 ? 1 : 0.32);
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(v, t + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0008, t + 0.075);
      o.start(t); o.stop(t + 0.09);
    });
  }

  /* 面板被选中：两音上行，比 blip 更有「确认」的分量 */
  function ping() {
    if (!ensure() || muted) return;
    blip(1560, 0.07);
    setTimeout(function () { blip(2340, 0.05); }, 70);
  }

  /* 进入工作台：C-E-G 三音上行 */
  function confirm() {
    if (!ensure() || muted) return;
    [523.25, 659.25, 783.99].forEach(function (f, i) {
      setTimeout(function () { blip(f, 0.09); }, i * 105);
    });
  }

  /* 轻声「通气」：星云舒展一下 */
  function swell() {
    if (!ensure() || muted) return;
    var t = T();
    var nz = noise(0.9, false);
    var bp = ctx.createBiquadFilter();
    bp.type = 'bandpass'; bp.Q.value = 0.6;
    bp.frequency.setValueAtTime(900, t);
    bp.frequency.linearRampToValueAtTime(2600, t + 0.7);
    var g = gainNode(0);
    nz.connect(bp); bp.connect(g); g.connect(master);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.055, t + 0.25);
    g.gain.linearRampToValueAtTime(0, t + 0.85);
  }

  window.SFX = {
    unlock: ensure,
    hum: hum,
    spark: spark,
    whoosh: whoosh,
    ambient: ambient,
    blip: blip,
    ping: ping,
    confirm: confirm,
    swell: swell,
    setMuted: function (b) {
      muted = !!b;
      if (master) master.gain.value = muted ? 0 : 0.85;
    },
    isMuted: function () { return muted; },
    // 语音要接进这条链时拿出来用
    context: function () { return ensure(); },
    master: function () { return master; }
  };
})();

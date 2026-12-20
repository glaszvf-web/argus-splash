# -*- coding: utf-8 -*-
"""render-nebula10.js -> 11：加强「呼吸」脉动。

要点：
  · 呼吸只走两条：绸带径向幅度（上限 2.4%）与亮度/bloom；
    绝不动 group.scale、也不动 uExpand —— 那是「一扩一张」的老坑。
  · 相位用独立累加时钟 breathPh，不再和时间×速度相乘，避免上次的抽搐。
  · 每个发丝带按 aB.z 错相，做成一道沿球面传播的波：中心先动、外圈后动。
  · 静息幅度小，说话时抬到 1.3 倍，读起来是「在呼吸」而不是「在抖」。
"""
import io

SRC = "src/boot/render-nebula10.js"
OUT = "src/boot/render-nebula11.js"
s = io.open(SRC, encoding="utf-8").read()


def rep(a, b):
    global s
    assert a in s, "MISS: " + a[:70]
    s = s.replace(a, b, 1)


# 1 uniforms
rep("    uGate: { value: 1.15 }, uSpeak: { value: 0 },",
    "    uGate: { value: 1.15 }, uSpeak: { value: 0 },\n"
    "    uBreath: { value: 0 }, uBreathPh: { value: 0 },")

# 2 发丝 shader：声明 + 径向呼吸 + 带宽呼吸
rep("uniform float uTime, uSpeed, uTurb, uExpand, uBright, uVib, uGain, uLine, uPhase, uFade, uGate, uSpeak;",
    "uniform float uTime, uSpeed, uTurb, uExpand, uBright, uVib, uGain, uLine, uPhase, uFade, uGate, uSpeak;\n"
    "uniform float uBreath, uBreathPh;")

rep("  float R = aA.x * (1.0 + aA.y * sin(2.0 * t + aB.z));",
    "  float R = aA.x * (1.0 + aA.y * sin(2.0 * t + aB.z));\n"
    "  /* 呼吸：一道沿球面从中心往外传的波。aB.z 给每条带一个固定相位，\n"
    "     所以整团不是同涨同缩，而是一层层推过去 —— 这是「脉搏」和「胀缩」的区别。 */\n"
    "  float brW = sin(uBreathPh - aB.z * 1.15 + aSeed.z * 0.55);\n"
    "  float br = uBreath * (0.40 + 0.60 * brW);\n"
    "  R *= 1.0 + br * 0.024;")

rep("  float wid = aB.x * (0.70 + 0.45 * sin(t * 2.0 + aB.z * 1.3 + uTime * 0.30));",
    "  float wid = aB.x * (0.70 + 0.45 * sin(t * 2.0 + aB.z * 1.3 + uTime * 0.30));\n"
    "  wid *= 1.0 + br * 0.085;")

# 3 尘粒同步呼吸，否则主团在鼓、尘埃不动，会散架
rep("uniform float uTime, uExpand, uBright, uVib, uPixel, uGain, uFade, uPhase;",
    "uniform float uTime, uExpand, uBright, uVib, uPixel, uGain, uFade, uPhase;\n"
    "uniform float uBreath, uBreathPh;")

rep("  float R = aA.x * (1.0 + aA.y * sin(2.0 * t + aB.z)) * (0.74 + aSeed.y * 0.46);",
    "  float brW = sin(uBreathPh - aB.z * 1.15 + aSeed.z * 0.55);\n"
    "  float R = aA.x * (1.0 + aA.y * sin(2.0 * t + aB.z)) * (0.74 + aSeed.y * 0.46)\n"
    "            * (1.0 + uBreath * (0.40 + 0.60 * brW) * 0.020);")

# 4 tick 里的时钟与包络
rep("  let beatT = 0;      // 整体脉搏时钟",
    "  let beatT = 0;      // 整体脉搏时钟\n"
    "  let breathPh = 0, breathEnv = 0;   // 呼吸：独立时钟 + 平滑包络")

rep("    const beatAmp = 0.055 + speakEnv * 0.035;",
    "    const beatAmp = 0.055 + speakEnv * 0.035;\n"
    "    /* 呼吸包络：用 4 次方而不是 9 次方，波形宽一档，才看得出来在鼓；\n"
    "       再叠一层指数平滑，起落不会硬切。说话时幅度抬到 1.3 倍。 */\n"
    "    breathPh += dt * 1.55;\n"
    "    const breathWave = Math.pow(Math.max(0, Math.sin(beatT * Math.PI * 2 * beatFreq)), 4.0);\n"
    "    const breathTarget = breathWave * (0.55 + speakEnv * 0.75);\n"
    "    breathEnv += (breathTarget - breathEnv) * Math.min(1, dt * 7.5);\n"
    "    U.uBreath.value = breathEnv;\n"
    "    U.uBreathPh.value = breathPh;\n"
    "    /* 形态蠕动：说话时丝体的低频扰动抬一点，像活物的体表 */\n"
    "    U.uTurb.value = 0.17 + speakEnv * 0.10 + breathEnv * 0.05;")

# 5 亮度 / 核心 / bloom 跟着呼吸
rep("    U.uBright.value = 1.0 + pump * 0.30 + beat * beatAmp;",
    "    U.uBright.value = 1.0 + pump * 0.30 + beat * beatAmp + breathEnv * 0.06;")

rep("    coreGlow.material.opacity = (0.13 + 0.04 * (0.5 + 0.5 * Math.sin(t * 0.9)) + pump * 0.05 + beat * 0.035) * fadeAll;",
    "    coreGlow.material.opacity = (0.13 + 0.04 * (0.5 + 0.5 * Math.sin(t * 0.9))\n"
    "      + pump * 0.05 + beat * 0.035 + breathEnv * 0.05) * fadeAll;")

rep("    coreGlow.scale.setScalar(o.radius * (0.115 + pump * 0.022));",
    "    coreGlow.scale.setScalar(o.radius * (0.115 + pump * 0.022 + breathEnv * 0.012));")

rep("    if (bloom) bloom.strength = o.bloomStrength + pump * 0.18 + beat * 0.09;",
    "    if (bloom) bloom.strength = o.bloomStrength + pump * 0.18 + beat * 0.09 + breathEnv * 0.10;")

io.open(OUT, "w", encoding="utf-8").write(s)
print("wrote nebula11", len(s))

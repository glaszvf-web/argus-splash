# -*- coding: utf-8 -*-
"""render-nebula11.js -> 12：静息彻底平静，脉动全部压到「说话时」。

之前的问题：呼吸包络的基数是 0.55，也就是不说话时也在七成幅度地跳，
一整团像心脏一样一直泵，看久了很吵。

这一版：
  · 呼吸基数 0.55 -> 0.10，不说话时几乎不动（只剩一点极缓的起伏，避免死板）；
  · 拍频静息 1.05（约一秒一拍），说话抬到 1.6；
  · 呼吸时钟静息 0.95，说话 2.1 —— 说话时是真的在「说」，一顿一顿；
  · 起落速率静息 4.5、说话 9.5，说话时反馈更跟手，静息时变化极慢；
  · 静息的心跳只落在亮度上（幅度 0.012，几乎看不出），不说话不胀。
"""
import io

SRC = "src/boot/render-nebula11.js"
OUT = "src/boot/render-nebula12.js"
s = io.open(SRC, encoding="utf-8").read()


def rep(a, b):
    global s
    assert a in s, "MISS: " + a[:70]
    s = s.replace(a, b, 1)


rep("    const beatFreq = (speaking ? 1.55 : 1.0) * 1.20;",
    "    const beatFreq = 1.05 + speakEnv * 0.55;   // 静息一秒一拍，说话拍到 1.6")

rep("    const beatAmp = 0.055 + speakEnv * 0.035;",
    "    const beatAmp = 0.012 + speakEnv * 0.085;   // 静息只留一丝亮度起伏")

rep("    breathPh += dt * 1.55;",
    "    breathPh += dt * (0.95 + speakEnv * 1.15);")

rep("    const breathTarget = breathWave * (0.55 + speakEnv * 0.75);",
    "    const breathTarget = breathWave * (0.10 + speakEnv * 0.95);")

rep("    breathEnv += (breathTarget - breathEnv) * Math.min(1, dt * 7.5);",
    "    breathEnv += (breathTarget - breathEnv) * Math.min(1, dt * (4.5 + speakEnv * 5.0));")

rep("    U.uTurb.value = 0.17 + speakEnv * 0.10 + breathEnv * 0.05;",
    "    U.uTurb.value = 0.10 + speakEnv * 0.13 + breathEnv * 0.04;")

# 常态那层 0.9 弧度/秒的正弦起伏原来是 0.035 幅度，一直在轻轻吐气；压到 0.008
rep("(0.105 + 0.035 * (0.5 + 0.5 * Math.sin(t * 0.9))",
    "(0.105 + 0.008 * (0.5 + 0.5 * Math.sin(t * 0.42))")

io.open(OUT, "w", encoding="utf-8").write(s)
print("wrote nebula12", len(s))

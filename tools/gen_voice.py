# -*- coding: utf-8 -*-
import asyncio, os, sys
import edge_tts

VOICE = "en-GB-RyanNeural"
RATE = "-8%"
PITCH = "-2Hz"
OUT = r"E:\<workspace>\projects\jarvis-splash\src\boot\assets\voice"
os.makedirs(OUT, exist_ok=True)

# 2026-11-19：漂泊者要求把「小姐」改成「先生」。
# 用 Sir. 而不是 Mister. —— AEMEATH 对主人的正式称呼就是 Sir，
# 单独一句 Mister 反而别扭。中文一律译「先生」。
# 只重生成这一句：其他句子的 mp3 时长已经写进 subtitles-data.js 的 dur，
# 全量重跑会把那些时长全打乱。
LINES = [
    ("sir",     "Sir."),
    ("imhere",  "I'm here."),
    ("brief_01", "Aemeath Industries briefing. All divisions report nominal."),
    ("brief_02", "Arc reactor output stable. Coolant loop holding."),
    ("brief_03", "Thermal telemetry within tolerance. Core temperature nominal."),
    ("brief_04", "Boot sequence complete. All subsystems online."),
    ("brief_05", "Proximity scan clear. No hostile signatures."),
    ("brief_06", "Heading locked. Course holding steady."),
    ("brief_07", "Communications array online. Signal strength optimal."),
    ("brief_08", "Workspace link established. Ready on your command."),
    ("enter",   "Entering workspace."),
]

async def main():
    only = set(sys.argv[1:]) or None
    for key, text in LINES:
        if only and key not in only:
            continue
        path = os.path.join(OUT, key + ".mp3")
        try:
            c = edge_tts.Communicate(text, VOICE, rate=RATE, pitch=PITCH)
            await c.save(path)
            print("ok", key, os.path.getsize(path))
        except Exception as e:
            print("ERR", key, repr(e))

asyncio.run(main())

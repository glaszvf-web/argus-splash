# -*- coding: utf-8 -*-
import asyncio, os
import edge_tts

OUT = r"E:\<workspace>\projects\jarvis-splash\src\boot\assets\voice\audition"
os.makedirs(OUT, exist_ok=True)

# 同一句台词，不同嗓子与速率，方便直接对比
VARIANTS = [
    ("ryan_norm",   "en-GB-RyanNeural",   "I'm here.", 0, 0),
    ("ryan_slow",   "en-GB-RyanNeural",   "I'm here.", -8, -2),
    ("thomas_norm", "en-GB-ThomasNeural", "I'm here.", 0, 0),
    ("thomas_slow", "en-GB-ThomasNeural", "I'm here.", -6, -2),
    ("libby_norm",  "en-GB-LibbyNeural",  "I'm here.", 0, 0),
    ("sonia_norm",  "en-GB-SoniaNeural",  "I'm here.", -4, 0),
]

async def main():
    for key, voice, text, rate, pitch in VARIANTS:
        path = os.path.join(OUT, key + ".mp3")
        if os.path.exists(path) and os.path.getsize(path) > 1000:
            print("skip", key)
            continue
        try:
            kw = {}
            if rate:
                kw["rate"] = str(rate) + "%"
            if pitch:
                kw["pitch"] = str(pitch) + "Hz"
            c = edge_tts.Communicate(text, voice, **kw)
            await c.save(path)
            print("ok", key, os.path.getsize(path))
        except Exception as e:
            print("ERR", key, repr(e))

asyncio.run(main())

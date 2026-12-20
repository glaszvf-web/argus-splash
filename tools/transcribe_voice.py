# -*- coding: utf-8 -*-
import glob, os, json, subprocess, wave, tempfile
import numpy as np
import imageio_ffmpeg
from faster_whisper import WhisperModel

HOME = os.path.expanduser("~")
CANDS = [
    HOME + "/.cache/huggingface/hub/models--Systran--faster-whisper-small/snapshots",
    HOME + "/.cache/huggingface/hub/models--Systran--faster-whisper-base/snapshots",
]
model_dir = None
for c in CANDS:
    if os.path.isdir(c):
        for d in glob.glob(c + "/*"):
            if os.path.exists(os.path.join(d, "model.bin")):
                model_dir = d; break
    if model_dir: break

FF = imageio_ffmpeg.get_ffmpeg_exe()
DIR = r"E:\<workspace>\projects\jarvis-splash\src\boot\assets\voice"
OUT = r"E:\<workspace>\projects\jarvis-splash\docs\voice-transcript.json"

def load_16k(path):
    tmp = tempfile.mktemp(suffix=".wav")
    subprocess.run([FF, "-y", "-i", path, "-ar", "16000", "-ac", "1", tmp],
                   stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, check=True)
    with wave.open(tmp, "rb") as w:
        n = w.getnframes()
        raw = w.readframes(n)
    os.remove(tmp)
    return np.frombuffer(raw, dtype=np.int16).astype(np.float32) / 32768.0, n / 16000.0

model = WhisperModel(model_dir, device="cpu", compute_type="int8", local_files_only=True)
rows = []
for p in sorted(glob.glob(os.path.join(DIR, "*.mp3"))):
    audio, dur = load_16k(p)
    segs, info = model.transcribe(audio, beam_size=2, language="en", vad_filter=False)
    text = " ".join(s.text.strip() for s in segs).strip()
    rows.append({"file": os.path.basename(p), "dur": round(dur, 2), "text": text})
    print("%-14s %5.2fs  %s" % (os.path.basename(p), dur, text))

with open(OUT, "w", encoding="utf-8") as f:
    json.dump(rows, f, ensure_ascii=False, indent=1)
print("saved", OUT)

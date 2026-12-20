# -*- coding: utf-8 -*-
"""按新版真实时间轴切出纯享版 11 段（含音轨）。"""
import os
import subprocess

FF = r'C:\Users\<user>\AppData\Local\Python\pythoncore-3.14-64\Lib\site-packages\imageio_ffmpeg\binaries\ffmpeg-win-x86_64-v7.1.exe'
ROOT = r'E:\<workspace>\projects\jarvis-splash'
BASE = os.path.join(ROOT, 'build', 'final')
SRC = os.path.join(BASE, 'final-1080p-voice.mp4')
OUTDIR = os.path.join(BASE, 'segments-v2')
os.makedirs(OUTDIR, exist_ok=True)

SEGMENTS = [
    ('01-reactor', 0.00, 6.40),
    ('02-warp-nebula', 6.40, 9.60),
    ('03-stark-briefing', 9.60, 16.16),
    ('04-arc-reactor', 16.16, 22.82),
    ('05-thermal', 22.82, 29.48),
    ('06-boot-log', 29.48, 36.14),
    ('07-proximity', 36.14, 41.84),
    ('08-heading', 41.84, 46.64),
    ('09-comms', 46.64, 52.54),
    ('10-workspace-link', 52.54, 53.44),
    ('11-enter-hud', 53.44, 68.00),
]

for name, start, end in SEGMENTS:
    out = os.path.join(OUTDIR, name + '.mp4')
    cmd = [FF, '-y', '-hide_banner', '-loglevel', 'error',
           '-ss', f'{start:.3f}', '-to', f'{end:.3f}', '-i', SRC,
           '-map', '0:v:0', '-map', '0:a:0',
           '-c:v', 'libx264', '-preset', 'medium', '-crf', '19', '-pix_fmt', 'yuv420p',
           '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', out]
    r = subprocess.run(cmd, capture_output=True, text=True)
    if r.returncode:
        print('FAIL', name, r.stderr[-1000:])
        raise SystemExit(1)
    print('OK', name, round(os.path.getsize(out) / 1024 / 1024, 2), 'MB')

print('ALL ->', OUTDIR)

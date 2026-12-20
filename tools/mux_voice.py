# -*- coding: utf-8 -*-
"""给纯享版贴回音轨（2026-11-19 · v2）。

时间轴按 index.html 的真实自动点读节奏重算：
Sir 4.2s → I'm Here 8.2s → 8 段简报从 9.6s 起按实测时长推进 → ENTER 53.44s。
视频本身约 68~70s，不再有旧的 102s 假尾巴。
"""
import subprocess
import os

FF = r'C:\Users\<user>\AppData\Local\Python\pythoncore-3.14-64\Lib\site-packages\imageio_ffmpeg\binaries\ffmpeg-win-x86_64-v7.1.exe'
ROOT = r'E:\<workspace>\projects\jarvis-splash'
VOICE = os.path.join(ROOT, 'src', 'boot', 'assets', 'voice')
BASE = os.path.join(ROOT, 'build', 'final')
VIDEO = os.path.join(BASE, 'final-1080p.mp4')
OUT = os.path.join(BASE, 'final-1080p-voice.mp4')

TRACKS = [
    ('sir.mp3',       4.20),
    ('imhere.mp3',    8.20),
    ('brief_01.mp3',  9.60),
    ('brief_02.mp3', 16.16),
    ('brief_03.mp3', 22.82),
    ('brief_04.mp3', 29.48),
    ('brief_05.mp3', 36.14),
    ('brief_06.mp3', 41.84),
    ('brief_07.mp3', 46.64),
    ('brief_08.mp3', 52.54),
    ('enter.mp3',   53.44),
]

missing = [n for n, _ in TRACKS if not os.path.exists(os.path.join(VOICE, n))]
if missing:
    raise SystemExit('missing voice: %s' % missing)

cmd = [FF, '-y', '-hide_banner', '-loglevel', 'error', '-i', VIDEO]
for name, _ in TRACKS:
    cmd += ['-i', os.path.join(VOICE, name)]

filters = []
for i, (name, start) in enumerate(TRACKS, start=1):
    ms = int(round(start * 1000))
    filters.append('[%d:a]adelay=%d|%d[a%d]' % (i, ms, ms, i))
mix = ''.join('[a%d]' % i for i in range(1, len(TRACKS) + 1))
filters.append('%samix=inputs=%d:dropout_transition=0,volume=11,alimiter=limit=0.95[aout]'
               % (mix, len(TRACKS)))

cmd += ['-filter_complex', ';'.join(filters),
        '-map', '0:v', '-map', '[aout]',
        '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k',
        '-movflags', '+faststart', OUT]

r = subprocess.run(cmd, capture_output=True, text=True)
if r.returncode != 0:
    print('FFMPEG FAIL')
    print(r.stderr[-1600:])
    raise SystemExit(1)

print('OK %.1f MB -> %s' % (os.path.getsize(OUT) / (1024 * 1024), OUT))

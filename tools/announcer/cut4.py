"""Cuts the three v4 recordings into one clip per take, at the quietest point between takes, trimmed and levelled."""
import json, subprocess, wave, os, sys
import numpy as np
from concurrent.futures import ThreadPoolExecutor
M = json.load(open('/home/claude/fridaynightdynasty/tools/announcer/manifest-v4.json'))
OUT = 'clips_all'
os.makedirs(OUT, exist_ok=True)
TARGET = 10 ** (-19 / 20)   # RMS
PEAK = 10 ** (-1 / 20)
jobs = []; tight = []; stats = []
for f in 'abc':
    al = json.load(open(f'v4in/align-{f}.json'))
    names = list(al.keys())
    w = wave.open(f'v4in/{f}.wav'); sr = w.getframerate()
    x = np.frombuffer(w.readframes(w.getnframes()), dtype=np.int16).astype(np.float64) / 32768
    total = len(x) / sr
    hop = int(sr * 0.005); win = int(sr * 0.03)
    # Short-time energy every 5 ms.
    e = np.array([np.sqrt(np.mean(x[i:i + win] ** 2) + 1e-12) for i in range(0, len(x) - win, hop)])
    t_of = lambda k: k * hop / sr + win / sr / 2
    cuts = [0.0]
    for i in range(len(names) - 1):
        a = al[names[i]][1] - 0.06; z = al[names[i + 1]][0] + 0.06
        ka, kz = max(0, int(a * sr / hop)), min(len(e) - 1, int(z * sr / hop))
        if kz <= ka: kz = ka + 1
        k = ka + int(np.argmin(e[ka:kz + 1]))
        cuts.append(t_of(k))
        # How long the quiet lasts around the cut: a boundary with none is where a word could be clipped.
        thr = max(e[k] * 3, 0.004)
        lo = k
        while lo > 0 and e[lo - 1] < thr: lo -= 1
        hi = k
        while hi < len(e) - 1 and e[hi + 1] < thr: hi += 1
        gap = (hi - lo) * hop / sr
        if gap < 0.05: tight.append((names[i], names[i + 1], round(gap, 3)))
    cuts.append(total)
    assert all(cuts[i] < cuts[i + 1] for i in range(len(cuts) - 1))
    peak_all = np.max(np.abs(x))
    for i, name in enumerate(names):
        a, z = cuts[i], cuts[i + 1]
        seg = x[int(a * sr):int(z * sr)]
        ee = e[int(a * sr / hop):max(int(a * sr / hop) + 1, int(z * sr / hop) - win // hop)]
        thr = max(0.012 * peak_all, 0.003)
        loud = np.where(ee > thr)[0]
        if len(loud):
            s0 = max(a, a + loud[0] * hop / sr - 0.04)
            s1 = min(z, a + loud[-1] * hop / sr + win / sr + 0.12)
        else: s0, s1 = a, z
        body = x[int(s0 * sr):int(s1 * sr)]
        rms = float(np.sqrt(np.mean(body ** 2))) if len(body) else 1e-3
        pk = float(np.max(np.abs(body))) if len(body) else 1e-3
        gain = min(TARGET / rms, PEAK / pk, 4.0)
        stats.append((name, round(s1 - s0, 2), round(20 * np.log10(gain), 1)))
        jobs.append((f, name, s0, s1 - s0, gain))
def run(j):
    f, name, s0, d, gain = j
    fade = max(0.0, d - 0.04)
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-ss', f'{s0:.3f}', '-t', f'{d:.3f}', '-i', f'v4in/{f}.mp3', '-af', f'volume={gain:.4f},afade=t=in:d=0.008,afade=t=out:st={fade:.3f}:d=0.04', '-ac', '1', '-ar', '44100', '-b:a', '64k', f'{OUT}/{name}.mp3'], check=True)
with ThreadPoolExecutor(8) as ex: list(ex.map(run, jobs))
json.dump({'tight': tight, 'stats': stats}, open('v4in/cut-report.json', 'w'))
print(len(jobs), 'clips;', len(tight), 'boundaries with almost no pause')
for t in tight[:40]: print('  ', t)
g = [s[2] for s in stats]
print('gain dB min/median/max', min(g), sorted(g)[len(g) // 2], max(g), '; shortest', sorted(stats, key=lambda s: s[1])[:5], '; longest', sorted(stats, key=lambda s: -s[1])[:3])

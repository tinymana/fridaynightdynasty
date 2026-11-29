"""Cuts a recording into clips from the phrase match (match-<f>.json): each take from its first phrase to its last, levelled."""
import json, subprocess, wave, os, sys
import numpy as np
from concurrent.futures import ThreadPoolExecutor
base, f, out = sys.argv[1], sys.argv[2], sys.argv[3]     # e.g. fill f clips_fill
os.makedirs(out, exist_ok=True)
m = json.load(open(f'{base}/v4in/match-{f}.json'))
names = list(m.keys())
w = wave.open(f'{base}/v4in/{f}.wav'); sr = w.getframerate()
x = np.frombuffer(w.readframes(w.getnframes()), dtype=np.int16).astype(np.float64) / 32768
order = sorted(names, key=lambda n: m[n]['start'])
TARGET = 10 ** (-19 / 20); PEAK = 10 ** (-1 / 20)
jobs = []
for i, n in enumerate(order):
    prev_end = m[order[i - 1]]['end'] if i else 0.0
    next_start = m[order[i + 1]]['start'] if i + 1 < len(order) else len(x) / sr
    s0 = max(m[n]['start'] - 0.05, (prev_end + m[n]['start']) / 2)
    s1 = min(m[n]['end'] + 0.14, (m[n]['end'] + next_start) / 2)
    body = x[int(s0 * sr):int(s1 * sr)]
    rms = float(np.sqrt(np.mean(body ** 2))); pk = float(np.max(np.abs(body)))
    jobs.append((n, s0, s1 - s0, min(TARGET / rms, PEAK / pk, 4.0)))
def run(j):
    n, s0, d, gain = j
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-ss', f'{s0:.3f}', '-t', f'{d:.3f}', '-i', f'{base}/{f}.mp3', '-af', f'volume={gain:.4f},afade=t=in:d=0.008,afade=t=out:st={max(0, d - 0.04):.3f}:d=0.04', '-ac', '1', '-ar', '44100', '-b:a', '64k', f'{out}/{n}.mp3'], check=True)
with ThreadPoolExecutor(8) as ex: list(ex.map(run, jobs))
print(len(jobs), 'clips; total', round(sum(j[2] for j in jobs), 1), 's; longest', max(jobs, key=lambda j: j[2])[:3])

"""Letters and numbers at the end of Rich's booth recording: grouped by the pauses Whisper found, in order."""
import wave, numpy as np, json
w = wave.open('b6/v4in/r.wav'); sr = w.getframerate(); x = np.frombuffer(w.readframes(w.getnframes()), dtype=np.int16).astype(float) / 32768
P = json.load(open('b6/v4in/phrases-r.json'))
def groups(i0, i1, thr=0.1):
    g = [[P[i0]['a'], P[i0]['z'], P[i0]['text']]]
    for p, q in zip(P[i0:i1], P[i0 + 1:i1 + 1]):
        if q['a'] - p['z'] >= thr: g.append([q['a'], q['z'], q['text']])
        else: g[-1][1] = q['z']; g[-1][2] += ' ' + q['text']
    return g
def split(g):
    """Two takes run together: cut at the quietest point in the middle half."""
    a, z, t = g; win = int(sr * 0.03)
    lo, hi = int((a + (z - a) * 0.3) * sr), int((a + (z - a) * 0.7) * sr)
    env = [np.sqrt(np.mean(x[i:i + win] ** 2)) for i in range(lo, hi, win // 3)]
    m = (lo + int(np.argmin(env)) * (win // 3) + win / 2) / sr
    print('split', t, a, z, 'at', round(m, 3), 'level', round(min(env), 4))
    return [[a, m - 0.01, t + '<'], [m + 0.01, z, '>' + t]]
L = [[p['a'], p['z'], p['text']] for p in P[242:265]] + [[P[265]['a'], P[266]['z'], 'X'], [P[267]['a'], P[267]['z'], 'YZ']]
N = groups(268, 406)
N = [h for g in N for h in ([[g[0], P[298]['z'], '26'], [P[299]['a'], g[1], '27']] if g[2].startswith('26. 6, 27') else [g])]
print(len(L), len(N))
L = [h for g in L for h in (split(g) if g[2] == 'YZ' else [g])]
N = [h for g in N for h in (split(g) if g[2] == '1920' else [g])]
print(len(L), len(N))
for i, g in enumerate(N): print(i, g[2], end=' | ')
json.dump({'letters': L, 'numbers': N}, open('b6/seg.json', 'w'))

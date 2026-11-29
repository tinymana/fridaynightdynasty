"""Matches the phrases Whisper heard to the takes of the script, in order, and writes where each take starts and ends."""
import json, re, sys
from rapidfuzz.distance import Levenshtein
M = json.load(open('/home/claude/fridaynightdynasty/tools/announcer/manifest-v4.json'))
FILES = {'a': list(range(0, 216)), 'b': list(range(290, 360)) + list(range(216, 290)), 'c': list(range(360, 428))}
NUM = {'1': 'one', '2': 'two', '3': 'three', '4': 'four', '5': 'five', '6': 'six', '7': 'seven', '8': 'eight', '9': 'nine', '10': 'ten', '11': 'eleven', '12': 'twelve', '13': 'thirteen', '14': 'fourteen', '15': 'fifteen', '16': 'sixteen', '17': 'seventeen', '18': 'eighteen', '19': 'nineteen', '20': 'twenty', '1st': 'first', '2nd': 'second', '3rd': 'third', '4th': 'fourth'}
def norm(s):
    s = s.lower()
    s = re.sub(r'\[[^\]]*\]?|\([^)]*\)?', ' ', s)
    s = re.sub(r'[0-9]+(st|nd|rd|th)?', lambda m: ' ' + NUM.get(m.group(0), m.group(0)) + ' ', s)
    return re.sub(r'[^a-z]', '', s)
MAXP = 10
report = {}
for f in sys.argv[1:]:
    P = json.load(open(f'v4in/phrases-{f}.json'))
    takes = FILES[f]
    T = [norm(M[i]['text']) for i in takes]
    Q = [norm(p['text']) for p in P]
    n, m = len(T), len(P)
    INF = 1e18
    best = [[INF] * (m + 1) for _ in range(n + 1)]
    back = [[0] * (m + 1) for _ in range(n + 1)]
    best[0][0] = 0
    for i in range(1, n + 1):
        # A take's phrases are near where the script says they should be.
        mid = i * m / n
        for j in range(max(i, int(mid - 45)), min(m, int(mid + 45)) + 1):
            for k in range(1, MAXP + 1):
                if j - k < 0 or best[i - 1][j - k] >= INF: continue
                heard = ''.join(Q[j - k:j])
                c = Levenshtein.distance(T[i - 1], heard)
                # A take ends at a real pause: prefer the cut where the pause after it is long.
                gap = (P[j]['a'] - P[j - 1]['z']) if j < m else 1.0
                c += 2.0 * max(0.0, 0.3 - gap) / 0.3
                v = best[i - 1][j - k] + c
                if v < best[i][j]: best[i][j] = v; back[i][j] = k
    assert best[n][m] < INF, 'no way to match'
    spans = []; j = m
    for i in range(n, 0, -1):
        k = back[i][j]; spans.append((j - k, j)); j -= k
    spans.reverse()
    out = {}; bad = []
    for (a, z), ti, t in zip(spans, takes, T):
        heard = ''.join(Q[a:z])
        d = Levenshtein.distance(t, heard)
        gap_after = round(P[z]['a'] - P[z - 1]['z'], 2) if z < m else 9
        out[M[ti]['clip']] = {'start': P[a]['a'], 'end': P[z - 1]['z'], 'gap_after': gap_after, 'err': round(d / max(1, len(t)), 2), 'heard': ' '.join(p['text'] for p in P[a:z])}
        if d / max(1, len(t)) > 0.25: bad.append((M[ti]['clip'], M[ti]['text'], out[M[ti]['clip']]['heard'], out[M[ti]['clip']]['err']))
    json.dump(out, open(f'v4in/match-{f}.json', 'w'), indent=0)
    errs = [v['err'] for v in out.values()]
    gaps = sorted(v['gap_after'] for v in out.values())
    print(f, 'takes', n, 'phrases', m, 'total cost', round(best[n][m], 1), 'mean err', round(sum(errs) / len(errs), 3), 'takes over 25%:', len(bad), 'shortest pauses after a take:', gaps[:6])
    for b in bad: print('   ', b[3], b[0], '|', b[1], '=>', b[2])

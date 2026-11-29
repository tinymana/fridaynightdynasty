"""Booth recordings: matches Whisper's phrases to the script takes in order. Numbers heard as digits are spelt out."""
import json, re, sys
from rapidfuzz.distance import Levenshtein
ONES = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split()
TENS = 'x x twenty thirty forty fifty sixty seventy eighty ninety'.split()
def words(n):
    if n < 20: return ONES[n]
    if n < 100: return TENS[n // 10] + (ONES[n % 10] if n % 10 else '')
    if n < 1000: return ONES[n // 100] + 'hundred' + (words(n % 100) if n % 100 else '')
    if 1900 <= n < 2000: return 'nineteen' + (words(n % 100) if n % 100 else 'hundred')
    return str(n)
def norm(s):
    s = s.lower()
    s = re.sub(r'\[[^\]]*\]?|\([^)]*\)?', ' ', s)
    s = re.sub(r'[0-9]+', lambda m: ' ' + words(int(m.group(0))) + ' ', s)
    return re.sub(r'[^a-z]', '', s)
def match(T, P, band=30, MAXP=12):
    Tn = [norm(t['text']) for t in T]; Q = [norm(p['text']) for p in P]
    n, m = len(T), len(P); INF = 1e18
    best = [[INF] * (m + 1) for _ in range(n + 1)]; back = [[0] * (m + 1) for _ in range(n + 1)]; best[0][0] = 0
    for i in range(1, n + 1):
        mid = i * m / n
        for j in range(max(i, int(mid - band)), min(m, int(mid + band)) + 1):
            for k in range(1, MAXP + 1):
                if j - k < 0 or best[i - 1][j - k] >= INF: continue
                c = Levenshtein.distance(Tn[i - 1], ''.join(Q[j - k:j]))
                gap = (P[j]['a'] - P[j - 1]['z']) if j < m else 1.0
                c += 2.0 * max(0.0, 0.3 - gap) / 0.3
                v = best[i - 1][j - k] + c
                if v < best[i][j]: best[i][j] = v; back[i][j] = k
    assert best[n][m] < INF
    spans = []; j = m
    for i in range(n, 0, -1): k = back[i][j]; spans.append((j - k, j)); j -= k
    spans.reverse(); out = {}; bad = []
    for (a, z), t, tn in zip(spans, T, Tn):
        heard = ' '.join(p['text'] for p in P[a:z]); e = Levenshtein.distance(tn, norm(heard)) / max(1, len(tn))
        out[t['clip']] = {'start': P[a]['a'], 'end': P[z - 1]['z'], 'err': round(e, 2), 'heard': heard}
        if e > 0.25: bad.append((round(e, 2), t['clip'], t['text'], heard))
    print('takes', n, 'phrases', m, 'over 25%:', len(bad))
    for b in bad: print('  ', b)
    return out
if __name__ == '__main__':
    B = json.load(open('/home/claude/fridaynightdynasty/tools/announcer/manifest-booth.json'))
    Pr = json.load(open('b6/v4in/phrases-r.json')); Pd = json.load(open('b6/v4in/phrases-d.json'))
    r = match(B['rich'][:72], Pr[:242])
    seg = json.load(open('b6/seg.json'))
    for t, g in zip(B['rich'][72:98], seg['letters']): r[t['clip']] = {'start': g[0], 'end': g[1], 'err': 0, 'heard': g[2]}
    for t, g in zip(B['rich'][98:], seg['numbers']): r[t['clip']] = {'start': g[0], 'end': g[1], 'err': 0, 'heard': g[2]}
    json.dump(r, open('b6/v4in/match-r.json', 'w'), indent=0)
    d = match(B['rachel'], Pd)
    json.dump(d, open('b6/v4in/match-d.json', 'w'), indent=0)
    print(len(r), len(d))

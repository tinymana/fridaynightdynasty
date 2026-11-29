import json, subprocess, re, sys, time
from pocketsphinx import Decoder
M = json.load(open('/home/claude/fridaynightdynasty/tools/announcer/manifest-v4.json'))
idx = {x['clip']: i for i, x in enumerate(M)}
FILES = {'a': list(range(0, 216)), 'b': list(range(290, 360)) + list(range(216, 290)), 'c': list(range(360, 428))}
REP = {'timeouts': 'time outs', 'timeout': 'time out', 'two-point': 'two point', 'two-minute': 'two minute', "visitors'": 'visitors', "boosters'": 'boosters', 'one-score': 'one score', 'twenty-yard': 'twenty yard', "anybody's": 'anybodys'}
def norm(line):
    s = line.lower()
    for k, v in REP.items(): s = s.replace(k, v)
    return re.findall(r"[a-z']+", s)
def raw16(f): return subprocess.run(['ffmpeg','-v','error','-i',f,'-ar','16000','-ac','1','-f','s16le','-'],capture_output=True).stdout
def align(f, takes):
    lines = [norm(M[i]['text']) for i in takes]
    dec = Decoder(samprate=16000, beam=1e-80, wbeam=1e-60, pbeam=1e-80)
    words = [w for l in lines for w in l]
    for w, ph in {'offside': 'AO F S AY D', 'onside': 'AA N S AY D', 'punting': 'P AH N T IH NG', 'touchback': 'T AH CH B AE K', 'kneels': 'N IY L Z', 'squib': 'S K W IH B', 'anybodys': 'EH N IY B AA D IY Z'}.items():
        if dec.lookup_word(w) is None: dec.add_word(w, ph, True)
    missing = sorted({w for w in words if dec.lookup_word(w) is None})
    if missing: print('  not in dictionary:', missing)
    kept = [[w for w in l if w not in missing] for l in lines]
    dec.set_align_text(' '.join(w for l in kept for w in l))
    t0 = time.time()
    dec.start_utt(); dec.process_raw(raw16(f), full_utt=True); dec.end_utt()
    seg = [(s.word, s.start_frame / 100, (s.end_frame + 1) / 100) for s in dec.seg() if not s.word.startswith('<') and s.word != '(NULL)']
    n = sum(len(l) for l in kept)
    print(f, 'words', n, 'aligned', len(seg), 'in', round(time.time() - t0), 's')
    assert len(seg) == n
    out = {}; i = 0
    for t, l in zip(takes, kept):
        ws = seg[i:i + len(l)]; i += len(l)
        out[M[t]['clip']] = (ws[0][1], ws[-1][2]) if ws else None
    return out
if __name__ == '__main__':
    res = {}
    for f in sys.argv[1:]:
        res[f] = align(f'v4in/{f}.wav', FILES[f])
        json.dump(res[f], open(f'v4in/align-{f}.json', 'w'))
        bad = [(k, round(len(M[idx[k]]['text']) / max(0.05, v[1] - v[0]), 1)) for k, v in res[f].items() if v and not 7 < len(M[idx[k]]['text']) / max(0.05, v[1] - v[0]) < 26]
        print('  odd pace:', bad[:20], len(bad))

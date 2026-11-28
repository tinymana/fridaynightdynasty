import json, subprocess, re, os, sys
from pocketsphinx import Decoder
man = {m['batch']: m for m in json.load(open('manifest.json'))}
NUM = {'two-point': 'two point', "visitors'": 'visitors'}
def norm(line):
    s = line.lower()
    for k, v in NUM.items(): s = s.replace(k, v)
    return re.findall(r"[a-z']+", s)
def raw16(f): return subprocess.run(['ffmpeg','-v','error','-i',f,'-ar','16000','-ac','1','-f','s16le','-'],capture_output=True).stdout
def align(f, batch):
    lines = [norm(l) for l in man[batch]['lines']]
    words = [w for l in lines for w in l]
    dec = Decoder(samprate=16000)
    missing = [w for w in set(words) if dec.lookup_word(w) is None]
    if missing: print('  not in dictionary:', missing)
    dec.set_align_text(' '.join(w for w in words if w not in missing))
    dec.start_utt(); dec.process_raw(raw16(f), full_utt=True); dec.end_utt()
    seg = [(s.word, s.start_frame / 100, (s.end_frame + 1) / 100) for s in dec.seg() if not s.word.startswith('<') and s.word != '(NULL)']
    kept = [[w for w in l if w not in missing] for l in lines]
    out = []; i = 0
    for l in kept:
        ws = seg[i:i + len(l)]; i += len(l)
        out.append((ws[0][1], ws[-1][2]))
    assert i == len(seg), (i, len(seg))
    return out
if __name__ == '__main__':
    res = {}
    for f, b in (('in2/new-1.mp3', 8), ('in2/new-2.mp3', 9), ('in2/new-3.mp3', 10)):
        res[f] = align(f, b)
        print(f, b, ' '.join(f'{a:.2f}-{z:.2f}' for a, z in res[f]))
    json.dump(res, open('align.json', 'w'))

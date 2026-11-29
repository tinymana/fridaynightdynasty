import json, subprocess, re, sys
from pocketsphinx import Decoder
M = json.load(open('/home/claude/fridaynightdynasty/tools/announcer/manifest-v4.json'))
d = Decoder(samprate=16000)
words = lambda s: re.findall(r"[a-z']+", s.lower().replace('-', ' '))
low = []
part = int(sys.argv[1]); of = int(sys.argv[2])
for i, m in enumerate(M):
    if i % of != part: continue
    raw = subprocess.run(['ffmpeg','-v','error','-i',f"clips_all/{m['clip']}.mp3",'-ar','16000','-ac','1','-f','s16le','-'],capture_output=True).stdout
    d.start_utt(); d.process_raw(raw, full_utt=True); d.end_utt()
    hyp = words(d.hyp().hypstr) if d.hyp() else []
    want = words(m['text'])
    hit = sum(1 for w in want if w in hyp) / max(1, len(want))
    if hit < 0.5: low.append((m['clip'], m['text'], ' '.join(hyp), round(hit, 2)))
json.dump(low, open(f'v4in/verify-{part}.json', 'w'))

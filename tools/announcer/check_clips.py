import json, sys, subprocess, re
import numpy as np, sherpa_onnx
from rapidfuzz.distance import Levenshtein
D = 'sherpa-onnx-whisper-tiny.en'
rec = sherpa_onnx.OfflineRecognizer.from_whisper(encoder=f'{D}/tiny.en-encoder.int8.onnx', decoder=f'{D}/tiny.en-decoder.int8.onnx', tokens=f'{D}/tiny.en-tokens.txt', language='en', task='transcribe', num_threads=4)
M = json.load(open('/home/claude/fridaynightdynasty/tools/announcer/manifest-v4.json'))
norm = lambda s: re.sub(r'[^a-z]', '', s.lower())
folder = sys.argv[1]; step = int(sys.argv[2]) if len(sys.argv) > 2 else 1
bad = []; n = 0
for m in M[::step]:
    raw = subprocess.run(['ffmpeg','-v','error','-i',f"{folder}/{m['clip']}.mp3",'-ar','16000','-ac','1','-f','f32le','-'],capture_output=True).stdout
    x = np.frombuffer(raw, dtype=np.float32)
    # Room either side, so a short clip is not mistaken for a longer one.
    x = np.concatenate([np.zeros(4800, np.float32), x, np.zeros(8000, np.float32)])
    s = rec.create_stream(); s.accept_waveform(16000, x); rec.decode_stream(s)
    t = s.result.text.strip(); n += 1
    err = Levenshtein.distance(norm(m['text']), norm(t)) / max(1, len(norm(m['text'])))
    if err > 0.3: bad.append((round(err, 2), m['clip'], m['text'], t))
print(n, 'clips checked;', len(bad), 'heard differently')
for b in sorted(bad, reverse=True)[:40]: print('  ', b)

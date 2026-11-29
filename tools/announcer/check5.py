import json, sys, subprocess
import numpy as np, sherpa_onnx
from rapidfuzz.distance import Levenshtein
from match5 import norm
D = 'sherpa-onnx-whisper-tiny.en'
rec = sherpa_onnx.OfflineRecognizer.from_whisper(encoder=f'{D}/tiny.en-encoder.int8.onnx', decoder=f'{D}/tiny.en-decoder.int8.onnx', tokens=f'{D}/tiny.en-tokens.txt', language='en', task='transcribe', num_threads=4)
B = json.load(open('/home/claude/fridaynightdynasty/tools/announcer/manifest-booth.json'))
folder = sys.argv[1]; bad = []; n = 0
for m in B['rich'] + B['rachel']:
    raw = subprocess.run(['ffmpeg','-v','error','-i',f"{folder}/{m['clip']}.mp3",'-ar','16000','-ac','1','-f','f32le','-'],capture_output=True).stdout
    x = np.frombuffer(raw, dtype=np.float32)
    x = np.concatenate([np.zeros(4800, np.float32), x, np.zeros(8000, np.float32)])
    s = rec.create_stream(); s.accept_waveform(16000, x); rec.decode_stream(s)
    t = s.result.text.strip(); n += 1
    err = Levenshtein.distance(norm(m['text']), norm(t)) / max(1, len(norm(m['text'])))
    if err > 0.3: bad.append((round(err, 2), m['clip'], m['text'], t, round(len(x)/16000-0.8,2)))
print(n, 'clips checked;', len(bad), 'heard differently')
for b in sorted(bad, key=lambda b: b[1]): print('  ', b)

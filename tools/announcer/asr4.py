"""Transcribes every phrase (the speech between two pauses) of a recording with Whisper. Writes v4in/phrases-<f>.json."""
import json, sys, wave, time
import numpy as np
import sherpa_onnx
D = 'sherpa-onnx-whisper-tiny.en'
rec = sherpa_onnx.OfflineRecognizer.from_whisper(encoder=f'{D}/tiny.en-encoder.int8.onnx', decoder=f'{D}/tiny.en-decoder.int8.onnx', tokens=f'{D}/tiny.en-tokens.txt', language='en', task='transcribe', num_threads=4)
MIN_SIL = 0.07
for f in sys.argv[1:]:
    w = wave.open(f'v4in/{f}.wav'); sr = w.getframerate()
    x = np.frombuffer(w.readframes(w.getnframes()), dtype=np.int16).astype(np.float32) / 32768
    hop = int(sr * 0.005); win = int(sr * 0.02)
    e = np.array([np.sqrt(np.mean(x[i:i + win] ** 2) + 1e-12) for i in range(0, len(x) - win, hop)])
    quiet = e < 0.012 * np.max(e)
    # Speech runs separated by pauses of at least MIN_SIL.
    phrases = []; i = 0; n = len(quiet)
    while i < n:
        if quiet[i]: i += 1; continue
        j = i
        while j < n:
            if quiet[j]:
                k = j
                while k < n and quiet[k]: k += 1
                if (k - j) * 0.005 >= MIN_SIL or k >= n: break
                j = k
            else: j += 1
        phrases.append([i * 0.005, j * 0.005 + 0.02]); i = j
    phrases = [p for p in phrases if p[1] - p[0] >= 0.12]
    t0 = time.time(); out = []
    for a, z in phrases:
        seg = x[max(0, int((a - 0.08) * sr)):int((z + 0.1) * sr)]
        s = rec.create_stream(); s.accept_waveform(sr, seg); rec.decode_stream(s)
        out.append({'a': round(a, 3), 'z': round(z, 3), 'text': s.result.text.strip()})
    json.dump(out, open(f'v4in/phrases-{f}.json', 'w'), indent=0)
    print(f, len(out), 'phrases in', round(time.time() - t0), 's', flush=True)

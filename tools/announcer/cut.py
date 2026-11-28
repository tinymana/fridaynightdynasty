import json, subprocess, os
man = {m['batch']: m for m in json.load(open('manifest.json'))}
segs = json.load(open('segs.json'))
# Which script batch each uploaded file holds, worked out from what is said in it.
which = {f'batch-{n:02d}.mp3': n for n in range(1, 8)}
which.update({f'batch-{n:02d}.mp3': n + 3 for n in range(8, 15)})
os.makedirs('clips', exist_ok=True)
done = []
for f, n in sorted(which.items()):
    m = man[n]; s = segs[f]
    assert len(s) == len(m['clips']), (f, len(s), len(m['clips']))
    for (a, b), name in zip(s, m['clips']):
        a2 = max(0, a - 0.04); d = (b - a2) + 0.10
        subprocess.run(['ffmpeg','-v','error','-y','-ss',f'{a2:.3f}','-t',f'{d:.3f}','-i','in/'+f,'-af',f'afade=t=in:d=0.02,afade=t=out:st={d-0.06:.3f}:d=0.06','-ac','1','-ar','44100','-b:a','64k',f'clips/{name}.mp3'],check=True)
        done.append(name)
have = {c.rsplit('_', 1)[0] for c in done}
allc = [c.rsplit('_', 1)[0] for m in man.values() for c in m['clips'][::3]]
print(len(done), 'clips;', 'missing:', [c for c in allc if c not in have])
json.dump(sorted(done), open('clips/index.json', 'w'))

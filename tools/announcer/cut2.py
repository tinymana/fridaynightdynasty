import json, subprocess, re, os
man = {m['batch']: m for m in json.load(open('manifest.json'))}
al = json.load(open('align.json'))
def sil(f):
    out = subprocess.run(['ffmpeg','-hide_banner','-i',f,'-af','silencedetect=noise=-34dB:d=0.07','-f','null','-'],capture_output=True,text=True).stderr
    return list(zip([float(x) for x in re.findall(r'silence_start: ([0-9.]+)',out)],[float(x) for x in re.findall(r'silence_end: ([0-9.]+)',out)]))
def dur(f): return float(subprocess.run(['ffprobe','-v','error','-show_entries','format=duration','-of','csv=p=0',f],capture_output=True,text=True).stdout)
report = []
for f, b in (('in2/new-1.mp3', 8), ('in2/new-2.mp3', 9), ('in2/new-3.mp3', 10)):
    s = sil(f); lines = al[f]; total = dur(f)
    cuts = [0.0]
    for i in range(len(lines) - 1):
        guess = (lines[i][1] + lines[i + 1][0]) / 2
        near = sorted(s, key=lambda g: abs((g[0] + g[1]) / 2 - guess))[:1]
        if near and abs((near[0][0] + near[0][1]) / 2 - guess) <= 0.45:
            a, z = near[0]; cuts.append((a + z) / 2); gap = z - a
        else:
            cuts.append(guess); gap = 0.0
        report.append((b, man[b]['clips'][i], round(gap, 2)))
    cuts.append(total)
    assert all(cuts[i] < cuts[i + 1] for i in range(len(cuts) - 1)), cuts
    for i, name in enumerate(man[b]['clips']):
        a, z = cuts[i], cuts[i + 1]; d = z - a
        subprocess.run(['ffmpeg','-v','error','-y','-ss',f'{a:.3f}','-t',f'{d:.3f}','-i',f,'-af',f'silenceremove=start_periods=1:start_threshold=-40dB:start_silence=0.03,afade=t=in:d=0.015,areverse,silenceremove=start_periods=1:start_threshold=-40dB:start_silence=0.05,afade=t=in:d=0.04,areverse','-ac','1','-ar','44100','-b:a','64k',f'clips/{name}.mp3'],check=True)
tight = [r for r in report if r[2] < 0.12]
print('boundaries with almost no pause:', tight)
names = sorted(x[:-4] for x in os.listdir('clips') if x.endswith('.mp3'))
json.dump(names, open('clips/index.json', 'w'))
print(len(names), 'clips')

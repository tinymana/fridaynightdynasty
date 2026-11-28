import json, subprocess, re, sys, os
man = json.load(open('manifest.json'))
def silences(f, d=0.9):
    out = subprocess.run(['ffmpeg','-hide_banner','-i',f,'-af',f'silencedetect=noise=-38dB:d={d}','-f','null','-'],capture_output=True,text=True).stderr
    st=[float(x) for x in re.findall(r'silence_start: ([0-9.]+)',out)]; en=[float(x) for x in re.findall(r'silence_end: ([0-9.]+)',out)]
    return list(zip(st,en))
def dur(f): return float(subprocess.run(['ffprobe','-v','error','-show_entries','format=duration','-of','csv=p=0',f],capture_output=True,text=True).stdout)
def segs(f):
    total=dur(f); s=silences(f); cuts=[]; pos=0.0
    for a,b in s:
        if a-pos>0.15: cuts.append((pos,a))
        pos=b
    if total-pos>0.15: cuts.append((pos,total))
    return cuts
def corr(x,y):
    n=len(x); mx=sum(x)/n; my=sum(y)/n
    sx=sum((a-mx)**2 for a in x)**.5; sy=sum((b-my)**2 for b in y)**.5
    return sum((a-mx)*(b-my) for a,b in zip(x,y))/(sx*sy) if sx and sy else 0
if __name__ == "__main__":
    res={}
    for f in sorted(os.listdir('in')):
        c=segs('in/'+f); d=[b-a for a,b in c]
        best=sorted(((corr(d,[len(l) for l in m['lines']]) if len(m['lines'])==len(d) else -9, m['batch']) for m in man), reverse=True)[:2]
        res[f]=(c,best)
        print(f, len(c), 'segments; best match batch', best[0][1], 'r=%.2f'%best[0][0], '| next', best[1][1], 'r=%.2f'%best[1][0])
    json.dump({k:v[0] for k,v in res.items()}, open('segs.json','w'))

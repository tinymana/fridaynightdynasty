import json
from lines import GROUPS
BREAK = '<break time="2.5s" />'
PER = 4  # clips a batch: 12 lines, 11 breaks
clips = [(g, c) for g, cs in GROUPS for c in cs]
assert len(clips) == 66 and len({c[0] for _, c in clips}) == 66
batches = [clips[i:i + PER] for i in range(0, len(clips), PER)]
out = []
manifest = []
out.append("FRIDAY NIGHT DYNASTY: ANNOUNCER SCRIPT FOR ELEVENLABS")
out.append("")
out.append("How to use this file")
out.append("1. In ElevenLabs open Text to Speech. Pick ONE voice and keep it for every batch.")
out.append("2. Choose the model Eleven Multilingual v2 (or another v2 model). Do not use Eleven v3 or v4: they ignore the pause")
out.append("   markers in this script, and the pauses are how the clips get cut apart afterwards.")
out.append("3. Leave Speed at 1.0. Keep every other setting the same from batch to batch.")
out.append("4. For each batch below: copy everything between the two lines of dashes, paste it in,")
out.append("   generate, and download. Name the download batch-01, batch-02 and so on.")
out.append("5. Send the %d files back. Nothing needs cutting by hand." % len(batches))
out.append("")
out.append('The markers that look like <break time="2.5s" /> are silent pauses. Leave them exactly as they are.')
out.append("Each batch has 11 of them at most. ElevenLabs warns that many more than that in one go can make")
out.append("the voice speed up or add noises, which is why the script is in %d short batches." % len(batches))
out.append("If a batch comes out rushed or with odd sounds, generate that batch again.")
out.append("")
total = 0
for n, b in enumerate(batches, 1):
    lines = [t for _, c in b for t in c[1:]]
    names = [f"{c[0]}_{k}" for _, c in b for k in (1, 2, 3)]
    text = f" {BREAK}\n".join(lines)
    total += len(text)
    manifest.append({"batch": n, "file": f"batch-{n:02d}", "clips": names, "lines": lines})
    groups = sorted({g for g, _ in b}, key=[g for g, _ in GROUPS].index)
    out.append("=" * 72)
    out.append(f"BATCH {n:02d} of {len(batches)}   ({' / '.join(groups)})   {len(lines)} lines, {len(text)} characters")
    out.append("Clips: " + ", ".join(c[0] for _, c in b))
    out.append("-" * 72)
    out.append(text)
    out.append("-" * 72)
    out.append("")
out.append(f"Total: {sum(len(m['lines']) for m in manifest)} lines in {len(batches)} batches, about {total} characters including the pause markers.")
open('announcer-elevenlabs-script.txt', 'w').write("\n".join(out) + "\n")
json.dump(manifest, open('manifest.json', 'w'), indent=1)
print(len(batches), total, max(len(m['lines']) for m in manifest))

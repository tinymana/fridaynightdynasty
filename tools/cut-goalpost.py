"""Cuts the three-quarter-view goal post out of the supplied field sheet (art/source/sheets2/03_field_assets_spritesheet.png)
and writes apps/client/src/assets/goalpost.png at game scale. Run: python3 tools/cut-goalpost.py"""
from PIL import Image
import numpy as np

SCALE = 0.5   # sheet pixels to game pixels: the post stands about twice as tall as a player
src = Image.open('art/source/sheets2/03_field_assets_spritesheet.png').convert('RGBA')
box = (876, 160, 990, 308)
a = np.array(src.crop(box)).astype(int)
r, g, b, al = a[..., 0], a[..., 1], a[..., 2], a[..., 3]
# The post is yellow, its pad is red. The sheet's label bars behind it are near black, so colour picks the post out.
paint = (al > 40) & (((r > 150) & (g > 110) & (b < 150)) | ((r > 140) & (g < 110) & (b < 100)))
# Its dark outline is whatever dark pixel touches the paint.
near = np.zeros_like(paint)
for dy in range(-2, 3):
    for dx in range(-2, 3):
        near |= np.roll(np.roll(paint, dy, 0), dx, 1)
dark = (al > 40) & (r + g + b < 200)
keep = paint | (near & dark)
out = np.array(src.crop(box))
out[~keep] = (0, 0, 0, 0)
ys, xs = np.where(keep)
post = Image.fromarray(out).crop((xs.min(), ys.min(), xs.max() + 1, ys.max() + 1))
small = post.resize((round(post.width * SCALE), round(post.height * SCALE)), Image.LANCZOS)
# Hard edges, as pixel art has: no half-transparent fringe.
s = np.array(small)
s[..., 3] = np.where(s[..., 3] > 110, 255, 0)
Image.fromarray(s).save('apps/client/src/assets/goalpost.png')
# Where the pad meets the ground, as a fraction of the width: the scene stands the post on that point.
bottom = np.where(s[-3:, :, 3].max(axis=0) > 0)[0]
print('goalpost', small.size, 'base at', round(float(bottom.mean()) / small.width, 3))

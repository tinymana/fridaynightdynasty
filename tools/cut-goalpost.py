"""Cuts the side-view goal post supplied on 29 November 2026 (art/source/goalpost-side.png) off its white background
and writes apps/client/src/assets/goalpost.png at game scale. Run: python3 tools/cut-goalpost.py"""
from PIL import Image, ImageDraw
import numpy as np

HEIGHT = 108   # screen pixels in the wide view: the uprights stand well over twice as tall as a player
src = Image.open('art/source/goalpost-side.png').convert('RGBA')
# The background is white and so are the caps on the uprights: fill from the corners, so only the outside goes.
work = src.convert('RGB')
for corner in [(0, 0), (work.width - 1, 0), (0, work.height - 1), (work.width - 1, work.height - 1)]:
    ImageDraw.floodfill(work, corner, (255, 0, 255), thresh=60)
a = np.array(src)
outside = (np.array(work) == (255, 0, 255)).all(axis=2)
a[outside] = (0, 0, 0, 0)
ys, xs = np.where(~outside)
post = Image.fromarray(a).crop((xs.min(), ys.min(), xs.max() + 1, ys.max() + 1))
small = post.resize((round(post.width * HEIGHT / post.height), HEIGHT), Image.LANCZOS)
# Hard edges, as pixel art has: no half-transparent fringe.
s = np.array(small)
s[..., 3] = np.where(s[..., 3] > 120, 255, 0)
# The dark outline is thinner than a pixel at this size and would vanish: draw it again, one pixel round the shape.
solid = s[..., 3] > 0
s = np.pad(s, ((1, 1), (1, 1), (0, 0)))
solid = np.pad(solid, 1)
edge = np.zeros_like(solid)
for dy, dx in ((-1, 0), (1, 0), (0, -1), (0, 1)):
    edge |= np.roll(np.roll(solid, dy, 0), dx, 1)
edge &= ~solid
s[edge] = (11, 11, 46, 255)
small = Image.fromarray(s)
small.save('apps/client/src/assets/goalpost.png')
# Where the pad meets the ground, as a fraction of the width: the scene stands the post on that point.
bottom = np.where(s[-3:, :, 3].max(axis=0) > 0)[0]
print('goalpost', small.size, 'base at', round(float(bottom.mean()) / small.width, 3))

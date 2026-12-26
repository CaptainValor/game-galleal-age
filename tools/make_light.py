"""Make the small textures of the light picture: tx/light/ from tx/.

usage: python3 tools/make_light.py        Run it again after each change to a file in tx/.
"""
import glob
import os
import shutil

from PIL import Image

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'tx')
WIDTH = {'plants': 1024, 'life': 1024}  # the leaf pictures need more points; all others get 512

os.makedirs(os.path.join(ROOT, 'light'), exist_ok=True)
for path in sorted(glob.glob(os.path.join(ROOT, '*.webp'))):
    name = os.path.basename(path)
    out = os.path.join(ROOT, 'light', name)
    if name == 'noise.webp':  # numbers for the shaders, not a picture: keep each point
        shutil.copyfile(path, out)
        continue
    im = Image.open(path)
    w = WIDTH.get(name[:-5], 512)
    if im.width > w:
        im = im.resize((w, round(im.height * w / im.width)), Image.LANCZOS)
    im.save(out, quality=78 if name.endswith('_a.webp') else 84, method=6)
print(len(glob.glob(os.path.join(ROOT, 'light', '*.webp'))), 'files,', round(sum(map(os.path.getsize, glob.glob(os.path.join(ROOT, 'light', '*')))) / 1e6, 1), 'MB')

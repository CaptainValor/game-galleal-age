"""Cut the Galleal scans into page images (scans) and transparent ink (ink)."""
import sys, os
import numpy as np
from PIL import Image, ImageFilter
src, out = sys.argv[1], sys.argv[2]
pages = dict(lastlook=(15,1000), journal=(16,1800), note=(17,1400), script_iron=(18,1500), script_green=(19,1500), map_green=(20,1500),
             map_under=(21,1500), map_iron=(22,1500), map_power=(23,1500), spiral=(24,1000), shaft=(25,1100))
for n,(i,w) in pages.items():
    im = Image.open(f'{src}/{i}.jpg').convert('L'); w = max(w, 1000)
    im.resize((w, round(im.height*w/im.width)), 3).save(f'{out}/scans/{n}.jpg', quality=80, optimize=True)
def ink(name, i, box, z=4, lo=30, hi=95, wmax=1024):
    im = Image.open(f'{src}/{i}.jpg').convert('L').crop(box)
    z = min(z, wmax/(box[2]-box[0]))
    im = im.resize((round(im.width*z), round(im.height*z)), 3).filter(ImageFilter.GaussianBlur(z*.22))
    a = np.asarray(im, float); d = np.percentile(a, 90) - a
    t = np.clip((d-lo)/(hi-lo), 0, 1); t = t*t*(3-2*t)
    e = 3; t[:e]=0; t[-e:]=0; t[:,:e]=0; t[:,-e:]=0
    rgba = np.full(t.shape+(4,), 255, 'uint8'); rgba[...,3] = (t*255).astype('uint8')
    Image.fromarray(rgba).save(f'{out}/ink/{name}.png', optimize=True)
G,I,U,P = 19,18,21,23
nums = [(346,580,404,613),(428,581,494,616),(523,584,588,619),(605,584,671,619),(688,577,755,619),(779,582,859,619),(888,584,969,621),(337,618,414,653),(430,625,505,658),(519,623,586,661)]
for k,b in enumerate(nums,1): ink(f'n{k}', G, b, 4)
ink('g1',G,(18,76,990,136),4,wmax=2048); ink('g2',G,(18,152,600,228)); ink('g3',G,(18,250,335,322))
ink('i1',I,(12,72,995,137),4,wmax=2048); ink('i2',I,(12,140,990,205),4,wmax=2048); ink('i3',I,(28,205,980,262),4,wmax=2048); ink('i4',I,(25,390,415,445))
ink('saw',G,(15,18,1000,74),4,wmax=2048); ink('sun',I,(498,243,638,390),6); ink('idol',I,(703,335,1002,568)); ink('hive',I,(425,596,700,772))
ink('panel',I,(420,418,702,540)); ink('wheel',G,(598,300,746,462),6); ink('keys',G,(590,455,758,532),6); ink('heart',G,(763,240,1002,540))
ink('houses',G,(500,285,588,412),6); ink('trees',G,(475,428,588,532),6); ink('sticks',G,(838,408,916,500),6); ink('map6',I,(100,300,345,372))
for k,y in enumerate((674,708,738)): ink(f'age{k}',U,(504,y,531,y+27),8)
ink('hubA',P,(765,455,810,500),8); ink('hubB',U,(860,310,892,350),8)
